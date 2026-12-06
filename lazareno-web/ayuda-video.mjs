// Crea el vídeo vertical «Cómo funciona la web» de un cliente (capturas reales de su web + voz) y lo publica en su web.
// Uso:  node ayuda-video.mjs lazareno      |  node ayuda-video.mjs cristina-prieto
//       (añade --sin-publicar para solo crear el archivo)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execFileSync } from "node:child_process";

const AQUI = import.meta.dirname, U = "https://franzmirstudio.pages.dev";
const CLI = process.argv[2];
const CARPETAS = { "lazareno": "Lazareno Gourmet", "cristina-prieto": "Cristina Prieto" };
const NOMBRES = { "lazareno": "Lazareno Gourmet", "cristina-prieto": "Cristina Prieto" };
const ESTILO = {
  "lazareno": { fondo: "#0b0a09", tinta: "#f4efe8", acento: "#e9b44c", serif: "'Fraunces',Georgia,serif", ejemplo: "queremos contar que el roscón de este año lleva nata de verdad y que se encarga por mensaje" },
  "cristina-prieto": { fondo: "#fffafa", tinta: "#2f2629", acento: "#b07c84", serif: "'Cormorant Garamond',Didot,serif", ejemplo: "queremos contar que esta semana quedan huecos para el tratamiento facial y que se reserva por mensaje" },
};
if (!CARPETAS[CLI]) { console.error("Cliente: lazareno | cristina-prieto"); process.exit(1); }
const sec = JSON.parse(fs.readFileSync(path.join(AQUI, "secretos.json"), "utf8"));
const N = NOMBRES[CLI], E = ESTILO[CLI];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fms-ayuda-"));
const SALIDA = path.join(AQUI, "..", "..", CARPETAS[CLI], "Web", "Ayuda");
fs.mkdirSync(SALIDA, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toLocaleTimeString("es-ES"), ...a);

// ── Guion (voz) ──
const GUION = [
  ["entrada", `Hola. Esta es vuestra web de Franz Mir Studio. Entrad con vuestro usuario y vuestra contraseña, y llegaréis directamente a la página de ${N}.`],
  ["inicio", "En Inicio tenéis lo último que hemos preparado para vuestras redes sociales."],
  ["cine", "Aquí está el estreno de la semana. Girad la ruleta para ver todos los reels."],
  ["reels", "En Reels están todos los vídeos, ordenados por carpetas. Tocad uno para abrirlo."],
  ["detalle", "Dentro de cada pieza tenéis el vídeo o la foto. Con el botón Descargar os lo lleváis al móvil en máxima calidad, tal cual lo grabamos."],
  ["texto", "Debajo tenéis el texto sugerido, los hashtags y la mejor hora para publicar. Con Copiar todo, lo pegáis directamente en Instagram."],
  ["chat", "Y si queréis decirlo a vuestra manera, hablad con la inteligencia artificial. Escribid o dictad con el micrófono vuestra idea central: qué queréis contar, y qué queréis que haga la gente."],
  ["como", "La inteligencia artificial respeta siempre vuestra idea. No la cambia: la amplía y la mejora, con un buen comienzo, una llamada a la acción y los hashtags. Elegid la red y el tono, y si algo no os gusta, corregidla como en un chat: más corto, sin emojis, o di que es este sábado."],
  ["respuesta", "Si le falta algo importante, os pregunta. Y nunca inventa precios, fechas ni nombres de productos: solo los pone si se los decís. Cuando os guste, copiadlo o guardadlo como versión."],
  ["carruseles", "En Carruseles encontraréis las fotos que van juntas en una misma publicación. Se descargan todas a la vez, en orden."],
  ["fotos", "Y en Fotos, todas las fotografías, también ordenadas por carpetas."],
  ["final", "Todo lo nuevo aparecerá aquí automáticamente. Y si tenéis cualquier duda, volved a ver este vídeo en el botón, Cómo funciona la web. ¡A publicar!"],
];
const ROTULO = { entrada: "Entrar", inicio: "Inicio", cine: "Estreno de la semana", reels: "Reels", detalle: "Descargar en máxima calidad", texto: "Texto listo para copiar", chat: "Habla con la IA", como: "Tu idea manda", respuesta: "La IA no inventa datos", carruseles: "Carruseles", fotos: "Fotos", final: "Cómo funciona la web" };

