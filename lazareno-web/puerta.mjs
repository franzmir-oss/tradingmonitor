// Puerta de entrada propia de Franz Mir Studio, fuera de Cloudflare.
// Por qué: los días de fútbol las operadoras españolas bloquean IPs de Cloudflare (orden de LaLiga) y la web
// de los clientes deja de abrir. Un servidor pequeño con IP solo nuestra recibe las visitas y las pasa a la web
// de siempre (franzmirstudio.pages.dev). El tramo servidor → Cloudflare no pasa por las operadoras españolas.
// La dirección de siempre sigue funcionando como reserva.
//
// Uso (en el Mac, en esta carpeta):  node puerta.mjs [subdominio-duckdns]
//   Crea «puerta-oracle.txt» (NO se sube a git: lleva la clave de la puerta) para pegarlo en Oracle Cloud,
//   en «Crear instancia → Mostrar opciones avanzadas → Script de cloud-init».
//   Si secretos.json tiene DUCKDNS_TOKEN, el servidor mantiene al día la IP en DuckDNS él solo.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const AQUI = import.meta.dirname;
const ORIGEN = "franzmirstudio.pages.dev";
const sub = (process.argv[2] || "franzmirstudio").replace(/\.duckdns\.org$/, "");
if (!/^[a-z0-9-]{1,63}$/.test(sub)) { console.error("Subdominio no válido: " + sub); process.exit(1); }
const DOMINIO = sub + ".duckdns.org";

const fSec = path.join(AQUI, "secretos.json");
const sec = JSON.parse(fs.readFileSync(fSec, "utf8"));
if (!sec.PROXY_CLAVE) { sec.PROXY_CLAVE = crypto.randomBytes(24).toString("hex"); fs.writeFileSync(fSec, JSON.stringify(sec, null, 1), { mode: 0o600 }); }
const duck = String(sec.DUCKDNS_TOKEN || "").trim();
if (duck && !/^[0-9a-f-]{36}$/i.test(duck)) { console.error("DUCKDNS_TOKEN no parece un token de DuckDNS."); process.exit(1); }

const script = `#!/bin/bash
# Franz Mir Studio · puerta de entrada (Oracle Cloud, Ubuntu). Se instala sola al crear el servidor.
set -eux
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' -o /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy
# La imagen de Oracle solo deja pasar el puerto 22: se abren 80 y 443 (web).
iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
iptables -I INPUT 6 -p udp --dport 443 -j ACCEPT
netfilter-persistent save || true
cat > /etc/caddy/Caddyfile <<'FIN'
${DOMINIO} {
	reverse_proxy https://${ORIGEN} {
		header_up Host ${ORIGEN}
		header_up X-FMS-IP {remote_host}
		header_up X-FMS-Clave ${sec.PROXY_CLAVE}
		flush_interval -1
		transport http {
			tls_server_name ${ORIGEN}
		}
	}
}
FIN
systemctl enable caddy
systemctl restart caddy
${duck ? `# DuckDNS: la dirección ${DOMINIO} apunta siempre a la IP de este servidor.
echo '*/5 * * * * root curl -fsS "https://www.duckdns.org/update?domains=${sub}&token=${duck}&ip=" >/dev/null 2>&1' > /etc/cron.d/duckdns
chmod 600 /etc/cron.d/duckdns
curl -fsS "https://www.duckdns.org/update?domains=${sub}&token=${duck}&ip=" || true` : "# (Sin DUCKDNS_TOKEN: pon a mano la IP de este servidor en duckdns.org)"}
`;
const fOut = path.join(AQUI, "puerta-oracle.txt");
fs.writeFileSync(fOut, script, { mode: 0o600 });
console.log("Listo: " + fOut);
console.log("Dirección nueva: https://" + DOMINIO + (duck ? " (DuckDNS se actualiza solo)" : " (pon la IP del servidor en duckdns.org)"));
