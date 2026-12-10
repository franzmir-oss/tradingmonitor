// Publica (o actualiza) Franz Mir Studio en Cloudflare (el Worker conserva su nombre interno, donde viven los datos de Lazareno).
// La dirección pública es franzmirstudio.pages.dev (ver pages.mjs).
// Uso (en el Mac):  node publicar.mjs
// - Lee el token de Cloudflare de Market Report sin mostrarlo.
// - El PIN del gestor, las contraseñas de los clientes y la llave de las sesiones viven solo en secretos.json (no se suben a git).
//   secretos.json: { PIN_ADMIN, CLAVE, VAPID_JWK (se crea sola), CLAVES_CLIENTES: { "lazareno": "…", "cristina-prieto": "…" }, ANTHROPIC_API_KEY?, META_APP_ID?, META_APP_SECRET?, META_MODEL_KEY?, MUSE_MODELO? }
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";

const AQUI = import.meta.dirname;
const MR = path.join(os.homedir(), "Documents/Inversión/web");
const API = "https://api.cloudflare.com/client/v4";
const NOMBRE = "redeslazarenogourmetaranjuez";

const token = fs.readFileSync(path.join(MR, "datos/.cloudflare"), "utf8").trim();
const cuenta = JSON.parse(fs.readFileSync(path.join(MR, "config.json"), "utf8")).enlace_fijo.cuenta_cloudflare;