// ── Chrome sin ventana, manejado por el protocolo de depuración ──
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PUERTO = 9333 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${path.join(TMP, "chrome")}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { chrome.kill(); } catch {} });
let info;
for (let i = 0; i < 60 && !info; i++) { try { info = await (await fetch(`http://127.0.0.1:${PUERTO}/json/version`)).json(); } catch { await espera(250); } }
const pag = await (await fetch(`http://127.0.0.1:${PUERTO}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(pag.webSocketDebuggerUrl);
await new Promise((ok) => ws.addEventListener("open", ok, { once: true }));
let nid = 0; const pend = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(m.error.message)) : ok(m.result); } });
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++nid; pend.set(id, [ok, ko]); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
await cdp("Page.enable"); await cdp("Network.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 432, height: 768, deviceScaleFactor: 2.5, mobile: true });
await cdp("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
const ir = async (url, ms = 3500) => { await cdp("Page.navigate", { url }); await espera(ms); };
const foto = async (nombre) => { const r = await cdp("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(TMP, nombre + ".png"), Buffer.from(r.data, "base64")); log("captura", nombre); };
// Que no salga el botón de ayuda en las capturas (salvo en la última) y que «Nuevo» no tape nada.
const limpia = `document.querySelector('#ayuda')?.remove();document.querySelector('.toast')?.remove();`;

// 1) Entrada (sin sesión), con los campos rellenos de ejemplo
await ir(U + "/", 4500);
await js(`document.querySelector('#u').value=${JSON.stringify(CLI === "lazareno" ? "Lazareno" : "Cristina Prieto")};document.querySelector('#c').value='••••';true`);
await foto("entrada");

// 2) Sesión del cliente
const lr = await fetch(U + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usuario: CLI === "lazareno" ? "Lazareno" : "Cristina Prieto", clave: sec.CLAVES_CLIENTES[CLI] }) });
if (!lr.ok) throw new Error("No se pudo entrar como cliente: " + lr.status);
const valor = lr.headers.get("set-cookie").split(";")[0].split("=").slice(1).join("=");
await cdp("Network.setCookie", { name: "lz", value: valor, domain: "franzmirstudio.pages.dev", path: "/", secure: true, httpOnly: true, sameSite: "Lax" });
const P = `${U}/c/${CLI}/`;
await ir(P + "#inicio", 6000); await js(limpia); await foto("inicio");
await js(`document.querySelector('#cine')?.scrollIntoView({block:'start'});window.scrollBy(0,-70);true`); await espera(2500); await js(limpia); await foto("cine");
await js(`location.hash='#videos';true`); await espera(2500); await js(`window.scrollTo(0,0);${limpia}`); await foto("reels");
const hay = await js(`(()=>{const b=document.querySelector('#g-video [data-open]')||document.querySelector('#g-foto [data-open]');if(!b)return false;b.click();return true})()`);
await espera(3500); await js(`window.scrollTo(0,0);${limpia}`); await foto("detalle");
await js(`document.querySelector('#d-cap')?.closest('.panel')?.scrollIntoView({block:'start'});window.scrollBy(0,-80);true`); await espera(800); await js(limpia); await foto("texto");
// Chat con la IA: una idea de ejemplo, de verdad
await js(`document.querySelector('#my')?.closest('.panel')?.scrollIntoView({block:'start'});window.scrollBy(0,-80);document.querySelector('#my').value=${JSON.stringify(E.ejemplo)};true`); await espera(600); await js(limpia); await foto("chat");
await js(`const d=document.querySelector('.comoia');d.open=true;d.scrollIntoView({block:'start'});window.scrollBy(0,-60);true`); await espera(800); await js(limpia); await foto("como");
await js(`document.querySelector('.comoia').open=false;document.querySelector('#improve').click();true`);
for (let i = 0; i < 40; i++) { await espera(1500); if (await js(`!document.querySelector('#chat .think')&&document.querySelectorAll('#chat .bub').length>=2`)) break; }
await espera(800);
await js(`const c=document.querySelector('#chat');c.closest('.panel').scrollIntoView({block:'start'});window.scrollBy(0,-60);c.scrollTop=0;true`); await espera(600); await js(limpia); await foto("respuesta");
await js(`document.querySelectorAll('[data-close]').forEach(b=>b.click());location.hash='#carruseles';true`); await espera(2500); await js(`window.scrollTo(0,0);${limpia}`); await foto("carruseles");
await js(`location.hash='#fotos';true`); await espera(2500); await js(`window.scrollTo(0,0);${limpia}`); await foto("fotos");
await js(`location.hash='#inicio';true`); await espera(2500);
await js(`window.scrollTo(0,0);document.querySelector('#ayuda')?.remove();document.body.insertAdjacentHTML('beforeend','<div id="ayuda" style="position:fixed;right:16px;bottom:120px;z-index:90"><button class="aybtn"><span>▶</span> Cómo funciona la web</button></div>');true`);
await espera(600); await foto("final");

// Portada y cierre con el estilo del cliente
const tarjeta = async (nombre, html) => {
  await cdp("Page.navigate", { url: "data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html><html><head><meta name="viewport" content="width=432"><link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;1,400&family=Cormorant+Garamond:ital,wght@0,500;1,400&family=Jost:wght@300;500&display=block" rel="stylesheet"><style>
    html,body{margin:0;height:100%;background:${E.fondo};color:${E.tinta};font-family:Jost,sans-serif}
    .c{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 34px}
    small{letter-spacing:.32em;text-transform:uppercase;font-size:12px;opacity:.7}
    h1{font-family:${E.serif};font-weight:400;font-size:54px;line-height:1.02;margin:18px 0}
    h1 em{color:${E.acento}} p{font-size:17px;font-weight:300;opacity:.8;line-height:1.5}
    .l{width:60px;height:2px;background:${E.acento};margin:22px auto}</style></head><body><div class="c">${html}</div></body></html>`) });
  await espera(3000); await foto(nombre);
};
await tarjeta("portada", `<small>Franz Mir Studio</small><div class="l"></div><h1>Cómo funciona <em>vuestra web</em></h1><p>${N}</p>`);
await tarjeta("cierre", `<small>Franz Mir Studio × ${N}</small><div class="l"></div><h1>¡A <em>publicar</em>!</h1><p>Este vídeo está siempre en<br>«Cómo funciona la web».</p>`);
ws.close(); chrome.kill();

