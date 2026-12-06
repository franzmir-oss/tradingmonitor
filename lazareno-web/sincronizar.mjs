// Franz Mir Studio · sincronización entre las carpetas del Mac y la web de cada cliente.
//
//   <Cliente>/Web/Fotos/…        ←→  Fotos de la web (cada subcarpeta = una carpeta de la web)
//   <Cliente>/Web/Vídeos/…       ←→  Reels de la web
//   <Cliente>/Web/Carruseles/…   ←→  Carruseles: cada carpeta CON FOTOS dentro es un carrusel (las fotos van por orden de nombre);
//                                    las carpetas que solo tienen otras carpetas dentro sirven para ordenar (Bodas, Diciembre…)
//   <Cliente>/Web/Portada/       ←→  Fondos de la portada
//   <Cliente>/Web/Papelera/      ←   lo que se borra en la web se aparta aquí (nunca se borra del Mac)
//
// - De la web al Mac: lo que se sube desde el Modo estudio se descarga en su carpeta (original, sin tocar).
//   Si se mueve o se renombra una carpeta en la web, el Mac hace lo mismo.
// - Del Mac a la web, al pulsar «Actualizar» en el Modo estudio: sube lo nuevo (con texto de la IA), crea las
//   carpetas nuevas y respeta lo que se haya movido de carpeta en el Mac.
// - La web manda: borrar algo del Mac no lo borra de la web (se vuelve a descargar). Para borrar, el Modo estudio.
//
// Uso:  node sincronizar.mjs                                (vigila todos los clientes, uno por proceso)
//       node sincronizar.mjs --cliente=lazareno [--una-vez]  (solo uno)
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";

// Carpeta de cada cliente dentro de «Reels con Claude» (al lado de «Lazareno Gourmet»).
const CLIENTES_MAC = { "lazareno": "Lazareno Gourmet", "cristina-prieto": "Cristina Prieto" };
const AQUI = import.meta.dirname;
const CLI = (process.argv.find((a) => a.startsWith("--cliente=")) || "").slice(10);
if (!CLI) {                                   // supervisor: un proceso por cliente, que se relanza si se cae
  const lanza = (id) => {
    const h = spawn(process.execPath, [import.meta.filename, "--cliente=" + id, ...process.argv.slice(2)], { stdio: "inherit" });
    h.on("exit", (c) => { if (!process.argv.includes("--una-vez")) setTimeout(() => lanza(id), 30000); });
  };
  Object.keys(CLIENTES_MAC).forEach(lanza);
  await new Promise(() => {});
}
if (!CLIENTES_MAC[CLI]) { console.error("Cliente desconocido:", CLI); process.exit(1); }
const BASE = path.join(AQUI, "..", "..", CLIENTES_MAC[CLI]), WEB = path.join(BASE, "Web");
const U = process.env.FMS_URL || "https://franzmirstudio.pages.dev";
const sec = JSON.parse(fs.readFileSync(path.join(AQUI, "secretos.json"), "utf8"));
const fEst = path.join(AQUI, CLI === "lazareno" ? "sync.json" : `sync-${CLI}.json`);
const est = fs.existsSync(fEst) ? JSON.parse(fs.readFileSync(fEst, "utf8")) : {};
est.items ||= {}; est.dirs ||= []; est.pedidoHecho ||= 0; est.verHecha ??= -1;
const guarda = () => fs.writeFileSync(fEst, JSON.stringify(est, null, 1));
const DIR = { foto: "Fotos", video: "Vídeos", carrusel: "Carruseles", portada: "Portada" };
const TROZO = 24 * 1024 * 1024;
const FOTO = /\.(jpe?g|png|webp|heic|heif)$/i, VIDEO = /\.(mp4|mov|m4v)$/i;
let BRAND = null;
const marca = async () => { if (BRAND === null) { const i = await api("GET", "/api/info"); BRAND = [i.marca, i.conocimiento ? "Lo que debes saber de este negocio (manda sobre todo lo demás):\n" + i.conocimiento : ""].filter(Boolean).join("\n\n"); } return BRAND; };
const log = (...a) => console.log(new Date().toLocaleString("es-ES"), `[${CLIENTES_MAC[CLI]}]`, ...a);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
for (const d of Object.values(DIR).concat("Papelera")) fs.mkdirSync(path.join(WEB, d), { recursive: true });

