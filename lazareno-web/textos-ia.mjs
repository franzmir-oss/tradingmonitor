// Escribe con la IA el título, el texto, los hashtags y la hora de las piezas que se quedaron sin texto.
// Uso: node textos-ia.mjs cristina-prieto   (o lazareno)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
const AQUI = import.meta.dirname, U = "https://franzmirstudio.pages.dev", CLI = process.argv[2];
const sec = JSON.parse(fs.readFileSync(path.join(AQUI, "secretos.json"), "utf8"));
const r0 = await fetch(U + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usuario: "Franz", clave: sec.PIN_ADMIN }) });
const ck = r0.headers.get("set-cookie").split(";")[0], H = { cookie: ck, "content-type": "application/json" };
const api = async (m, ruta, cuerpo) => { const r = await fetch(U + "/api/c/" + CLI + ruta, { method: m, headers: H, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); return r.json(); };
const E = await api("GET", "/estado");
const feo = (t) => !t || /^(dsc|img|copy|final|foto \d|v[ií]deo \d)/i.test(t.trim()) || /[_]|\d{4,}/.test(t);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fms-txt-"));
let n = 0;
for (const m of E.media.filter((m) => m.uso !== "animacion" && (!m.caption || feo(m.title)))) {
  const id = m.posterId || (m.kind === "carrusel" ? (m.assets?.[0]?.assetId || m.assetId) : m.kind === "foto" ? m.assetId : "");
  let imagen = "";
  if (id) {
    const b = Buffer.from(await (await fetch(U + "/m/" + encodeURIComponent(id), { headers: { cookie: ck } })).arrayBuffer());
    const f = path.join(tmp, "a"), o = path.join(tmp, "b.jpg"); fs.writeFileSync(f, b);
    try { execFileSync("sips", ["-s", "format", "jpeg", "-Z", "1024", f, "--out", o], { stdio: "ignore" }); imagen = fs.readFileSync(o).toString("base64"); } catch {}
  }
  const que = m.kind === "video" ? "un reel (te paso un fotograma)" : m.kind === "carrusel" ? `un carrusel de ${m.assets?.length || 1} fotos (te paso la primera)` : "esta foto";
  const pista = m.title && !/^(dsc|img|copy)/i.test(m.title) ? ` El archivo se llamaba «${m.title}» (úsalo como pista del tema, no como título).` : "";
  const prompt = `Vamos a publicar ${que}.${pista} Mírala bien y describe solo lo que se ve; no inventes nombres de tratamientos o productos, precios ni fechas.\nResponde SOLO con JSON: {"title":"título corto y bonito, máx. 5 palabras","caption":"texto del post para Instagram, 2-4 frases${m.kind === "carrusel" ? ", invitando a deslizar" : ""}","hashtags":"8-12 hashtags separados por espacios","hora":"mejor día y hora para publicarlo y por qué, una frase"}`;
  try {
    const r = await api("POST", "/ia", { prompt, imagen });
    const t = typeof r.text === "string" ? r.text : JSON.stringify(r.text || "");
    const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    const c = { caption: m.caption || String(j.caption || ""), hashtags: m.hashtags || String(j.hashtags || ""), hora: m.hora || String(j.hora || "") };
    if (feo(m.title) && j.title) c.title = String(j.title).slice(0, 80);
    await api("PATCH", "/media/" + encodeURIComponent(m.id), c);
    console.log("✓", m.title, "→", c.title || m.title, "|", c.caption.slice(0, 70));
    n++;
  } catch (e) { console.log("✗", m.title, e.message); }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log("piezas completadas:", n);