// ── Voz y montaje ──
const FUENTE = ["/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf", "/Library/Fonts/Arial.ttf"].find((f) => fs.existsSync(f));
const voz = (texto, archivo) => execFileSync("say", ["-v", "Mónica", "-r", "178", "-o", archivo, texto]);
const dura = (f) => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const escenas = [["portada", "", 2.2], ...GUION.map(([k, t]) => [k, t, 0]), ["cierre", "", 2.4]];
const clips = [];
for (const [i, [k, texto, fija]] of escenas.entries()) {
  const img = path.join(TMP, k + ".png"), out = path.join(TMP, `c${String(i).padStart(2, "0")}.mp4`);
  let audio = null, d = fija;
  if (texto) { audio = path.join(TMP, k + ".aiff"); voz(texto, audio); d = dura(audio) + 0.7; }
  const frames = Math.round(d * 30);
  const rot = ROTULO[k] && FUENTE ? `,drawbox=x=0:y=ih-170:w=iw:h=170:color=black@0.55:t=fill,drawtext=fontfile='${FUENTE}':text='${ROTULO[k].replace(/'/g, "’").replace(/:/g, "\\:")}':fontcolor=white:fontsize=54:x=(w-text_w)/2:y=h-118` : "";
  const vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(1+on/${frames}*0.05,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30${rot},fade=t=in:st=0:d=0.25,fade=t=out:st=${(d - 0.3).toFixed(2)}:d=0.3,format=yuv420p`;
  const args = ["-v", "error", "-y", "-loop", "1", "-framerate", "30", "-i", img];
  if (audio) args.push("-i", audio); else args.push("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo");
  args.push("-vf", vf, "-af", `apad,afade=t=out:st=${(d - 0.3).toFixed(2)}:d=0.3`, "-t", d.toFixed(2), "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-r", "30", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", out);
  execFileSync("ffmpeg", args);
  clips.push(out); log("escena", k, d.toFixed(1) + " s");
}
const lista = path.join(TMP, "lista.txt");
fs.writeFileSync(lista, clips.map((c) => `file '${c}'`).join("\n"));
const final = path.join(SALIDA, "Cómo funciona la web.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", "-movflags", "+faststart", final]);
log("vídeo listo:", final, (fs.statSync(final).size / 1048576).toFixed(1) + " MB", dura(final).toFixed(1) + " s");
if (!hay) log("aviso: no había ninguna pieza para abrir el detalle");

// ── Publicar en la web del cliente (Ayuda) ──
if (!process.argv.includes("--sin-publicar")) {
  const r = await fetch(U + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usuario: "Franz", clave: sec.PIN_ADMIN }) });
  const ck = r.headers.get("set-cookie").split(";")[0];
  const datos = fs.readFileSync(final);
  let id;
  if (datos.length <= 24 * 1024 * 1024) {
    id = (await (await fetch(U + "/api/archivo", { method: "POST", headers: { cookie: ck, "content-type": "video/mp4" }, body: datos })).json()).id;
  } else {
    const g = await (await fetch(U + "/api/archivo-grande", { method: "POST", headers: { cookie: ck, "content-type": "application/json" }, body: JSON.stringify({ tipo: "video/mp4", tam: datos.length }) })).json();
    for (let n = 0; n < g.partes; n++) await fetch(`${U}/api/archivo-grande/${g.id}/${n}`, { method: "PUT", headers: { cookie: ck, "content-type": "application/octet-stream" }, body: datos.subarray(n * g.trozo, (n + 1) * g.trozo) });
    id = g.id;
  }
  const s = await fetch(`${U}/api/c/${CLI}/site`, { method: "PUT", headers: { cookie: ck, "content-type": "application/json" }, body: JSON.stringify({ ayuda: { video: id, tipo: "video/mp4", actualizado: Date.now() } }) });
  log("publicado en la web de", N, s.status, id);
}
if (process.argv.includes("--conservar")) log("capturas en", TMP); else fs.rmSync(TMP, { recursive: true, force: true });
process.exit(0);