const fSec = path.join(AQUI, "secretos.json");
if (!fs.existsSync(fSec)) { console.error("Falta secretos.json con PIN_ADMIN."); process.exit(1); }
const sec = JSON.parse(fs.readFileSync(fSec, "utf8"));
if (!sec.PIN_ADMIN) { console.error("secretos.json necesita PIN_ADMIN."); process.exit(1); }
if (!sec.CLAVES_CLIENTES || !Object.keys(sec.CLAVES_CLIENTES).length) console.warn("Aviso: secretos.json no tiene CLAVES_CLIENTES; los clientes no podrán entrar.");
if (!sec.CLAVE) { sec.CLAVE = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(fSec, JSON.stringify(sec, null, 1), { mode: 0o600 }); }
// Llave para firmar los avisos al teléfono (se crea una vez; si cambia, cada teléfono tiene que volver a activar los avisos).
if (!sec.VAPID_JWK) { sec.VAPID_JWK = JSON.stringify(crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" })); fs.writeFileSync(fSec, JSON.stringify(sec, null, 1), { mode: 0o600 }); }
// Clave que comparte la puerta de entrada propia (ver puerta.mjs) con la web, para pasar la IP real de quien visita.
if (!sec.PROXY_CLAVE) { sec.PROXY_CLAVE = crypto.randomBytes(24).toString("hex"); fs.writeFileSync(fSec, JSON.stringify(sec, null, 1), { mode: 0o600 }); }
const fEst = path.join(AQUI, "estado.json");
const est = fs.existsSync(fEst) ? JSON.parse(fs.readFileSync(fEst, "utf8")) : {};

async function cf(metodo, ruta, cuerpo, tipo = "application/json") {
  const r = await fetch(API + ruta, { method: metodo, headers: { Authorization: `Bearer ${token}`, ...(tipo ? { "Content-Type": tipo } : {}) }, body: cuerpo });
  const j = await r.json().catch(() => ({}));
  if (!j.success) { const e = new Error(`${metodo} ${ruta.replace(cuenta, "…")}: ${JSON.stringify(j.errors || r.status)}`); e.errores = j.errors; throw e; }
  return j.result;
}

// 1) Espacio KV para los vídeos y fotos
if (!est.kv) {
  const lista = await cf("GET", `/accounts/${cuenta}/storage/kv/namespaces?per_page=100`);
  let ns = lista.find((n) => n.title === "lazareno-media");
  if (!ns) ns = await cf("POST", `/accounts/${cuenta}/storage/kv/namespaces`, JSON.stringify({ title: "lazareno-media" }));
  est.kv = ns.id;
}

// 2) El Worker con la web dentro
const P = (f) => path.join(AQUI, "publico", f);
const partes = [
  ["worker.js", fs.readFileSync(path.join(AQUI, "worker.js")), "application/javascript+module"],
  ["clientes.js", fs.readFileSync(path.join(AQUI, "clientes.js")), "application/javascript+module"],
  ["portal.html", fs.readFileSync(P("portal.html")), "text/plain"],
  ["entrada.html", fs.readFileSync(P("entrada.html")), "text/plain"],
  ["crm.html", fs.readFileSync(P("crm.html")), "text/plain"],
  ["liam.html", fs.readFileSync(P("liam.html")), "text/plain"],
  ["mantenimiento.html", fs.readFileSync(P("mantenimiento.html")), "text/plain"],
  ["sw.js.txt", fs.readFileSync(P("sw.js")), "text/plain"],
  ["diseno.css", fs.readFileSync(P("diseno.css")), "text/plain"],
  ["particulas.js.txt", fs.readFileSync(P("particulas.js")), "text/plain"],
  ["robocito3d.js.txt", fs.readFileSync(P("robocito3d.js")), "text/plain"],
  ["liam-llamada.js.txt", fs.readFileSync(P("liam-llamada.js")), "text/plain"],
  ...["cerebro", "camara", "iphone", "instagram"].map((f) => ["forma-" + f + ".png", fs.readFileSync(P("formas/" + f + ".png")), "application/octet-stream"]),
  ["manifest.webmanifest", fs.readFileSync(P("manifest.webmanifest")), "text/plain"],
  ...["icono-180.png", "icono-192.png", "icono-512.png", "icono-maskable-512.png", "robot-ia.png"].map((f) => [f, fs.readFileSync(P(f)), "application/octet-stream"]),
];
const bindings = [
  { type: "kv_namespace", name: "MEDIA", namespace_id: est.kv },
  { type: "durable_object_namespace", name: "DB", class_name: "Almacen" },
  { type: "ai", name: "AI" },
  ...["PIN_ADMIN", "CLAVE", "VAPID_JWK", "PROXY_CLAVE"].map((n) => ({ type: "secret_text", name: n, text: String(sec[n]) })),
  { type: "secret_text", name: "CLAVES_CLIENTES", text: JSON.stringify(sec.CLAVES_CLIENTES || {}) },
  ...(sec.ANTHROPIC_API_KEY ? [{ type: "secret_text", name: "ANTHROPIC_API_KEY", text: sec.ANTHROPIC_API_KEY }] : []),
  // Muse de Meta como IA principal (la guarda «Activar Muse.command»).
  ...["META_MODEL_KEY", "MUSE_MODELO"].filter((n) => sec[n]).map((n) => ({ type: "secret_text", name: n, text: String(sec[n]) })),
  // Gemini de Google (plan gratuito) para Liam (la guarda «Activar Gemini.command»).
  ...["GEMINI_API_KEY", "GEMINI_MODELO"].filter((n) => sec[n]).map((n) => ({ type: "secret_text", name: n, text: String(sec[n]) })),
  // App de Meta para publicar en Instagram (la guarda «Activar Instagram.command»).
  ...["META_APP_ID", "META_APP_SECRET"].filter((n) => sec[n]).map((n) => ({ type: "secret_text", name: n, text: String(sec[n]) })),
];
async function sube(conMigracion) {
  const meta = { main_module: "worker.js", compatibility_date: "2026-11-01", bindings, ...(conMigracion ? { migrations: { new_tag: "v1", new_sqlite_classes: ["Almacen"] } } : {}) };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }));
  for (const [n, b, t] of partes) form.append(n, new Blob([b], { type: t }), n);
  return cf("PUT", `/accounts/${cuenta}/workers/scripts/${NOMBRE}`, form, null);
}
est.migrados ||= {};
try { await sube(!est.migrados[NOMBRE]); }
catch (e) { if (!est.migrados[NOMBRE] && /migration|tag/i.test(e.message)) await sube(false); else throw e; }
est.migrados[NOMBRE] = true;

// 3) Dirección fija en workers.dev
const sub = (await cf("GET", `/accounts/${cuenta}/workers/subdomain`)).subdomain;
await cf("POST", `/accounts/${cuenta}/workers/scripts/${NOMBRE}/subdomain`, JSON.stringify({ enabled: true, previews_enabled: false }));
est.enlace = `https://${NOMBRE}.${sub}.workers.dev`;
est.publicado = new Date().toISOString();
fs.writeFileSync(fEst, JSON.stringify(est, null, 1));
console.log("Publicado:", est.enlace);