// ── conexión con la web (como gestor) ──
let galleta = null;
async function entrar() {
  const r = await fetch(U + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usuario: "Franz", clave: sec.PIN_ADMIN }) });
  if (!r.ok) throw new Error("No se pudo entrar en la web: " + r.status);
  galleta = r.headers.get("set-cookie").split(";")[0];
}
async function api(metodo, ruta, cuerpo, tipo = "application/json") {
  for (let i = 0; ; i++) {
    try {
      if (!galleta) await entrar();
      // Las rutas de cada cliente van a /api/c/<cliente>/…; los archivos son comunes.
      const url = U + (ruta.startsWith("/api/archivo") ? ruta : "/api/c/" + CLI + ruta.slice(4));
      const r = await fetch(url, { method: metodo, headers: { cookie: galleta, ...(cuerpo !== undefined ? { "content-type": tipo } : {}) },
        body: cuerpo === undefined ? undefined : tipo === "application/json" ? JSON.stringify(cuerpo) : cuerpo, signal: AbortSignal.timeout(300000) });
      if (r.status === 401) { galleta = null; throw new Error("sesión caducada"); }
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(`${ruta}: ${r.status} ${j.error || ""}`);
      return j;
    } catch (e) { if (i >= 3) throw e; await espera(3000 * (i + 1)); }
  }
}
async function subeArchivo(ruta, tipo) {
  const tam = fs.statSync(ruta).size;
  if (tam <= TROZO) return api("POST", "/api/archivo", fs.readFileSync(ruta), tipo);
  const g = await api("POST", "/api/archivo-grande", { tipo, tam });
  const fd = await fsp.open(ruta, "r");
  try {
    for (let n = 0; n < g.partes; n++) {
      const buf = Buffer.alloc(Math.min(g.trozo, tam - n * g.trozo));
      await fd.read(buf, 0, buf.length, n * g.trozo);
      await api("PUT", `/api/archivo-grande/${g.id}/${n}`, buf, "application/octet-stream");
    }
  } finally { await fd.close(); }
  return { id: g.id, contentType: tipo, sizeBytes: tam };
}
async function descarga(id, destino) {
  if (!galleta) await entrar();
  const r = await fetch(U + "/m/" + encodeURIComponent(id), { headers: { cookie: galleta }, signal: AbortSignal.timeout(900000) });
  if (r.status === 401) galleta = null;
  if (!r.ok) throw new Error("descarga " + r.status);
  const tmp = destino + ".descargando";
  await fsp.writeFile(tmp, r.body);
  fs.renameSync(tmp, destino);
}

