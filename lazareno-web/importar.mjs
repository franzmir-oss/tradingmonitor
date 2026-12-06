// Sube a la web de Lazareno las piezas de importar/biblioteca.json (fotos, vídeos y fondo de portada).
// Uso (en el Mac, después de publicar.mjs):  node importar.mjs
// Las rutas de «archivo» son relativas a la carpeta «Lazareno Gourmet» (o a esta, si empiezan por importar/).
// No repite lo ya subido (lo apunta en estado.json). Con «mover», al terminar pasa el archivo a «4 Ya publicados».
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import os from "node:os";

const AQUI = import.meta.dirname;
const BASE = path.join(AQUI, "..");                          // …/Lazareno Gourmet
const fEst = path.join(AQUI, "estado.json");
const est = JSON.parse(fs.readFileSync(fEst, "utf8"));
const sec = JSON.parse(fs.readFileSync(path.join(AQUI, "secretos.json"), "utf8"));
est.importados ||= {};
const guarda = () => fs.writeFileSync(fEst, JSON.stringify(est, null, 1));
const URLW = est.enlace;

const r0 = await fetch(URLW + "/api/entrar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: sec.PIN_ADMIN, nombre: "Franz" }) });
if (!r0.ok) throw new Error("No se pudo entrar: " + r0.status + " " + (await r0.text()));
const galleta = r0.headers.get("set-cookie").split(";")[0];
async function api(metodo, ruta, cuerpo, tipo = "application/json") {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(URLW + ruta, { method: metodo, headers: { cookie: galleta, "content-type": tipo }, body: cuerpo });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`${ruta}: ${r.status} ${j.error || ""}`);
      return j;
    } catch (e) { if (i === 3) throw e; await new Promise((s) => setTimeout(s, 3000 * (i + 1))); }
  }
}
const tipoDe = (f) => /\.mp4$/i.test(f) ? "video/mp4" : /\.png$/i.test(f) ? "image/png" : /\.webp$/i.test(f) ? "image/webp" : "image/jpeg";

const lista = JSON.parse(fs.readFileSync(path.join(AQUI, "importar/biblioteca.json"), "utf8"));
const estado = await api("GET", "/api/estado");
let hero = Array.isArray(estado.site?.hero) ? estado.site.hero : [];
for (const it of lista) {
  if (est.importados[it.archivo]) { console.log("ya estaba:", it.archivo); continue; }
  const ruta = it.archivo.startsWith("importar/") ? path.join(AQUI, it.archivo) : path.join(BASE, it.archivo);
  if (!fs.existsSync(ruta)) { console.log("NO ENCONTRADO:", it.archivo); continue; }
  console.log("subiendo:", it.archivo);
  const a = await api("POST", "/api/archivo", fs.readFileSync(ruta), tipoDe(ruta));
  let posterId = "";
  if (it.kind === "video") {
    const tmp = path.join(os.tmpdir(), "lz-portada.jpg");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "1.2", "-i", ruta, "-frames:v", "1", "-vf", "scale=1080:-2", "-q:v", "3", tmp]);
    posterId = (await api("POST", "/api/archivo", fs.readFileSync(tmp), "image/jpeg")).id;
  }
  const doc = { kind: it.kind, uso: it.uso, title: it.title, notes: "", assetId: a.id, posterId, contentType: a.contentType, size: a.sizeBytes,
    createdAt: it.createdAt || Date.now(), caption: it.caption || "", hashtags: it.hashtags || "", hora: it.hora || "" };
  const m = await api("POST", "/api/media", JSON.stringify(doc));
  if (it.portada) { hero = [...hero, { id: a.id, kind: it.kind }]; await api("PUT", "/api/site", JSON.stringify({ hero })); }
  est.importados[it.archivo] = m.id; guarda();
  if (it.mover) {
    const dest = path.join(BASE, "4 Ya publicados");
    for (const f of [it.original, it.archivo].filter(Boolean)) {
      const o = path.join(BASE, f);
      if (fs.existsSync(o)) fs.renameSync(o, path.join(dest, path.basename(f) === path.basename(it.archivo) && f !== it.archivo ? "original-" + path.basename(f) : path.basename(f)));
    }
  }
}
console.log("Listo. Biblioteca:", (await api("GET", "/api/estado")).media.length, "piezas");