// ── utilidades de archivos ──
const sha = (ruta) => new Promise((ok, ko) => { const h = crypto.createHash("sha256"); fs.createReadStream(ruta).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", ko); });
const rel = (abs) => path.relative(WEB, abs).split(path.sep).join("/");
const tipoDe = (f) => /\.mp4$|\.m4v$/i.test(f) ? "video/mp4" : /\.mov$/i.test(f) ? "video/quicktime" : /\.png$/i.test(f) ? "image/png" : /\.webp$/i.test(f) ? "image/webp" : /\.hei[cf]$/i.test(f) ? "image/heic" : "image/jpeg";
const extDe = (t) => t.includes("png") ? ".png" : t.includes("webp") ? ".webp" : t.includes("heic") ? ".heic" : t.includes("quicktime") ? ".mov" : t.startsWith("video") ? ".mp4" : ".jpg";
const limpio = (s) => String(s || "pieza").replace(/[\/\\:*?"<>|]/g, "").replace(/^\.+/, "").trim().slice(0, 80) || "pieza";
function libre(dir, nombre) {
  const e = path.extname(nombre), b = nombre.slice(0, -e.length || undefined);
  let n = nombre, i = 2;
  while (fs.existsSync(path.join(dir, n))) n = `${b} (${i++})${e}`;
  return path.join(dir, n);
}
function recorre(dir, fuera = { archivos: [], dirs: [] }) {
  if (!fs.existsSync(dir)) return fuera;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name.endsWith(".descargando")) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { fuera.dirs.push(f); recorre(f, fuera); } else fuera.archivos.push(f);
  }
  return fuera;
}
const dirEsperado = (m) => m.uso === "animacion" ? DIR.portada : DIR[m.kind] + (m.carpeta ? "/" + m.carpeta : "");
const fotosDentro = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith(".") && FOTO.test(e.name)).map((e) => path.join(d, e.name)).sort((a, b) => a.localeCompare(b, "es", { numeric: true })); } catch { return []; } };
function ffmpeg(args) { execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"], maxBuffer: 1 << 26 }); }
const codec = (f) => { try { return execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name", "-of", "csv=p=0", f]).toString().trim(); } catch { return ""; } };
const tmpf = (n) => path.join(os.tmpdir(), "lz-" + process.pid + "-" + n);
function portada(video) { const o = tmpf("portada.jpg"); ffmpeg(["-ss", "1.2", "-i", video, "-frames:v", "1", "-vf", "scale='min(1080,iw)':-2", "-q:v", "3", o]); return o; }
function ligera(video) { const o = tmpf("ligera.mp4"); ffmpeg(["-i", video, "-vf", "scale='if(gt(iw,ih),-2,min(1080,iw))':'if(gt(iw,ih),min(1080,ih),-2)'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", o]); return o; }
function miniatura(foto) { const o = tmpf("mini.jpg"); execFileSync("sips", ["-s", "format", "jpeg", "-Z", "1024", foto, "--out", o], { stdio: "ignore" }); return o; }
function jpegAlta(foto) { const o = tmpf("alta.jpg"); execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "95", foto, "--out", o], { stdio: "ignore" }); return o; }

async function textoIA(kind, imagen, nombre) {
  try {
    const prompt = `${await marca()}\n\nVamos a publicar ${kind === "video" ? "un reel (te paso un fotograma)" : kind === "carrusel" ? "un carrusel (te paso la primera foto)" : "esta foto"}. El archivo se llama «${nombre}». Mírala bien.\nResponde SOLO con JSON: {"title":"título corto y bonito de la pieza, máx. 5 palabras","caption":"texto del post para Instagram, 2-4 frases","hashtags":"8-12 hashtags separados por espacios, mezcla de locales y del sector","hora":"mejor día y hora para publicarlo y por qué, una frase"}`;
    const r = await api("POST", "/api/ia", { prompt, imagen: fs.readFileSync(imagen).toString("base64") });
    const t = typeof r.text === "string" ? r.text : JSON.stringify(r.text), a = t.indexOf("{"), b = t.lastIndexOf("}");
    return JSON.parse(t.slice(a, b + 1));
  } catch (e) { log("sin texto de la IA:", e.message); return {}; }
}
const tituloDe = (f) => path.basename(f, path.extname(f)).replace(/[-_]+/g, " ").replace(/^IMG\s*/i, "Foto ").trim() || "Sin título";

// ── Mac → web ──
async function subeNueva(abs, kind, uso, carpeta, hash) {
  const st = fs.statSync(abs), tipo = tipoDe(abs);
  log("subiendo", rel(abs));
  const doc = { kind, uso, carpeta: uso === "animacion" ? "" : carpeta, title: tituloDe(abs), notes: "", createdAt: Date.now(), caption: "", hashtags: "", hora: "", posterId: "" };
  let imagenIA;
  if (kind === "foto") {
    if (/heic|heif/i.test(tipo)) {                      // el iPhone guarda HEIC: la web enseña un JPEG de máxima calidad y guarda el original
      const alta = jpegAlta(abs), a = await subeArchivo(alta, "image/jpeg"), o = await subeArchivo(abs, tipo);
      Object.assign(doc, { assetId: a.id, contentType: "image/jpeg", size: a.sizeBytes, originalId: o.id, originalType: tipo, originalSize: st.size });
    } else { const a = await subeArchivo(abs, tipo); Object.assign(doc, { assetId: a.id, contentType: tipo, size: st.size }); }
    imagenIA = miniatura(abs);
  } else {
    const o = await subeArchivo(abs, tipo);
    if (st.size > TROZO || codec(abs) !== "h264" || tipo !== "video/mp4") {
      log("  preparando versión ligera para ver en la web…");
      const l = ligera(abs), a = await subeArchivo(l, "video/mp4");
      Object.assign(doc, { assetId: a.id, contentType: "video/mp4", size: a.sizeBytes, originalId: o.id, originalType: tipo, originalSize: st.size });
    } else Object.assign(doc, { assetId: o.id, contentType: tipo, size: st.size });
    imagenIA = portada(abs);
    doc.posterId = (await subeArchivo(imagenIA, "image/jpeg")).id;
  }
  if (uso !== "animacion") {
    const t = await textoIA(kind, imagenIA, path.basename(abs));
    Object.assign(doc, { title: String(t.title || doc.title).slice(0, 80), caption: String(t.caption || ""), hashtags: String(t.hashtags || ""), hora: String(t.hora || "") });
  }
  const m = await api("POST", "/api/media", doc);
  if (uso === "animacion") {
    const e = await api("GET", "/api/estado");
    await api("PUT", "/api/site", { hero: [...(e.site?.hero || []), { id: doc.assetId, kind }] });
  }
  est.items[m.id] = { ruta: rel(abs), hash, size: st.size, mtime: st.mtimeMs };
  guarda();
  return m.id;
}

async function subeFoto(abs) {
  const st = fs.statSync(abs), tipo = tipoDe(abs);
  if (/heic|heif/i.test(tipo)) { const alta = jpegAlta(abs), a = await subeArchivo(alta, "image/jpeg"), o = await subeArchivo(abs, tipo); return { assetId: a.id, contentType: "image/jpeg", size: a.sizeBytes, originalId: o.id, originalType: tipo, originalSize: st.size }; }
  const a = await subeArchivo(abs, tipo); return { assetId: a.id, contentType: tipo, size: st.size };
}
async function subeCarrusel(dirAbs, fotos, carpeta, firma) {
  log("subiendo carrusel", rel(dirAbs), `(${fotos.length} fotos)`);
  const assets = [];
  for (const f of fotos) assets.push(await subeFoto(f));
  const t = await textoIA("carrusel", (() => { try { return miniatura(fotos[0]); } catch { return fotos[0]; } })(), path.basename(dirAbs));
  const doc = { kind: "carrusel", uso: "entrega", carpeta, title: String(t.title || path.basename(dirAbs)).slice(0, 80), notes: "", createdAt: Date.now(),
    caption: String(t.caption || ""), hashtags: String(t.hashtags || ""), hora: String(t.hora || ""), posterId: "", assetId: assets[0].assetId, contentType: assets[0].contentType, size: assets.reduce((x, a) => x + a.size, 0), assets };
  const m = await api("POST", "/api/media", doc);
  est.items[m.id] = { ruta: rel(dirAbs), carrusel: true, firma }; guarda();
  return m.id;
}
async function firmaDe(fotos) { const h = []; for (const f of fotos) h.push(await sha(f)); return crypto.createHash("sha256").update(h.join(",")).digest("hex"); }

async function macAWeb(E) {
  let subidas = 0, movidas = 0;
  const web = new Map(E.media.map((m) => [m.id, m]));
  const porHash = new Map(Object.entries(est.items).map(([id, it]) => [it.hash, id]));
  const porRuta = new Map(Object.entries(est.items).map(([id, it]) => [it.ruta, it]));
  const rutasCarrusel = new Set(Object.values(est.items).filter((it) => it.carrusel).map((it) => it.ruta));
  const esCarrusel = (d) => rutasCarrusel.has(rel(d)) || fotosDentro(d).length > 0;
  for (const kind of ["foto", "video", "carrusel"]) {
    const raiz = path.join(WEB, DIR[kind]), { dirs } = recorre(raiz);
    const enWeb = new Set(E.carpetas.filter((c) => c.kind === kind).map((c) => c.ruta));
    for (const d of dirs) {
      const r = path.relative(raiz, d).split(path.sep).join("/");
      if (kind === "carrusel" && (esCarrusel(d) || r.split("/").some((_, i, a) => i < a.length - 1 && esCarrusel(path.join(raiz, ...a.slice(0, i + 1)))))) continue;
      if (enWeb.has(r)) continue;
      if (est.dirs.includes(kind + ":" + r)) continue;     // se borró o renombró en la web: no se vuelve a crear
      await api("POST", "/api/carpetas", { accion: "crear", kind, ruta: r });
      log("carpeta nueva en la web:", DIR[kind] + "/" + r);
    }
  }
  for (const [clave, uso] of [["foto", "entrega"], ["video", "entrega"], ["portada", "animacion"]]) {
    const raiz = path.join(WEB, DIR[clave]);
    for (const abs of recorre(raiz).archivos) {
      const esFoto = FOTO.test(abs), esVideo = VIDEO.test(abs);
      if (!esFoto && !esVideo) continue;
      const kind = esVideo ? "video" : "foto";
      const st = fs.statSync(abs), r = rel(abs), prev = porRuta.get(r);
      const hash = prev && prev.size === st.size && prev.mtime === st.mtimeMs ? prev.hash : await sha(abs);
      const id = porHash.get(hash);
      if (id) {
        const m = web.get(id);
        if (!m) continue;                                    // se borró en la web: lo aparta webAMac
        if (est.items[id].ruta !== r && fs.existsSync(path.join(WEB, est.items[id].ruta))) continue;   // copia repetida: se ignora
        if (est.items[id].ruta !== r) {                      // movida o renombrada en el Mac
          const dir = path.relative(raiz, path.dirname(abs)).split(path.sep).join("/");
          const carpeta = clave === "portada" || DIR[m.kind] !== DIR[clave] ? m.carpeta : dir;
          if (carpeta !== (m.carpeta || "")) { await api("PATCH", "/api/media/" + encodeURIComponent(id), { carpeta }); movidas++; }
          Object.assign(est.items[id], { ruta: r, size: st.size, mtime: st.mtimeMs }); guarda();
        }
        continue;
      }
      const carpeta = clave === kind ? path.relative(raiz, path.dirname(abs)).split(path.sep).join("/") : "";
      try { const nid = await subeNueva(abs, kind, uso, carpeta, hash); porHash.set(hash, nid); subidas++; }
      catch (e) { log("ERROR al subir", r, e.message); }
    }
  }
  // Carruseles: cada carpeta con fotos dentro.
  const raizC = path.join(WEB, DIR.carrusel), porFirma = new Map(Object.entries(est.items).filter(([, it]) => it.carrusel).map(([id, it]) => [it.firma, id]));
  for (const d of recorre(raizC).dirs) {
    const fotos = fotosDentro(d), r = rel(d);
    if (!fotos.length || rutasCarrusel.has(r)) continue;
    if (path.relative(raizC, d).split(path.sep).some((_, i, a) => i < a.length - 1 && fotosDentro(path.join(raizC, ...a.slice(0, i + 1))).length)) continue;  // dentro de otro carrusel
    const carpeta = path.relative(raizC, path.dirname(d)).split(path.sep).join("/");
    const firma = await firmaDe(fotos), id = porFirma.get(firma);
    if (id && web.get(id)) {                                   // carrusel movido o renombrado en el Mac
      const m = web.get(id), viejo = est.items[id].ruta;
      if (fs.existsSync(path.join(WEB, viejo))) continue;      // copia repetida
      if (carpeta !== (m.carpeta || "")) { await api("PATCH", "/api/media/" + encodeURIComponent(id), { carpeta }); movidas++; }
      est.items[id].ruta = r; guarda(); continue;
    }
    if (id) continue;                                          // se borró en la web
    try { await subeCarrusel(d, fotos, carpeta, firma); subidas++; } catch (e) { log("ERROR al subir carrusel", r, e.message); }
  }
  return { subidas, movidas };
}

// ── web → Mac ──
async function webAMac(E) {
  let guardadas = 0, apartadas = 0;
  const ids = new Set(E.media.map((m) => m.id));
  for (const c of E.carpetas) {
    fs.mkdirSync(path.join(WEB, DIR[c.kind], ...c.ruta.split("/")), { recursive: true });
    if (!est.dirs.includes(c.kind + ":" + c.ruta)) est.dirs.push(c.kind + ":" + c.ruta);
  }
  for (const m of E.media.filter((x) => x.kind === "carrusel")) {
    const padre = path.join(WEB, ...dirEsperado(m).split("/"));
    fs.mkdirSync(padre, { recursive: true });
    const it = est.items[m.id];
    if (it && fs.existsSync(path.join(WEB, it.ruta))) {
      if (path.posix.dirname(it.ruta) !== dirEsperado(m)) { const nuevo = libre(padre, path.basename(it.ruta)); fs.renameSync(path.join(WEB, it.ruta), nuevo); it.ruta = rel(nuevo); guarda(); }
      continue;
    }
    const dir = libre(padre, limpio(m.title || "Carrusel")), lista = m.assets?.length ? m.assets : [m];
    log("guardando carrusel en el Mac:", rel(dir));
    try {
      fs.mkdirSync(dir + ".descargando", { recursive: true });
      const fotos = [];
      for (const [i, a] of lista.entries()) { const f = path.join(dir + ".descargando", String(i + 1).padStart(2, "0") + extDe(a.originalType || a.contentType || "")); await descarga(a.originalId || a.assetId, f); fotos.push(path.join(dir, path.basename(f))); }
      fs.renameSync(dir + ".descargando", dir);
      est.items[m.id] = { ruta: rel(dir), carrusel: true, firma: await firmaDe(fotos) }; guarda(); guardadas++;
    } catch (e) { log("ERROR al guardar carrusel", m.title, e.message); try { fs.rmSync(dir + ".descargando", { recursive: true, force: true }); } catch {} }
  }
  for (const m of E.media.filter((x) => x.kind !== "carrusel")) {
    const dir = path.join(WEB, ...dirEsperado(m).split("/"));
    fs.mkdirSync(dir, { recursive: true });
    const it = est.items[m.id];
    if (it && fs.existsSync(path.join(WEB, it.ruta))) {
      if (path.posix.dirname(it.ruta) !== dirEsperado(m)) {          // se movió de carpeta en la web
        const nuevo = libre(dir, path.basename(it.ruta));
        fs.renameSync(path.join(WEB, it.ruta), nuevo);
        it.ruta = rel(nuevo); it.mtime = fs.statSync(nuevo).mtimeMs; guarda();
      }
      continue;
    }
    const tipo = m.originalType || m.contentType || "";
    const destino = libre(dir, limpio(m.title) + extDe(tipo));
    log("guardando en el Mac:", rel(destino));
    try {
      await descarga(m.originalId || m.assetId, destino);
      const st = fs.statSync(destino);
      est.items[m.id] = { ruta: rel(destino), hash: await sha(destino), size: st.size, mtime: st.mtimeMs }; guarda(); guardadas++;
      // Vídeo grande subido desde el móvil: se prepara una versión ligera para verlo con fluidez en la web.
      if (m.kind === "video" && !m.originalId && (m.size > TROZO || codec(destino) !== "h264")) {
        log("  preparando versión ligera…");
        const l = ligera(destino), a = await subeArchivo(l, "video/mp4");
        const cambios = { assetId: a.id, contentType: "video/mp4", size: a.sizeBytes, originalId: m.assetId, originalType: m.contentType, originalSize: m.size };
        if (!m.posterId) cambios.posterId = (await subeArchivo(portada(destino), "image/jpeg")).id;
        await api("PATCH", "/api/media/" + encodeURIComponent(m.id), cambios);
      }
    } catch (e) { log("ERROR al guardar", m.title, e.message); try { fs.rmSync(destino + ".descargando", { force: true }); } catch {} }
  }
  for (const [id, it] of Object.entries(est.items)) {
    if (ids.has(id)) continue;                                   // borrada en la web → a la Papelera del Mac
    const abs = path.join(WEB, it.ruta);
    if (fs.existsSync(abs)) { fs.renameSync(abs, libre(path.join(WEB, "Papelera"), path.basename(abs))); apartadas++; }
    delete est.items[id]; guarda();
  }
  // Carpetas que ya no existen en la web (borradas o renombradas): fuera del Mac si quedaron vacías.
  const vivas = new Set(E.carpetas.map((c) => c.kind + ":" + c.ruta));
  for (const k of [...est.dirs].sort((a, b) => b.length - a.length)) {
    if (vivas.has(k)) continue;
    const [kind, r] = [k.slice(0, k.indexOf(":")), k.slice(k.indexOf(":") + 1)];
    const abs = path.join(WEB, DIR[kind], ...r.split("/"));
    try { const dentro = fs.readdirSync(abs).filter((x) => x !== ".DS_Store"); if (!dentro.length) { fs.rmSync(abs, { recursive: true }); } } catch {}
    if (!fs.existsSync(abs)) est.dirs = est.dirs.filter((x) => x !== k);
  }
  guarda();
  return { guardadas, apartadas };
}

async function pasada(completa, pedido) {
  if (completa) await api("POST", "/api/sync/informe", { estado: "trabajando", mensaje: "Actualizando…" }).catch(() => {});
  let E = await api("GET", "/api/estado"), a = { subidas: 0, movidas: 0 };
  if (completa) { a = await macAWeb(E); E = await api("GET", "/api/estado"); }
  const b = await webAMac(E);
  est.verHecha = (await api("GET", "/api/sync")).ver;
  if (completa) {
    est.pedidoHecho = Math.max(est.pedidoHecho, pedido || Date.now());
    const partes = [a.subidas && `${a.subidas} nuevas publicadas`, a.movidas && `${a.movidas} cambiadas de carpeta`, b.guardadas && `${b.guardadas} guardadas en el Mac`, b.apartadas && `${b.apartadas} a la Papelera`].filter(Boolean);
    await api("POST", "/api/sync/informe", { estado: "listo", mensaje: partes.length ? partes.join(", ") : "todo estaba al día", ...a, ...b });
  }
  guarda();
  if (a.subidas || a.movidas || b.guardadas || b.apartadas) log("pasada:", JSON.stringify({ ...a, ...b }));
}

if (process.argv.includes("--una-vez")) { await pasada(true); process.exit(0); }
log("Sincronización en marcha:", WEB);
for (;;) {
  try {
    const s = await api("GET", "/api/sync?latido=1");
    if ((s.pedido || 0) > est.pedidoHecho) await pasada(true, s.pedido);
    else if (s.ver !== est.verHecha) await pasada(false);
  } catch (e) {
    log("ERROR:", e.message);
    await api("POST", "/api/sync/informe", { estado: "error", mensaje: "Error: " + e.message.slice(0, 120) }).catch(() => {});
    await espera(30000);
  }
  await espera(15000);
}
