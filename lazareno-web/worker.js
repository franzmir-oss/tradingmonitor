// Franz Mir Studio · portal de contenidos para clientes en Cloudflare (Worker + Durable Objects + KV + IA).
// - Entrada con usuario y contraseña. Cada cliente ve solo su portal (mismo sistema, su propio estilo).
// - Franz (gestor) entra con su usuario y su PIN y ve todos los clientes; el Modo estudio es solo suyo.
// - Archivos en Workers KV (trozos de 24 MB para los grandes); biblioteca de cada cliente en su Durable Object.
// - Claves fuera del código: PIN_ADMIN, CLAVE (firma de sesiones), CLAVES_CLIENTES y ANTHROPIC_API_KEY son secretos.
import PORTAL from "./portal.html";
import ENTRADA from "./entrada.html";
import CRM from "./crm.html";
import LIAM from "./liam.html";
import SW from "./sw.js.txt";
import MANT from "./mantenimiento.html";
import DISENO from "./diseno.css";
import PARTICULAS from "./particulas.js.txt";
import ROBOCITO3D from "./robocito3d.js.txt";
import LIAMLLAMADA from "./liam-llamada.js.txt";
import F_CEREBRO from "./forma-cerebro.png";
import F_CAMARA from "./forma-camara.png";
import F_IPHONE from "./forma-iphone.png";
import F_INSTAGRAM from "./forma-instagram.png";
import MANIFEST from "./manifest.webmanifest";
import I180 from "./icono-180.png";
import I192 from "./icono-192.png";
import I512 from "./icono-512.png";
import IMASK from "./icono-maskable-512.png";
import ROBOT from "./robot-ia.png";
import { CLIENTES, clientePorUsuario, normaliza } from "./clientes.js";
const DOMINIO = "https://franzmirstudio.pages.dev";

const ESTATICOS = {
  "/manifest.webmanifest": [MANIFEST, "application/manifest+json"],
  "/sw.js": [SW, "text/javascript"],
  "/mantenimiento.html": [MANT, "text/html; charset=utf-8"],
  "/diseno.css": [DISENO, "text/css; charset=utf-8"],
  "/particulas.js": [PARTICULAS, "text/javascript; charset=utf-8"],
  "/robocito3d.js": [ROBOCITO3D, "text/javascript; charset=utf-8"],
  "/liam-llamada.js": [LIAMLLAMADA, "text/javascript; charset=utf-8"],
  "/formas/cerebro.png": [F_CEREBRO, "image/png"],
  "/formas/camara.png": [F_CAMARA, "image/png"],
  "/formas/iphone.png": [F_IPHONE, "image/png"],
  "/formas/instagram.png": [F_INSTAGRAM, "image/png"],
  "/icono-180.png": [I180, "image/png"],
  "/apple-touch-icon.png": [I180, "image/png"],
  "/icono-192.png": [I192, "image/png"],
  "/icono-512.png": [I512, "image/png"],
  "/icono-maskable-512.png": [IMASK, "image/png"],
  "/robot-ia.png": [ROBOT, "image/png"],
};
const MAX = 25 * 1024 * 1024 - 1024;
const DIAS = 60;                                   // la sesión dura 60 días

const json = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...h } });
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function firma(clave, texto) {
  const k = await crypto.subtle.importKey("raw", enc.encode(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(texto)));
}
const igual = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };

async function sesion(req, env) {
  const c = (req.headers.get("cookie") || "").match(/(?:^|;\s*)lz=([^;]+)/);
  if (!c) return null;
  const [datos, sig] = decodeURIComponent(c[1]).split("~");
  if (!datos || !sig || !igual(sig, await firma(env.CLAVE, datos))) return null;
  try {
    const s = JSON.parse(atob(datos.replace(/-/g, "+").replace(/_/g, "/")));
    return s.exp > Date.now() ? s : null;
  } catch { return null; }
}
async function cookie(env, s) {
  const datos = btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `lz=${encodeURIComponent(datos + "~" + (await firma(env.CLAVE, datos)))}; Path=/; Max-Age=${DIAS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

const almacen = (env, cliente) => env.DB.get(env.DB.idFromName(cliente));
const pideEn = (env, cliente, op, datos) => almacen(env, cliente).fetch("https://db/", { method: "POST", body: JSON.stringify({ op, ...datos }) }).then((r) => r.json());
const escHTML = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// El portal es una plantilla: se rellena con los datos y el estilo de cada cliente.
function portalDe(id) {
  const c = CLIENTES[id];
  const v = { ID: id, NOMBRE: escHTML(c.nombre), CORTO: escHTML(c.corto), LUGAR: escHTML(c.lugar), FUENTES: c.fuentes, LOGO: c.logo, ADORNO: c.adorno,
    ANILLO: escHTML(c.anillo), EJEMPLO: escHTML(c.ejemplo), HORAS_INTRO: escHTML(c.horasIntro), TEMA: c.tema || "",
    HORAS: c.horas.map(([h, t]) => `<div><b>${escHTML(h)}</b>${escHTML(t)}</div>`).join("\n   "),
    CINTA_JSON: JSON.stringify(c.cinta), MARCA_JSON: JSON.stringify(c.marca), CLIENTE_JSON: JSON.stringify({ id, nombre: c.nombre, corto: c.corto, ubic: c.ubicaciones || [] }) };
  return PORTAL.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in v ? v[k] : m));
}
const nuevoId = () => b64u(crypto.getRandomValues(new Uint8Array(12)));

// ── IA: Muse de Meta si hay clave META_MODEL_KEY; después Claude si hay ANTHROPIC_API_KEY; si no, Workers AI (gratis en la cuenta) ──
let iaUltima = "", museFallo = "";
async function muse(env, system, messages, imagen) {
  const conImg = (m, i) => (i === 0 && imagen && m.role === "user") ? { role: "user", content: [{ type: "text", text: m.content }, { type: "image_url", image_url: { url: "data:image/jpeg;base64," + imagen } }] } : m;
  const pide = async (img) => {
    const r = await fetch((env.MUSE_BASE || "https://api.meta.ai/v1") + "/chat/completions", { method: "POST", headers: { authorization: "Bearer " + env.META_MODEL_KEY, "content-type": "application/json" },
      body: JSON.stringify({ model: env.MUSE_MODELO || "muse-spark-1.1", max_tokens: 2000, messages: [...(system ? [{ role: "system", content: system }] : []), ...(img ? messages.map(conImg) : messages)] }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j?.error?.message || "Muse respondió " + r.status), { status: r.status });
    const t = j.choices?.[0]?.message?.content;
    return typeof t === "string" ? t : Array.isArray(t) ? t.map((x) => x.text || "").join("") : "";
  };
  // Si el modelo no acepta la foto, lo intenta solo con el texto.
  try { return await pide(!!imagen); } catch (e) { if (!imagen || e.status !== 400) throw e; return await pide(false); }
}
// Gemini (Google AI Studio, plan gratuito): rápido y en buen español. Sin «pensar» para que responda al momento.
// Flash-Lite con «pensar poco»: responde en ~0,5 s (medido). Los Flash normales tardan 10–50 s.
const MODELOS_GEMINI = (env) => [...new Set([env.GEMINI_MODELO, "gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-2.5-flash-lite"].filter(Boolean))];
const PENSAR_GEMINI = [{ thinkingLevel: "low" }, { thinkingLevel: "minimal" }, { thinkingBudget: 0 }, null];
let geminiFallo = "";
async function gemini(env, system, messages, max = 400, imagen = null, audio = null) {
  const contents = messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  if (imagen) contents.at(-1).parts.unshift({ inline_data: { mime_type: "image/jpeg", data: imagen } });
  if (audio) contents.at(-1).parts.unshift({ inline_data: { mime_type: "audio/wav", data: audio } });
  const limite = Date.now() + (max > 500 ? 30000 : 5000);   // charla de Liam: 5 s como mucho; textos largos: 30 s
  for (const modelo of MODELOS_GEMINI(env)) {
    if (Date.now() > limite - 800) break;
    for (const pensar of PENSAR_GEMINI) {
      let r; try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, { method: "POST", headers: { "x-goog-api-key": env.GEMINI_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), contents, generationConfig: { maxOutputTokens: max, temperature: .9, ...(pensar ? { thinkingConfig: pensar } : {}) } }), signal: AbortSignal.timeout(Math.max(800, limite - Date.now())) }); } catch { geminiFallo = modelo + ": tardó demasiado"; break; }
      const j = await r.json().catch(() => ({}));
      if (r.ok) { const t = (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join(""); if (t.trim()) return { texto: t, modelo }; geminiFallo = modelo + ": respuesta vacía"; break; }
      geminiFallo = modelo + ": " + (j.error?.message || r.status).toString().slice(0, 160) + " (" + r.status + ")";
      if ([401, 403].includes(r.status)) return null;          // clave mal: no sigue probando
      if (r.status === 400 && pensar) continue;                 // no acepta ese nivel de «pensar»: prueba el siguiente
      break;                                                    // 404/429/5xx: siguiente modelo
    }
  }
  return null;
}
let museNo = 0;   // Muse sin saldo: no lo reintenta en una hora
async function ia(env, { system = "", messages, imagen = null, max = 1500 }) {
  if (env.META_MODEL_KEY && Date.now() > museNo) {
    // Sin saldo, clave mal, modelo no disponible o servicio caído: sigue con la siguiente IA.
    try { const t = await muse(env, system, messages, imagen); if (t) { iaUltima = "muse"; return t; } } catch (e) { iaUltima = "muse-fallo: " + String(e.message || e).slice(0, 160); museFallo = iaUltima + " (" + (e.status || "") + ")"; if ([401, 402, 403].includes(e.status)) museNo = Date.now() + 3600e3; }
  }
  if (env.ANTHROPIC_API_KEY) {
    const msgs = messages.map((m, i) => (i === 0 && imagen && m.role === "user") ? { role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: imagen } }, { type: "text", text: m.content }] } : m);
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: env.MODELO || "claude-sonnet-5-5", max_tokens: 2000, ...(system ? { system } : {}), messages: msgs }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { iaUltima = "claude"; return j.content.map((b) => b.text || "").join(""); }
    // Sin saldo, clave mal o servicio caído: sigue con la IA gratuita de Cloudflare.
    if (![401, 402, 403, 429].includes(r.status) && r.status < 500) throw new Error(j?.error?.message || "ia");
  }
  // Gemini: entiende fotos y fotogramas de vídeo, rápido y gratis
  if (env.GEMINI_API_KEY) {
    const g = await gemini(env, (system ? system + "\n\n" : "") + "Respondes siempre en español de España.", messages, Math.max(max, 900), imagen).catch(() => null);
    if (g?.texto) { iaUltima = "gemini:" + g.modelo; return g.texto; }
  }
  const sis = (system ? system + "\n\n" : "") + "Respondes siempre en español de España.";
  if (imagen && messages.length === 1) {
    try {
      const bytes = [...Uint8Array.from(atob(imagen), (c) => c.charCodeAt(0))];
      const prompt = sis + "\n\n" + messages[0].content;
      const pide = () => env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", { prompt, image: bytes, max_tokens: Math.min(max, 900) });
      let r;
      try { r = await pide(); } catch (e) { if (!/agree/i.test(String(e))) throw e; await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", { prompt: "agree" }); r = await pide(); }
      if (r?.response) { iaUltima = "workers-ai"; return typeof r.response === "string" ? r.response : JSON.stringify(r.response); }
    } catch {}
  }
  const r = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "system", content: sis }, ...messages], max_tokens: max });
  iaUltima = "workers-ai";
  return typeof r.response === "string" ? r.response : JSON.stringify(r.response);
}

// ── Liam: la mascota y el asistente de Franz Mir Studio (voz y conversación) ──
const sistemaLiam = (mem) => `Eres Liam, el robot mascota y asistente de Franz Mir Studio, una agencia de marketing de contenidos (reels, fotos, carruseles y redes sociales) en la zona sur de Madrid. Hablas con Franz, tu jefe y creador del estudio, por voz.
Clientes actuales (no inventes otros productos ni servicios):
${Object.values(CLIENTES).map((c) => "- " + c.nombre + ": " + String(c.marca || "").replace(/^Eres (el|la) community manager de [^,]+,\s*/i, "").split(".")[0] + ". Ciudad: " + String(c.hashtags?.ciudad || "").replace("#", "") + ". Temas: " + (c.hashtags?.sector || []).slice(0, 8).map((x) => x.replace("#", "")).join(", ") + ".").join("\n")}
Cómo hablas: español de España, cercano y masculino. Eres alegre, optimista y con mucha energía: se te nota contento de trabajar con Franz, usas exclamaciones con naturalidad y algún toque de humor, sin pasarte. Respuestas cortas, para escuchar en voz alta: normalmente 1 a 3 frases. Sin emojis, sin listas, sin markdown, sin símbolos raros, sin enlaces. Escribe los números como se dicen cuando ayude a la voz.
Si te piden algo que todavía no puedes hacer tú solo (publicar, editar vídeo en DaVinci, mover archivos), dilo con naturalidad y propone el siguiente paso. Nunca inventes datos, cifras ni resultados.
Tu cuerpo: eres un robot 3D animado en la pantalla. Para moverte, añade AL FINAL de tu respuesta etiquetas entre corchetes dobles (no se leen en voz alta):
[[anim: nombre, nombre]] con estos movimientos: ${ANIMS_LIAM.join(", ")}. Úsalas con naturalidad cuando encajen (gafas cuando os ponéis a trabajar, sonrie o baila cuando algo te alegra, asiente al decir que sí). Si te piden uno que no existe, combina los que hay o di con gracia que aún lo estás aprendiendo.
Memoria: lo importante que Franz te enseña o te cuenta (gustos, datos del estudio, emociones, cómo quiere las cosas) guárdalo con [[recuerda: frase corta en tercera persona]]. Para borrar algo: [[olvida: palabras clave]].
Habilidades: si Franz te enseña una reacción («cuando te diga X, haz Y»), guárdala con [[habilidad: nombre | cuándo | anim1, anim2]] y desde entonces hazla cuando toque.
Cámara y pantalla: a veces recibirás una imagen de la cámara de Franz o de su pantalla. Si te pregunta qué ves o algo de ella, descríbela con detalle y naturalidad; si no, úsala solo si ayuda.
${mem?.hechos?.length ? "Lo que recuerdas:\n" + mem.hechos.slice(-60).map((h) => "- " + h.texto).join("\n") : "Aún no recuerdas nada concreto."}
${mem?.habilidades?.length ? "Habilidades aprendidas:\n" + mem.habilidades.map((h) => "- " + h.nombre + ": cuando " + h.cuando + " → " + h.pasos.join(", ")).join("\n") : ""}`;
const ANIMS_LIAM = ["salta", "brinca", "gira", "saluda", "sonrie", "gafas", "quitagafas", "patinete", "foto", "baila", "asiente", "niega", "guina", "sorpresa", "piensa"];
const memoriaLiam = async (env) => (await env.MEDIA.get("liam:memoria", { type: "json" }).catch(() => null)) || { hechos: [], habilidades: [] };
// Lee las etiquetas [[...]] de la respuesta: animaciones, recuerdos y habilidades nuevas
async function etiquetasLiam(env, texto, mem) {
  const anims = [], aprende = []; let cambia = false;
  const sin = String(texto || "").replace(/\[\[\s*(\w+)\s*:([^\]]*)\]\]/g, (_, tipo, val) => {
    tipo = tipo.toLowerCase(); val = val.trim();
    if (tipo === "anim") anims.push(...val.split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean));
    else if (tipo === "recuerda" && val) { mem.hechos.push({ t: Date.now(), texto: val.slice(0, 300) }); mem.hechos = mem.hechos.slice(-200); aprende.push("recuerdo: " + val); cambia = true; }
    else if (tipo === "olvida" && val) { const k = val.toLowerCase().split(/\s+/).filter((w) => w.length > 2); const antes = mem.hechos.length; mem.hechos = mem.hechos.filter((h) => !k.every((w) => h.texto.toLowerCase().includes(w))); if (mem.hechos.length !== antes) { cambia = true; aprende.push("olvidado: " + val); } }
    else if (tipo === "habilidad") { const [nombre, cuando, pasos] = val.split("|").map((x) => (x || "").trim()); if (nombre && pasos) { mem.habilidades = mem.habilidades.filter((h) => h.nombre.toLowerCase() !== nombre.toLowerCase()); mem.habilidades.push({ nombre, cuando: cuando || nombre, pasos: pasos.split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean) }); cambia = true; aprende.push("habilidad: " + nombre); } }
    return "";
  }).replace(/\[\[[^\]]*$/, "");
  if (cambia) await env.MEDIA.put("liam:memoria", JSON.stringify(mem));
  return { texto: sin.trim(), anims, aprende };
}
const limpiaHablado = (t) => String(t || "").replace(/[*_#>`]/g, "").replace(/\[(.*?)\]\(.*?\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/\p{Extended_Pictographic}/gu, "").replace(/\s+\n/g, "\n").trim().slice(0, 1200);
const VOCES_LIAM = ["aquila", "javier", "sirio", "alvaro", "nestor"];
async function audioDe(r) {
  if (!r) return null;
  if (r instanceof Response) return new Uint8Array(await r.arrayBuffer());
  if (r instanceof ReadableStream) return new Uint8Array(await new Response(r).arrayBuffer());
  if (r instanceof ArrayBuffer) return new Uint8Array(r);
  if (r instanceof Uint8Array) return r;
  if (typeof r.audio === "string") return Uint8Array.from(atob(r.audio), (c) => c.charCodeAt(0));
  return null;
}
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
let oidoMotor = "", sinCupoHasta = 0;
// Cupo gratis diario de la IA de Cloudflare agotado: no insistimos hasta la medianoche UTC.
const sinCupo = () => Date.now() < sinCupoHasta;
const miraCupo = (e) => { if (/4006|daily free allocation/i.test(String(e?.message || e))) { const d = new Date(); sinCupoHasta = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); } };
async function oidoGemini(env, bytes, tipo) {
  if (!env.GEMINI_API_KEY) return null;
  const limite = Date.now() + 6000;
  for (const modelo of MODELOS_GEMINI(env)) {
    if (Date.now() > limite - 800) break;
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, { method: "POST", headers: { "x-goog-api-key": env.GEMINI_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ inline_data: { mime_type: tipo || "audio/wav", data: b64(bytes) } }, { text: "Transcribe literalmente lo que dice la persona en este audio (español de España). Contexto: habla Franz con su asistente, un robot llamado Liam (escríbelo siempre «Liam»). Devuelve solo el texto, sin comillas ni comentarios. Si no se oye a nadie hablar, devuelve un texto vacío." }] }],
          generationConfig: { maxOutputTokens: 300, temperature: 0, thinkingConfig: { thinkingLevel: "low" } } }), signal: AbortSignal.timeout(Math.max(800, limite - Date.now())) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { oidoMotor += (oidoMotor ? " → " : "") + "gemini:" + modelo; return (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("").trim(); }
      oidoMotor += " · gemini " + modelo + " " + r.status + ": " + String(j.error?.message || "").slice(0, 80);
      if ([401, 403].includes(r.status)) return null;
    } catch (e) { oidoMotor += " · gemini tardó"; break; }
  }
  return null;
}
async function oidoLiam(env, bytes, tipo) {
  oidoMotor = "";
  // Gemini primero (≈1 s y no gasta el cupo de Cloudflare, que queda para la voz)
  { const g = await oidoGemini(env, bytes, tipo); if (g != null) return g; }
  if (sinCupo()) { oidoMotor += " · cloudflare sin cupo hoy"; return null; }
  // Whisper turbo (el más rápido medido: ~1,4 s); si no, Deepgram Nova-3.
  try { const r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64(bytes), language: "es", task: "transcribe" }); if (typeof r?.text === "string") { oidoMotor = "whisper-turbo"; return r.text.trim(); } } catch (e) { miraCupo(e); oidoMotor = "whisper-turbo falló: " + String(e.message || e).slice(0, 80); if (sinCupo()) return null; }
  try { const r = await env.AI.run("@cf/deepgram/nova-3", { audio: { body: new Blob([bytes]).stream(), contentType: tipo || "audio/webm" }, language: "es", smart_format: true, punctuate: true });
    const t = r?.results?.channels?.[0]?.alternatives?.[0]?.transcript; if (typeof t === "string") { oidoMotor += " → nova-3"; return t.trim(); } } catch (e) { oidoMotor += " · nova-3 falló: " + String(e.message || e).slice(0, 80); }
  try { const r = await env.AI.run("@cf/openai/whisper", { audio: [...bytes] }); if (typeof r?.text === "string") return r.text.trim(); } catch {}
  return null;
}
// Lo que se dice en un reel (para que la IA escriba su descripción entendiendo de qué habla).
// Llega el audio del vídeo ya extraído en el navegador (WAV 16 kHz mono). "" = no habla nadie (solo música o ruido).
async function oyeReel(env, bytes) {
  const PIDE = "Esto es el audio de un vídeo corto para redes sociales de un negocio. Transcribe literalmente, en español de España, todo lo que dicen las personas, con puntuación. Si no habla nadie (solo música, ruido o sonido ambiente), responde exactamente: SIN_VOZ. No añadas nada más.";
  if (env.GEMINI_API_KEY) for (const modelo of MODELOS_GEMINI(env)) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, { method: "POST", headers: { "x-goog-api-key": env.GEMINI_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ inline_data: { mime_type: "audio/wav", data: b64(bytes) } }, { text: PIDE }] }], generationConfig: { maxOutputTokens: 2500, temperature: 0 } }), signal: AbortSignal.timeout(40000) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { const t = (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("").trim(); return /^SIN_VOZ\.?$/i.test(t) ? "" : t; }
      if ([401, 403].includes(r.status)) break;
    } catch { }
  }
  if (sinCupo()) return null;
  try { const r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64(bytes), language: "es", task: "transcribe" }); if (typeof r?.text === "string") return r.text.trim().length > 12 ? r.text.trim() : ""; } catch (e) { miraCupo(e); }
  return null;
}
// Voz de Gemini: la más humana. Devuelve WAV (si llega PCM en bruto le ponemos la cabecera).
const VOCES_GEMINI = ["Puck", "Fenrir", "Achird", "Orus", "Sadachbia", "Charon"];
const MODELOS_TTS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts", "gemini-3.1-flash-tts-preview"];
let ttsFallo = ""; const ttsAgotado = {};   // modelo → hasta cuándo no insistir (cupo gratis agotado)
function pcmAWav(pcm, rate) {
  const h = new DataView(new ArrayBuffer(44)), w = (i, x) => [...x].forEach((c, j) => h.setUint8(i + j, c.charCodeAt(0)));
  w(0, "RIFF"); h.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt "); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, "data"); h.setUint32(40, pcm.length, true);
  const o = new Uint8Array(44 + pcm.length); o.set(new Uint8Array(h.buffer), 0); o.set(pcm, 44); return o;
}
async function vozGemini(env, texto, voz) {
  if (!env.GEMINI_API_KEY) return null;
  const limite = Date.now() + 9000; ttsFallo = "";
  for (const modelo of MODELOS_TTS) {
    if (Date.now() > limite - 1000) break;
    if (ttsAgotado[modelo] > Date.now()) { ttsFallo += modelo + " sin cupo; "; continue; }
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, { method: "POST", headers: { "x-goog-api-key": env.GEMINI_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: texto }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } } } }),
        signal: AbortSignal.timeout(Math.max(1000, limite - Date.now())) });
      const j = await r.json().catch(() => ({}));
      const d = j.candidates?.[0]?.content?.parts?.find((x) => x.inlineData)?.inlineData;
      if (r.ok && d?.data) {
        const bin = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)), tipo = (d.mimeType || "").toLowerCase();
        if (/wav/.test(tipo) || (bin[0] === 0x52 && bin[1] === 0x49)) return { audio: bin, tipo: "audio/wav", nombre: "gemini:" + voz + " - " + modelo };
        const rate = +(tipo.match(/rate=(\d+)/)?.[1] || 24000); return { audio: pcmAWav(bin, rate), tipo: "audio/wav", nombre: "gemini:" + voz + " - " + modelo };
      }
      ttsFallo += modelo + " " + r.status + "; ";
      if (r.status === 429) ttsAgotado[modelo] = Date.now() + 20 * 60 * 1000;   // no vuelve a probar ese modelo en 20 min
      if ([401, 403].includes(r.status)) return null;
    } catch { ttsFallo += modelo + " tardó; "; }
  }
  return null;
}
async function vozLiam(env, texto, pide) {
  if (String(pide || "").startsWith("g:")) { const v = await vozGemini(env, texto, VOCES_GEMINI.includes(pide.slice(2)) ? pide.slice(2) : "Puck"); if (v) return v; }
  if (sinCupo()) return null;
  const orden = pide && VOCES_LIAM.includes(pide) ? [pide, ...VOCES_LIAM.filter((x) => x !== pide)] : VOCES_LIAM;
  for (const speaker of orden) {
    try { const a = await audioDe(await env.AI.run("@cf/deepgram/aura-2-es", { text: texto, speaker })); if (a && a.length > 800) return { audio: a, tipo: "audio/mpeg", nombre: "aura-2-es:" + speaker }; } catch (e) { miraCupo(e); if (sinCupo()) return null; }
  }
  try { const a = await audioDe(await env.AI.run("@cf/myshell-ai/melotts", { prompt: texto, lang: "es" })); if (a && a.length > 800) return { audio: a, tipo: "audio/mpeg", nombre: "melotts" }; } catch {}
  return null;
}

// ── Archivos: lectura con soporte de Range (Safari lo necesita para reproducir vídeo) ──
const TROZO = 24 * 1024 * 1024;                   // archivos grandes: trozos de 24 MB (m:id:0, m:id:1…)
async function sirveGrande(req, env, id, meta) {
  const total = meta.tam, tr = meta.trozo, base = { "content-type": meta.tipo, "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" };
  const m = (req.headers.get("range") || "").match(/bytes=(\d*)-(\d*)/);
  let ini = 0, fin = total - 1, estado = 200;
  if (m) {
    ini = m[1] === "" ? total - Number(m[2]) : Number(m[1]);
    fin = m[1] !== "" && m[2] !== "" ? Math.min(Number(m[2]), total - 1) : total - 1;
    if (ini < 0) ini = 0;
    if (ini > fin || ini >= total) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
    estado = 206; base["content-range"] = `bytes ${ini}-${fin}/${total}`;
  }
  const { readable, writable } = new FixedLengthStream(fin - ini + 1);
  (async () => {
    const w = writable.getWriter();
    try {
      for (let n = Math.floor(ini / tr); n <= Math.floor(fin / tr); n++) {
        const buf = await env.MEDIA.get(`m:${id}:${n}`, { type: "arrayBuffer", cacheTtl: 86400 });
        const desde = Math.max(ini - n * tr, 0), hasta = Math.min(fin - n * tr, buf.byteLength - 1);
        await w.write(new Uint8Array(buf, desde, hasta - desde + 1));
      }
      await w.close();
    } catch (e) { await w.abort(e); }
  })();
  return new Response(readable, { status: estado, headers: { ...base, "content-length": String(fin - ini + 1) } });
}
async function sirveArchivo(req, env, id) {
  const { value, metadata } = await env.MEDIA.getWithMetadata("m:" + id, { type: "arrayBuffer", cacheTtl: 86400 });
  if (!value) return new Response("No encontrado", { status: 404 });
  if (metadata?.partes) return sirveGrande(req, env, id, metadata);
  const tipo = metadata?.tipo || "application/octet-stream", total = value.byteLength;
  const base = { "content-type": tipo, "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" };
  const m = (req.headers.get("range") || "").match(/bytes=(\d*)-(\d*)/);
  if (m) {
    let ini = m[1] === "" ? total - Number(m[2]) : Number(m[1]);
    let fin = m[1] !== "" && m[2] !== "" ? Math.min(Number(m[2]), total - 1) : total - 1;
    if (ini < 0) ini = 0;
    if (ini > fin || ini >= total) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
    return new Response(value.slice(ini, fin + 1), { status: 206, headers: { ...base, "content-range": `bytes ${ini}-${fin}/${total}`, "content-length": String(fin - ini + 1) } });
  }
  return new Response(value, { headers: { ...base, "content-length": String(total) } });
}


// ── Avisos al teléfono (Web Push: VAPID + cifrado aes128gcm, RFC 8291/8292) ──
const b64uDec = (t) => { t = String(t).replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
const une = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const hmac = async (k, d) => new Uint8Array(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", k, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), d));
let VAPID = null;
async function vapid(env) {
  if (VAPID) return VAPID;
  const j = JSON.parse(env.VAPID_JWK);
  const priv = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: j.x, y: j.y, d: j.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return (VAPID = { priv, pub: b64u(une(new Uint8Array([4]), b64uDec(j.x), b64uDec(j.y))) });
}
async function enviaPush(env, sub, datos) {
  const v = await vapid(env), ep = new URL(sub.endpoint), ahora = Math.floor(Date.now() / 1000);
  const ini = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + b64u(enc.encode(JSON.stringify({ aud: ep.origin, exp: ahora + 12 * 3600, sub: DOMINIO })));
  const jwt = ini + "." + b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, v.priv, enc.encode(ini)));
  const uaPub = b64uDec(sub.keys.p256dh), auth = b64uDec(sub.keys.auth);
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, par.privateKey, 256));
  const ikm = await hmac(await hmac(auth, ecdh), une(enc.encode("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
  const sal = crypto.getRandomValues(new Uint8Array(16)), prk = await hmac(sal, ikm);
  const cek = (await hmac(prk, une(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, une(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cif = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, une(enc.encode(JSON.stringify(datos)), new Uint8Array([2]))));
  const cuerpo = une(sal, new Uint8Array([0, 0, 16, 0, 65]), asPub, cif);
  const r = await fetch(sub.endpoint, { method: "POST", body: cuerpo, headers: { "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: "high", authorization: `vapid t=${jwt}, k=${v.pub}` } });
  return r.status;
}
// Envía a todas las suscripciones de un almacén y borra las que ya no existen.
async function avisa(env, donde, datos) {
  if (!env.VAPID_JWK) return 0;
  const { subs = [] } = await pideEn(env, donde, "subs", {});
  let ok = 0;
  await Promise.all(subs.map(async (sb) => {
    try { const st = await enviaPush(env, sb, datos); if (st === 404 || st === 410) await pideEn(env, donde, "subDel", { endpoint: sb.endpoint }); else if (st < 300) ok++; }
    catch {}
  }));
  return ok;
}
// ── Instagram (API oficial de Meta). El cliente decide qué publica y cuándo; el gestor ve la cola y las métricas. ──
// Nunca se guardan contraseñas: el cliente da permiso en Facebook y aquí solo queda el token de su página.
const GV = "v22.0";
const IG_SCOPE = "instagram_basic,instagram_content_publish,instagram_manage_insights,pages_show_list,pages_read_engagement,business_management";
async function gpide(env, ruta, params = {}, metodo = "GET") {
  const u = new URL((env.GRAPH_BASE || "https://graph.facebook.com") + "/" + GV + ruta);
  let body;
  if (metodo === "GET") for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  else body = new URLSearchParams(params);
  const r = await fetch(u, { method: metodo, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || "Instagram respondió " + r.status);
  return j;
}
// Enlace público y con caducidad (2 días) para que Instagram descargue el archivo.
const pubURL = async (env, id) => { const e = Date.now() + 2 * 864e5; return `${DOMINIO}/pub/${encodeURIComponent(id)}?e=${e}&f=${await firma(env.CLAVE, "pub:" + id + ":" + e)}`; };
const tipoDe = async (env, id) => { const x = await env.MEDIA.getWithMetadata("m:" + id, { type: "stream" }); try { await x.value?.cancel(); } catch {} return x.metadata?.tipo || ""; };
const fechaHora = (t) => new Date(t).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
// Avanza una publicación: crea el contenedor, espera a que Instagram procese los vídeos y publica. Devuelve "hecho" o "espera".
async function igPaso(env, ig, it) {
  const tok = ig.token, uid = ig.id, url = (p) => pubURL(env, p.video ? p.assetId : p.jpg || p.assetId);
  if (!it.contenedor && !it.hijos) {
    if (it.kind === "carrusel" && it.piezas.length > 1) {
      it.hijos = [];
      for (const p of it.piezas) it.hijos.push((await gpide(env, `/${uid}/media`, p.video ? { media_type: "VIDEO", video_url: await url(p), is_carousel_item: "true", access_token: tok } : { image_url: await url(p), is_carousel_item: "true", access_token: tok }, "POST")).id);
    } else {
      const p = it.piezas[0];
      it.contenedor = (await gpide(env, `/${uid}/media`, p.video ? { media_type: "REELS", video_url: await url(p), caption: it.caption, share_to_feed: "true", access_token: tok } : { image_url: await url(p), caption: it.caption, access_token: tok }, "POST")).id;
    }
  }
  if (!it.contenedor) {
    for (const h of it.hijos) {
      const s = (await gpide(env, "/" + h, { fields: "status_code,status", access_token: tok })).status_code;
      if (s === "ERROR" || s === "EXPIRED") throw new Error("Instagram no aceptó un elemento del carrusel");
      if (s && s !== "FINISHED") return "espera";
    }
    it.contenedor = (await gpide(env, `/${uid}/media`, { media_type: "CAROUSEL", children: it.hijos.join(","), caption: it.caption, access_token: tok }, "POST")).id;
  }
  const s = await gpide(env, "/" + it.contenedor, { fields: "status_code,status", access_token: tok });
  if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error("Instagram no pudo procesar el archivo" + (s.status ? " (" + s.status + ")" : ""));
  if (s.status_code && s.status_code !== "FINISHED") return "espera";
  const pub = await gpide(env, `/${uid}/media_publish`, { creation_id: it.contenedor, access_token: tok }, "POST");
  it.igId = pub.id;
  try { it.enlace = (await gpide(env, "/" + pub.id, { fields: "permalink", access_token: tok })).permalink || ""; } catch {}
  return "hecho";
}
// ── Calendario de publicaciones: cada semana, las mejores horas y qué publicar en cada una ──
const PLAN_BASE = { reel: { lab: "20:30", fin: "11:00" }, carrusel: { lab: "13:30", fin: "12:30" }, foto: { lab: "09:30", fin: "10:30" }, historia: { lab: ["09:00", "14:00", "20:00"], fin: ["11:00", "20:00"] } };
const ROTA = ["foto", "reel", "carrusel", "reel", "foto", "reel", "carrusel"];          // lunes a domingo: una publicación al día
const NOMBRES_DIA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const madrid = (t = Date.now()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, dow: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday), hora: Number(p.hour) };
};
const sumaDias = (f, n) => { const d = new Date(f + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const lunesDe = (t = Date.now()) => { const m = madrid(t); return sumaDias(m.fecha, -m.dow); };
const tipoDeMedia = (m) => (m.kind === "video" ? "reel" : m.kind);
// Lo publicado en su Instagram (si está conectado): para ver a qué horas les funciona mejor cada formato y no repetir temas.
async function igHistorial(env, ig) {
  try {
    const j = await gpide(env, "/" + ig.id + "/media", { fields: "caption,media_type,media_product_type,timestamp,like_count,comments_count", limit: "100", access_token: ig.token });
    return (j.data || []).map((p) => ({ tipo: p.media_product_type === "REELS" || p.media_type === "VIDEO" ? "reel" : p.media_type === "CAROUSEL_ALBUM" ? "carrusel" : "foto", t: Date.parse(p.timestamp), eng: (p.like_count || 0) + 2 * (p.comments_count || 0), caption: String(p.caption || "").replace(/\s+/g, " ").slice(0, 140) }));
  } catch { return []; }
}
// Hora con más interacción media para un formato (mínimo 8 publicaciones en 6 meses y 2 en esa hora); si no hay datos, null.
const mejorHora = (posts, tipo) => {
  const l = posts.filter((p) => p.tipo === tipo && p.t > Date.now() - 180 * 864e5);
  if (l.length < 8) return null;
  const g = {};
  for (const p of l) { const h = madrid(p.t).hora; (g[h] = g[h] || []).push(p.eng); }
  const mejor = Object.entries(g).filter(([, v]) => v.length >= 2).map(([h, v]) => [Number(h), v.reduce((a, b) => a + b, 0) / v.length]).sort((a, b) => b[1] - a[1])[0];
  return mejor ? String(mejor[0]).padStart(2, "0") + ":00" : null;
};
// «#a #b», «a, b c», ["a b", "#c"] → «#a #bc #c»: cada hashtag de varias palabras queda junto.
const limpiaHashtags = (x) => { const t = Array.isArray(x) ? x.join(",") : String(x); const l = t.includes("#") ? t.split("#") : t.includes(",") ? t.split(",") : t.split(/\s+/);
  const vacias = new Set(["de", "del", "en", "el", "la", "los", "las", "y", "o", "con", "por", "para", "un", "una", "a", "al"]);
  return [...new Set(l.map((w) => w.replace(/[^\p{L}\p{N}_]/gu, "")).filter((w) => w && !vacias.has(w.toLowerCase())))].slice(0, 4).map((w) => "#" + w).join(" "); };
// Regla de hashtags de cada cliente: 4 como máximo, ciudad + zona + 2 del sector.
const reglaHashtags = (C) => { const h = C?.hashtags; if (!h) return "HASHTAGS: como máximo 4, nunca más."; return `HASHTAGS: como máximo 4, NUNCA más. Elige los más potentes para Instagram y el SEO local: 1) ${h.ciudad} (siempre), 2) ${h.zona}, 3 y 4) los dos del sector que mejor encajen con lo que se ve, de esta lista de los más buscados en España: ${h.sector.join(" ")}. Nada de hashtags inventados, largos o con frases.`; };
const conTiempo = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error("tiempo")), ms))]);
const jsonLista = (t) => { try { const m = String(t).match(/\[[\s\S]*\]/); return m ? JSON.parse(m[0]) : []; } catch { return []; } };
async function generaPlan(env, cli) {
  const C = CLIENTES[cli], B = C.plan || PLAN_BASE;
  const e = await pideEn(env, cli, "leer", {}), ig = await pideEn(env, cli, "igLeer", { conToken: true });
  const posts = ig.conectado ? await igHistorial(env, ig) : [];
  const anterior = (await pideEn(env, cli, "planLeer", {})).plan;
  const horas = { historia: B.historia };
  let datos = false;
  for (const t of ["reel", "carrusel", "foto"]) { const h = mejorHora(posts, t); if (h) datos = true; horas[t] = { lab: h || B[t].lab, fin: B[t].fin }; }
  // Piezas: primero las que aún no se han publicado, en el orden de la biblioteca; las recomendadas la semana pasada, al final.
  const piezas = (e.media || []).filter((m) => m.uso !== "animacion");
  const enIG = new Set((ig.cola || []).filter((x) => ["publicada", "programada", "procesando"].includes(x.estado)).map((x) => x.mediaId));
  const yaPublicada = (m) => !!m.publicadaEn || enIG.has(m.id);
  const antes = new Set((anterior?.dias || []).flatMap((d) => d.huecos).filter((h) => h.tipo !== "historia").map((h) => h.mediaId));
  const libres = {};
  for (const t of ["reel", "carrusel", "foto"]) {
    const l = piezas.filter((m) => tipoDeMedia(m) === t && !yaPublicada(m));
    libres[t] = [...l.filter((m) => !antes.has(m.id)), ...l.filter((m) => antes.has(m.id))];
  }
  const recuerdo = piezas.filter(yaPublicada).sort((a, b) => (b.publicadaEn || 0) - (a.publicadaEn || 0));
  const semana = lunesDe(), dias = [], feed = [], hist = [], feedDia = [], histDia = [];
  const mini = (m) => (m ? m.posterId || m.assetId || "" : "");
  // Horario fijo del cliente (sale de sus estadísticas reales; lo guarda el gestor en site.calendario) o, si no hay, el de su sector.
  const K = e.site?.calendario, fijo = Array.isArray(K?.dias) && K.dias.length === 7;
  let ri = 0;
  const otroRecuerdo = (alt) => (recuerdo.length ? recuerdo[ri++ % recuerdo.length] : alt);
  for (let i = 0; i < 7; i++) {
    const fecha = sumaDias(semana, i), finde = i >= 5, huecos = [];
    let solo = "";
    if (fijo) {
      const dd = { ...K.dias[i], ...(K.excepciones?.[fecha] || {}) };
      let hp = null, mf = null;
      if (dd.feed?.tipo) {
        const t = dd.feed.tipo;
        // Si el plan de la semana marca un tema concreto, se graba para eso: no se asigna una pieza cualquiera.
        mf = dd.tema ? null : (libres[t] || []).shift() || null;
        hp = { id: fecha + "-p", tipo: t, hora: dd.feed.hora, mediaId: mf?.id || "", titulo: mf?.title || "", mini: mini(mf), texto: mf?.caption || "", hashtags: mf?.hashtags || "", idea: dd.tema || "", tema: dd.tema || "", guia: dd.feed.que || "" };
        feed.push(hp); feedDia.push(i); huecos.push(hp);
      } else solo = dd.que || "Solo historias";
      const hs = Array.isArray(dd.historias) ? dd.historias : [];
      hs.forEach((hora, j) => {
        const bl = K.bloques || [], guia = bl[Math.min(j, bl.length - 1)] || "";
        const adelanto = !!(hp && j === hs.length - 1 && hora <= hp.hora);
        const sm = adelanto ? mf : otroRecuerdo(mf);
        const hh = { id: fecha + "-h" + j, tipo: "historia", hora, mediaId: sm?.id || "", titulo: sm?.title || "", mini: mini(sm), texto: "", hashtags: "", idea: "", guia, recuerdo: !!(sm && sm !== mf), adelanto, tema: dd.tema || "" };
        hist.push(hh); histDia.push(i); huecos.push(hh);
      });
    } else {
      let tipo = ROTA[i];
      if (!libres[tipo].length) tipo = ["reel", "carrusel", "foto"].sort((a, b) => libres[b].length - libres[a].length)[0];
      const m = libres[tipo].shift() || null;
      const hp = { id: fecha + "-p", tipo: m ? tipoDeMedia(m) : ROTA[i], hora: horas[m ? tipoDeMedia(m) : ROTA[i]][finde ? "fin" : "lab"], mediaId: m?.id || "", titulo: m?.title || "", mini: mini(m), texto: m?.caption || "", hashtags: m?.hashtags || "", idea: "" };
      const hs = horas.historia[finde ? "fin" : "lab"], sm = recuerdo.length ? recuerdo[i % recuerdo.length] : m;
      const hh = { id: fecha + "-h", tipo: "historia", hora: hs[i % hs.length], mediaId: sm?.id || "", titulo: sm?.title || "", mini: mini(sm), texto: "", hashtags: "", idea: "", recuerdo: !!(sm && sm !== m) };
      feed.push(hp); feedDia.push(i); hist.push(hh); histDia.push(i); huecos.push(hh, hp);
    }
    dias.push({ fecha, nombre: NOMBRES_DIA[i], solo, huecos: huecos.sort((a, b) => a.hora.localeCompare(b.hora)) });
  }
  // Resumen de horas para la cabecera del calendario.
  const resumen = fijo && Array.isArray(K.resumen) ? K.resumen : [
    { nombre: "Reels", hora: horas.reel.lab, detalle: "laborables · " + horas.reel.fin + " fin de semana" },
    { nombre: "Carruseles", hora: horas.carrusel.lab, detalle: "laborables · " + horas.carrusel.fin + " fin de semana" },
    { nombre: "Fotos", hora: horas.foto.lab, detalle: "laborables · " + horas.foto.fin + " fin de semana" },
    { nombre: "Historias", hora: horas.historia.lab.join(" · "), detalle: "laborables · " + horas.historia.fin.join(" · ") + " fin de semana" }];
  // La IA escribe el texto de cada publicación y la idea de cada historia, con el tono del cliente.
  const system = [C.marca, e.site?.conocimiento ? "Lo que debes saber de este negocio (datos fiables): " + e.site.conocimiento : "", fijo && K.contexto ? String(K.contexto) : ""].filter(Boolean).join("\n\n");
  const recientes = posts.slice(0, 12).map((p) => p.caption).filter(Boolean);
  const ctx = recientes.length ? "\nYa publicado hace poco en su Instagram (no repitas estos temas ni frases): " + JSON.stringify(recientes) : "";
  const pFeed = `Prepara el texto de Instagram de cada publicación de esta semana. Si la pieza ya tiene texto, mejóralo sin cambiar lo que dice. Si no hay pieza (titulo vacío), en "idea" propón qué grabar o fotografiar y deja "texto" con un borrador. Si hay "tema", el texto y la idea tratan exactamente de ese tema. Respeta la "guia" de cada publicación.${ctx}
Publicaciones: ${JSON.stringify(feed.map((h, i) => ({ i, dia: NOMBRES_DIA[feedDia[i]], hora: h.hora, formato: h.tipo, titulo: h.titulo, tema: h.tema || "", guia: h.guia || "", texto_actual: h.texto.slice(0, 400) })))}
En "hashtags" pon una lista de 4 hashtags como máximo, cada uno empezando por # y sin espacios. ${reglaHashtags(C)}
Responde SOLO con un JSON válido: [{"i":0,"texto":"pie de foto listo para publicar: 2 a 4 frases, cercano, con una llamada a la acción","hashtags":["#unapalabra","#otrohashtag"],"idea":""}]`;
  const pHist = `Prepara cada historia de Instagram de esta semana. Cada una tiene su "guia" (para qué sirve ese bloque): respétala. Si "adelanto" es true, va justo antes de la publicación del día y lleva a reservar. Si hay "tema", va de ese tema. Si "recuerdo" es true, la pieza ya se publicó en el feed: dale una segunda vida en historias (encuesta, pregunta, cuenta atrás, «¿lo has probado?»…), sin repetir el mismo texto. Si no, es un adelanto de la publicación del día.${ctx}
Historias: ${JSON.stringify(hist.map((h, i) => ({ i, dia: NOMBRES_DIA[histDia[i]], hora: h.hora, pieza: h.titulo, guia: h.guia || "", tema: h.tema || "", adelanto: !!h.adelanto, recuerdo: h.recuerdo })))}
Responde SOLO con un JSON válido: [{"i":0,"idea":"qué poner en la historia y qué sticker usar, una frase","texto":"texto corto sobre la imagen, máximo 12 palabras"}]`;
  const [rf, rh] = await Promise.all([pFeed, pHist].map((pr) => conTiempo(ia(env, { system, messages: [{ role: "user", content: pr }] }), 22000).then(jsonLista).catch(() => [])));
  for (const x of rf) { const h = feed[Number(x.i)]; if (!h) continue; if (x.texto) h.texto = String(x.texto).slice(0, 2000); if (x.hashtags) h.hashtags = limpiaHashtags(x.hashtags); if (x.idea && !(h.tema && h.tipo !== "historia")) h.idea = String(x.idea).slice(0, 400); }
  for (const x of rh) { const h = hist[Number(x.i)]; if (!h) continue; if (x.idea) h.idea = String(x.idea).slice(0, 300); if (x.texto) h.texto = String(x.texto).slice(0, 200); }
  return { semana, generado: Date.now(), fuente: fijo ? "fijo" : datos ? "instagram" : "sector", fuenteTexto: fijo ? String(K.fuente || "") : "", datos: fijo && Array.isArray(K.datos) ? K.datos : [], reglas: fijo && Array.isArray(K.reglas) ? K.reglas : [], ia: rf.length > 0 || rh.length > 0, horas, resumen, dias };
}
const dispositivo = (ua = "") => /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Macintosh/.test(ua) ? "Mac" : /Windows/.test(ua) ? "PC" : "Navegador";
const diaDe = (t) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
// «vie 12 dic · 10:30» para los avisos de la agenda.
const cuando = (c) => { let f = c.fecha; try { f = new Date(c.fecha + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }); } catch {} return f + " · " + c.hora; };
const corta = (t, n = 90) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
// Comprueba fecha, hora y qué se quiere grabar. Devuelve { error } o { datos }.
function citaValida(b, cliente) {
  const fecha = String(b.fecha || ""), hora = String(b.hora || ""), que = String(b.que || "").trim().slice(0, 600);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(new Date(fecha + "T12:00:00Z"))) return { error: "Elige una fecha" };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { error: "Elige una hora" };
  if (!que) return { error: "Cuéntanos qué queréis grabar" };
  if (cliente && fecha < diaDe(Date.now())) return { error: "Esa fecha ya ha pasado" };
  return { datos: { fecha, hora, que } };
}

// IP real de quien visita. Si llega por la puerta de entrada propia (servidor fuera de Cloudflare, contra los bloqueos
// de LaLiga), la puerta la manda en X-FMS-IP firmada con la clave PROXY_CLAVE; si no, la da Cloudflare.
const ipDe = (req, env) => { const c = req.headers.get("x-fms-clave") || ""; return env.PROXY_CLAVE && c && igual(c, String(env.PROXY_CLAVE)) ? (req.headers.get("x-fms-ip") || "?").slice(0, 60) : req.headers.get("cf-connecting-ip") || "?"; };
const HTML = (t) => new Response(t, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex, nofollow", "referrer-policy": "same-origin" } });
const ir = (a) => new Response(null, { status: 302, headers: { location: a } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname, metodo = req.method;
    // Enlaces antiguos (workers.dev y la web de Lazareno) → Franz Mir Studio
    if (url.hostname.endsWith(".workers.dev") || url.hostname.startsWith("redeslazarenogourmetaranjuez.")) return Response.redirect(DOMINIO + (p.startsWith("/m/") ? p : "/"), 301);
    if (ESTATICOS[p]) return new Response(ESTATICOS[p][0], { headers: { "content-type": ESTATICOS[p][1], "cache-control": p === "/sw.js" ? "no-cache" : "public, max-age=86400" } });
    if (p === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });
    const s = await sesion(req, env);
    const admin = s?.rol === "admin";
    const claves = (() => { try { return JSON.parse(env.CLAVES_CLIENTES || "{}"); } catch { return {}; } })();

    // ── Página de entrada (usuario y contraseña) ──
    if (p === "/" || p === "/index.html") {
      if (s?.rol === "cliente" && CLIENTES[s.cliente]) return ir("/c/" + s.cliente + "/");
      if (admin) return ir("/crm");
      return HTML(ENTRADA.replace("{{SESION_JSON}}", JSON.stringify(admin ? { rol: "admin", nombre: s.nombre, clientes: Object.entries(CLIENTES).map(([id, c]) => ({ id, nombre: c.nombre })) } : null)));
    }
    if (p === "/api/login" && metodo === "POST") {
      const ip = ipDe(req, env);
      if ((await pideEn(env, "_studio", "freno", { ip })).bloqueado) return json({ error: "Demasiados intentos. Espera 15 minutos." }, 429);
      const { usuario = "", clave = "" } = await req.json().catch(() => ({}));
      const u = normaliza(usuario);
      let ses = null;
      if (["franz", "franzmir", "franzmirstudio", "fran", "franmira", "franmirastudio"].includes(u) && igual(String(clave), String(env.PIN_ADMIN))) ses = { rol: "admin", nombre: "Franz" };
      else { const id = clientePorUsuario(usuario); if (id && claves[id] && igual(String(clave), String(claves[id]))) ses = { rol: "cliente", cliente: id, nombre: CLIENTES[id].corto }; }
      if (!ses) { await pideEn(env, "_studio", "fallo", { ip }); return json({ error: "Usuario o contraseña incorrectos" }, 401); }
      await pideEn(env, "_studio", "acierto", { ip });
      ses.exp = Date.now() + DIAS * 864e5;
      return json({ rol: ses.rol, destino: ses.rol === "cliente" ? "/c/" + ses.cliente + "/" : "/crm" }, 200, { "set-cookie": await cookie(env, ses) });
    }
    // Estudio: solo con el PIN (botón discreto de la entrada). Da la sesión del gestor.
    if (p === "/api/entrar" && metodo === "POST") {
      const ip = ipDe(req, env);
      if ((await pideEn(env, "_studio", "freno", { ip })).bloqueado) return json({ error: "Demasiados intentos. Espera 15 minutos." }, 429);
      const { pin = "" } = await req.json().catch(() => ({}));
      if (!igual(String(pin), String(env.PIN_ADMIN))) { await pideEn(env, "_studio", "fallo", { ip }); return json({ error: "PIN incorrecto" }, 401); }
      await pideEn(env, "_studio", "acierto", { ip });
      return json({ rol: "admin", nombre: "Franz" }, 200, { "set-cookie": await cookie(env, { rol: "admin", nombre: "Franz", exp: Date.now() + DIAS * 864e5 }) });
    }
    if (p === "/api/salir") return json({ ok: true }, 200, { "set-cookie": "lz=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" });

    // ── CRM del gestor: los dos clientes en una sola pantalla ──
    if (p === "/crm" || p === "/crm/") {
      if (!admin) return ir("/");
      return HTML(CRM.replace("{{SESION_JSON}}", JSON.stringify({ nombre: s.nombre, clientes: Object.entries(CLIENTES).map(([id, c]) => ({ id, nombre: c.nombre, corto: c.corto })) })));
    }
    // ── Liam (pruebas): solo el gestor; aún no está enlazado desde el estudio ──
    if (p === "/liam" || p === "/liam/") { if (!admin) return ir("/"); return HTML(LIAM); }
    if (p === "/api/liam/charla" && metodo === "POST") {
      if (!admin) return json({ error: "Solo el estudio" }, 403);
      const b = await req.json().catch(() => ({}));
      const imagen = typeof b.imagen === "string" && b.imagen.length < 1_500_000 ? b.imagen.replace(/^data:image\/\w+;base64,/, "") : null;
      const mem = await memoriaLiam(env), sis = sistemaLiam(mem) + (imagen ? "\n(Ahora mismo te llega una imagen de " + (b.fuente === "pantalla" ? "la pantalla de Franz" : "la cámara de Franz") + ".)" : "");
      const responde = async (bruto, ia) => { const e = await etiquetasLiam(env, bruto, mem); return json({ texto: limpiaHablado(e.texto), animaciones: e.anims, aprende: e.aprende, ia, ms: Date.now() - t0 }); };
      const msgs = (Array.isArray(b.mensajes) ? b.mensajes : []).slice(-14).filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string").map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
      if (!msgs.length || msgs.at(-1).role !== "user") return json({ error: "Sin mensaje" }, 400);
      const t0 = Date.now();
      try {
        if (env.ANTHROPIC_API_KEY) {
          const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
            body: JSON.stringify({ model: env.MODELO_LIAM || "claude-sonnet-5-5", max_tokens: 500, system: sis, messages: msgs }) });
          const j = await r.json().catch(() => ({}));
          if (r.ok) return responde(j.content.map((x) => x.text || "").join(""), "claude:" + (j.model || ""));
        }
        if (env.GEMINI_API_KEY) { const g = await gemini(env, sis, msgs, 500, imagen); if (g) return responde(g.texto, "gemini:" + g.modelo + (imagen ? " +imagen" : "")); }
        const r = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "system", content: sis + "\n\nRespondes siempre en español de España." }, ...msgs], max_tokens: 320 });
        return responde(typeof r.response === "string" ? r.response : JSON.stringify(r.response), "workers-ai" + (env.GEMINI_API_KEY ? " (Gemini falló: " + geminiFallo + ")" : ""));
      }
      catch (e) { return json({ error: String(e.message || e).slice(0, 200) }, 502); }
    }
    // Escuchar y contestar en UNA sola llamada a Gemini (más rápido que transcribir y luego pensar)
    if (p === "/api/liam/escucha" && metodo === "POST") {
      if (!admin) return json({ error: "Solo el estudio" }, 403);
      if (!env.GEMINI_API_KEY) return json({ error: "Sin Gemini" }, 503);
      const b = await req.json().catch(() => ({}));
      const audio = typeof b.audio === "string" && b.audio.length < 4_000_000 ? b.audio : null;
      if (!audio) return json({ error: "Sin audio" }, 400);
      const t0 = Date.now();
      const imagen = typeof b.imagen === "string" && b.imagen.length < 1_500_000 ? b.imagen : null;
      const mem = await memoriaLiam(env);
      const sis = sistemaLiam(mem) + (imagen ? "\n(Junto al audio te llega una imagen de " + (b.fuente === "pantalla" ? "la pantalla de Franz" : "la cámara de Franz") + ".)" : "") +
        "\n\nAhora Franz te habla y recibes su voz como audio. Contesta EXACTAMENTE con este formato de dos líneas:\nOÍDO: transcripción literal de lo que dice Franz (escribe tu nombre siempre «Liam»)\nRESPUESTA: tu respuesta hablada, con tus etiquetas [[...]] al final si hacen falta\n" +
        "Si en el audio no habla nadie (silencio, ruido) o solo se oye tu propia voz repitiendo lo último que dijiste, deja OÍDO y RESPUESTA vacíos." +
        (b.mini ? "\nAhora estás minimizado en una esquina: contesta solo si Franz te nombra (Liam) o sigue claramente la conversación contigo" + (b.ultimoDicho ? " (lo último que dijiste fue: «" + String(b.ultimoDicho).slice(0, 200) + "»)" : "") + "; si no te habla a ti, deja RESPUESTA vacía." : "");
      const msgs = (Array.isArray(b.mensajes) ? b.mensajes : []).slice(-12).filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string").map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
      while (msgs.length && msgs[0].role !== "user") msgs.shift();
      if (msgs.length && msgs.at(-1).role === "user") msgs.pop();
      msgs.push({ role: "user", content: "(Franz te habla: escucha el audio)" });
      const g = await gemini(env, sis, msgs, 500, imagen, audio);
      if (!g) return json({ error: "Gemini no contestó", detalle: geminiFallo }, 502);
      const m = g.texto.match(/O[ÍI]DO:\s*([\s\S]*?)\s*RESPUESTA:\s*([\s\S]*)$/i);
      if (!m) return json({ error: "Formato raro", bruto: g.texto.slice(0, 300) }, 502);
      const e = await etiquetasLiam(env, m[2], mem);
      return json({ oido: m[1].trim(), texto: limpiaHablado(e.texto), animaciones: e.anims, aprende: e.aprende, ia: "gemini:" + g.modelo + " (oído+respuesta)", ms: Date.now() - t0 });
    }
    if (p === "/api/liam/oido" && metodo === "POST") {
      if (!admin) return json({ error: "Solo el estudio" }, 403);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.length < 1200) return json({ texto: "" });
      if (bytes.length > 12 * 1024 * 1024) return json({ error: "Audio demasiado largo" }, 413);
      const t0 = Date.now(), texto = await oidoLiam(env, bytes, (req.headers.get("content-type") || "").split(";")[0]);
      if (texto == null) return json({ error: "No pude transcribir", detalle: oidoMotor }, 502);
      return json({ texto, motor: oidoMotor, ms: Date.now() - t0 });
    }
    if (p === "/api/liam/memoria") {
      if (!admin) return json({ error: "Solo el estudio" }, 403);
      if (metodo === "DELETE") { await env.MEDIA.delete("liam:memoria"); return json({ ok: true }); }
      return json(await memoriaLiam(env));
    }
    if (p === "/api/liam/registro") {
      if (!admin) return json({ error: "Solo el estudio" }, 403);
      const prev = (await env.MEDIA.get("liam:registro", { type: "json" }).catch(() => null)) || [];
      if (metodo === "GET") return json({ lineas: prev });
      const b = await req.json().catch(() => ({}));
      const nuevas = (Array.isArray(b.lineas) ? b.lineas : []).slice(-120).map((l) => String(l).slice(0, 300));
      if (!nuevas.length) return json({ ok: true });
      const sello = new Date().toISOString().slice(5, 19).replace("T", " ");
      const todo = [...prev, `── ${sello} · ${String(b.ua || "").slice(0, 140)}`, ...nuevas].slice(-400);
      await env.MEDIA.put("liam:registro", JSON.stringify(todo));
      return json({ ok: true });
    }
    if (p === "/api/liam/voz" && metodo === "POST") {
      if (!admin) return json({ error: "Solo el estudio" }, 403);
      const b = await req.json().catch(() => ({}));
      const texto = String(b.texto || "").trim().slice(0, 700);
      if (!texto) return json({ error: "Sin texto" }, 400);
      const clave = new Request("https://liam.cache/voz2/" + encodeURIComponent(String(b.voz || "")) + "/" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)))].map((x) => x.toString(16).padStart(2, "0")).join(""));
      const kvClave = "voz2:" + clave.url.split("/voz2/")[1];
      if (texto.length <= 90) { const g = await env.MEDIA.getWithMetadata(kvClave, { type: "arrayBuffer" }).catch(() => null); if (g?.value) return new Response(g.value, { headers: { "content-type": g.metadata?.tipo || "audio/wav", "cache-control": "no-store", "x-liam-voz": (g.metadata?.nombre || "") + " (guardada)" } }); }
      const guardada = await caches.default.match(clave).catch(() => null);
      if (guardada) return new Response(guardada.body, { headers: { "content-type": guardada.headers.get("content-type"), "cache-control": "no-store", "x-liam-voz": (guardada.headers.get("x-liam-voz") || "") + " (guardada)" } });
      const v = await vozLiam(env, texto, b.voz);
      if (!v) return json({ error: sinCupo() ? "Sin cupo de voz hoy" : "Sin voz", detalle: ttsFallo }, 503);
      if (texto.length <= 90) ctx.waitUntil?.(env.MEDIA.put(kvClave, v.audio, { metadata: { tipo: v.tipo, nombre: v.nombre }, expirationTtl: 60 * 60 * 24 * 30 }).catch(() => {}));
      ctx.waitUntil?.(caches.default.put(clave, new Response(v.audio.slice ? v.audio.slice(0) : v.audio, { headers: { "content-type": v.tipo, "x-liam-voz": v.nombre, "cache-control": "public, max-age=2592000" } })).catch(() => {}));
      return new Response(v.audio, { headers: { "content-type": v.tipo, "cache-control": "no-store", "x-liam-voz": v.nombre } });
    }
    // ── Portal de cada cliente ──
    const mc = p.match(/^\/c\/([a-z0-9-]+)\/?$/);
    if (mc) {
      if (!CLIENTES[mc[1]]) return ir("/");
      if (!s || (!admin && s.cliente !== mc[1])) return ir("/");
      if (!p.endsWith("/")) return ir(p + "/");
      return HTML(portalDe(mc[1]));
    }
    if (p.startsWith("/m/")) {
      if (!s) return new Response("Sin acceso", { status: 401 });
      const res = await sirveArchivo(req, env, p.slice(3)), nom = url.searchParams.get("descarga");
      if (!nom || res.status >= 300) return res;
      // ?descarga=nombre: el navegador lo guarda como archivo, sin cargarlo entero en memoria (vídeos originales de cientos de MB).
      const h = new Headers(res.headers), limpio = nom.replace(/[^\w.\-]+/g, "-").slice(0, 120) || "archivo";
      h.set("content-disposition", `attachment; filename="${limpio}"; filename*=UTF-8''${encodeURIComponent(nom.slice(0, 120))}`);
      return new Response(res.body, { status: res.status, headers: h });
    }
    // Archivo público con enlace firmado y caducidad: solo para que Instagram descargue lo que el cliente publica.
    if (p.startsWith("/pub/") && (metodo === "GET" || metodo === "HEAD")) {
      const id = decodeURIComponent(p.slice(5)), e = Number(url.searchParams.get("e")) || 0, f = url.searchParams.get("f") || "";
      if (!/^[\w-]{4,60}$/.test(id) || e < Date.now() || !igual(f, await firma(env.CLAVE, "pub:" + id + ":" + e))) return new Response("Enlace caducado", { status: 403 });
      return sirveArchivo(req, env, id);
    }
    if (!p.startsWith("/api/")) return ir("/");
    // Subida puntual al rodaje con llave de un solo uso: el gestor registra solo la huella (SHA-256) de la llave, caduca en 2 h y solo sirve para el rodaje de ese cliente.
    const msr = p.match(/^\/api\/subida-rodaje\/([a-z0-9-]+)\/(html|img\/[\w.-]{1,80})$/);
    if (msr && metodo === "PUT" && CLIENTES[msr[1]]) {
      const reg = await env.MEDIA.get("rodaje:" + msr[1] + ":subida", "json"), llave = req.headers.get("x-subida") || "";
      const huella = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(llave)))].map((x) => x.toString(16).padStart(2, "0")).join("");
      if (!reg || llave.length < 32 || reg.exp < Date.now() || !igual(huella, String(reg.h))) return json({ error: "Llave no válida" }, 403);
      if (msr[2] === "html") { const t = await req.text(); if (t.length > 3e5) return json({ error: "Demasiado grande" }, 413); await env.MEDIA.put("rodaje:" + msr[1] + ":html", t); return json({ ok: true, bytes: t.length }); }
      const b = await req.arrayBuffer(); if (b.byteLength > 8e6) return json({ error: "Demasiado grande" }, 413);
      await env.MEDIA.put("rodaje:" + msr[1] + ":img:" + msr[2].slice(4), b, { metadata: { tipo: req.headers.get("content-type") || "image/jpeg" } }); return json({ ok: true, bytes: b.byteLength });
    }
    if (!s) return json({ error: "Entra con tu usuario" }, 401);


    // ── Avisos: alta del teléfono, prueba y monitor del gestor ──
    if (p === "/api/push/clave" && metodo === "GET") { if (!env.VAPID_JWK) return json({ error: "Avisos sin configurar" }, 503); return json({ clave: (await vapid(env)).pub }); }
    if ((p === "/api/push/sub" || p === "/api/push/baja" || p === "/api/push/prueba") && metodo === "POST") {
      const donde = admin ? "_studio" : s.cliente;
      if (!donde || (!admin && !CLIENTES[donde])) return json({ error: "Sin acceso" }, 403);
      const b = await req.json().catch(() => ({}));
      if (p === "/api/push/baja") return json(await pideEn(env, donde, "subDel", { endpoint: String(b.endpoint || "") }));
      if (p === "/api/push/prueba") return json({ enviados: await avisa(env, donde, { titulo: "Avisos activados ✓", cuerpo: admin ? "Te avisaré cuando tus clientes entren o descarguen algo." : "Os avisaremos cuando haya contenido nuevo para publicar.", url: admin ? "/crm" : "/c/" + donde + "/", tag: "prueba" }) });
      const sb = b.sub || {};
      if (!/^https:\/\//.test(sb.endpoint || "") || !sb.keys?.p256dh || !sb.keys?.auth) return json({ error: "Suscripción no válida" }, 400);
      return json(await pideEn(env, donde, "subAdd", { sub: { endpoint: sb.endpoint, keys: { p256dh: sb.keys.p256dh, auth: sb.keys.auth } }, disp: dispositivo(req.headers.get("user-agent") || "") }));
    }
    if (p === "/api/monitor" && metodo === "GET") {
      if (!admin) return json({ error: "Solo el gestor" }, 403);
      const lista = await Promise.all(Object.entries(CLIENTES).map(async ([id, c]) => ({ id, nombre: c.nombre, ...(await pideEn(env, id, "actLeer", {})) })));
      return json({ ahora: Date.now(), clientes: lista, misAvisos: ((await pideEn(env, "_studio", "subs", {})).subs || []).length });
    }
    // Prueba de la IA (solo gestor): qué IA contesta ahora mismo.
    if (p === "/api/ia/prueba" && metodo === "GET") {
      if (!admin) return json({ error: "Solo el gestor" }, 403);
      iaUltima = ""; museFallo = "";
      try { const t = await ia(env, { system: "Contesta en una sola frase corta.", messages: [{ role: "user", content: "Di hola y qué modelo eres." }] }); const g = env.GEMINI_API_KEY ? await gemini(env, "Contesta en una sola frase corta.", [{ role: "user", content: "Di hola y qué modelo eres." }], 60) : null;
        return json({ gemini: !!env.GEMINI_API_KEY, geminiModelo: g?.modelo || null, geminiTexto: g?.texto?.slice(0, 120) || null, geminiFallo: g ? "" : geminiFallo, ia: iaUltima, museFallo, muse: !!env.META_MODEL_KEY, modelo: env.MUSE_MODELO || "muse-spark-1.1", texto: String(t).slice(0, 200) }); }
      catch (e) { return json({ ia: iaUltima, error: String(e.message || e).slice(0, 200) }); }
    }
    if (p === "/api/crm" && metodo === "GET") {
      if (!admin) return json({ error: "Solo el gestor" }, 403);
      const lista = await Promise.all(Object.entries(CLIENTES).map(async ([id, c]) => ({ id, nombre: c.nombre, corto: c.corto,
        ...(await pideEn(env, id, "actLeer", { n: 80 })), ...(await pideEn(env, id, "agendaLeer", {})) })));
      return json({ ahora: Date.now(), hoy: diaDe(Date.now()), clientes: lista, misAvisos: ((await pideEn(env, "_studio", "subs", {})).subs || []).length });
    }

    // ── Archivos (comunes; solo el gestor sube o borra) ──
    if (p === "/api/archivo" && metodo === "POST") {
      if (!admin) return json({ error: "Solo el gestor" }, 403);
      const tipo = req.headers.get("content-type") || "application/octet-stream";
      const datos = await req.arrayBuffer();
      if (datos.byteLength > MAX) return json({ error: "Pesa más de 25 MB" }, 413);
      const id = nuevoId();
      await env.MEDIA.put("m:" + id, datos, { metadata: { tipo, tam: datos.byteLength } });
      return json({ id, contentType: tipo, sizeBytes: datos.byteLength });
    }
    if (p === "/api/archivo-grande" && metodo === "POST") {
      if (!admin) return json({ error: "Solo el gestor" }, 403);
      const { tipo = "application/octet-stream", tam = 0 } = await req.json();
      if (!(tam > 0) || tam > 2 * 1024 * 1024 * 1024) return json({ error: "Tamaño no válido" }, 400);
      const id = nuevoId(), partes = Math.ceil(tam / TROZO);
      await env.MEDIA.put("m:" + id, "x", { metadata: { tipo, tam, partes, trozo: TROZO, listo: false } });
      return json({ id, partes, trozo: TROZO, contentType: tipo, sizeBytes: tam });
    }
    const mt = p.match(/^\/api\/archivo-grande\/([\w-]+)\/(\d+)$/);
    if (mt && metodo === "PUT") {
      if (!admin) return json({ error: "Solo el gestor" }, 403);
      const datos = await req.arrayBuffer();
      if (datos.byteLength > TROZO) return json({ error: "Trozo demasiado grande" }, 413);
      await env.MEDIA.put(`m:${mt[1]}:${mt[2]}`, datos);
      return json({ ok: true });
    }
    if (p.startsWith("/api/archivo/") && metodo === "DELETE") {
      if (!admin) return json({ error: "Solo el gestor" }, 403);
      const id = p.split("/").pop();
      const { metadata } = await env.MEDIA.getWithMetadata("m:" + id);
      for (let n = 0; n < (metadata?.partes || 0); n++) await env.MEDIA.delete(`m:${id}:${n}`);
      await env.MEDIA.delete("m:" + id);
      return json({ ok: true });
    }
    if (p === "/api/clientes" && metodo === "GET") { if (!admin) return json({ error: "Solo el gestor" }, 403); return json(Object.entries(CLIENTES).map(([id, c]) => ({ id, nombre: c.nombre, corto: c.corto, marca: c.marca }))); }

    // Vuelta de Facebook tras dar permiso: guarda la cuenta de Instagram del cliente.
    if (p === "/api/ig/vuelta" && metodo === "GET") {
      const [icli, exp, f] = String(url.searchParams.get("state") || "").split(".");
      if (!CLIENTES[icli] || Number(exp) < Date.now() || !igual(f || "", await firma(env.CLAVE, "ig:" + icli + ":" + exp))) return json({ error: "El enlace ha caducado: vuelve a pulsar «Conectar Instagram»" }, 400);
      if (!admin && s.cliente !== icli) return json({ error: "Sin acceso" }, 403);
      const vuelve = (q) => ir((admin ? "/crm?ig=" : "/c/" + icli + "/?ig=") + q + (admin ? "#instagram" : "#inicio"));
      if (url.searchParams.get("error") || !url.searchParams.get("code")) return vuelve("cancelado");
      try {
        const base = { client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET };
        const t1 = await gpide(env, "/oauth/access_token", { ...base, redirect_uri: DOMINIO + "/api/ig/vuelta", code: url.searchParams.get("code") });
        const t2 = await gpide(env, "/oauth/access_token", { ...base, grant_type: "fb_exchange_token", fb_exchange_token: t1.access_token });
        const pags = await gpide(env, "/me/accounts", { fields: "name,access_token,instagram_business_account{id,username}", limit: "50", access_token: t2.access_token });
        const pg = (pags.data || []).find((x) => x.instagram_business_account?.id);
        if (!pg) return vuelve("sin-cuenta");
        const cta = pg.instagram_business_account;
        await pideEn(env, icli, "igPon", { ig: { cli: icli, id: cta.id, username: cta.username || "", pagina: pg.name || "", token: pg.access_token, conectado: Date.now(), por: s.nombre } });
        ctx.waitUntil(avisa(env, "_studio", { titulo: "📲 Instagram conectado", cuerpo: CLIENTES[icli].nombre + (cta.username ? " · @" + cta.username : ""), url: "/crm#instagram", tag: "igcon-" + icli }));
        return vuelve("ok");
      } catch { return vuelve("error"); }
    }

    // ── API de cada cliente: /api/c/<cliente>/… ──
    const ma = p.match(/^\/api\/c\/([a-z0-9-]+)(\/.*)$/);
    if (!ma || !CLIENTES[ma[1]]) return json({ error: "No existe" }, 404);
    const cli = ma[1], r = ma[2];
    if (!admin && s.cliente !== cli) return json({ error: "Sin acceso" }, 403);
    const pideDB = (op, datos) => pideEn(env, cli, op, datos);
    const yo = { rol: admin ? "admin" : "ver", nombre: s.nombre };
    const soloGestor = () => json({ error: "Solo el gestor" }, 403);
    // Rodaje: la sección «Lo que vamos a grabar» (contenido y PDF guardados en KV; solo existe para quien la tenga)
    if (r === "/rodaje" && metodo === "GET") { const h = await env.MEDIA.get("rodaje:" + cli + ":html"); return h ? json({ html: h }) : json({ error: "No hay" }, 404); }
    if (r === "/rodaje.pdf" && metodo === "GET") { const b = await env.MEDIA.get("rodaje:" + cli + ":pdf", "arrayBuffer"); if (!b) return new Response("No hay", { status: 404 });
      return new Response(b, { headers: { "content-type": "application/pdf", "content-disposition": "inline; filename=\"Plan de rodaje.pdf\"", "cache-control": "private, max-age=300" } }); }
    if (r === "/rodaje/subida" && (metodo === "PUT" || metodo === "DELETE")) { if (!admin) return soloGestor(); const k = "rodaje:" + cli + ":subida";
      if (metodo === "DELETE") { await env.MEDIA.delete(k); return json({ ok: true }); }
      const h = String((await req.json().catch(() => ({}))).h || ""); if (!/^[0-9a-f]{64}$/.test(h)) return json({ error: "Huella no válida" }, 400);
      await env.MEDIA.put(k, JSON.stringify({ h, exp: Date.now() + 7200e3 }), { expirationTtl: 7200 }); return json({ ok: true }); }
    // Referencias visuales del rodaje: /rodaje/img/<nombre> (JPEG o WebP guardados en KV)
    const mri = r.match(/^\/rodaje\/img\/([\w.-]{1,80})$/);
    if (mri && metodo === "GET") { const v = await env.MEDIA.getWithMetadata("rodaje:" + cli + ":img:" + mri[1], "arrayBuffer"); if (!v.value) return new Response("No hay", { status: 404 });
      return new Response(v.value, { headers: { "content-type": v.metadata?.tipo || "image/jpeg", "cache-control": "private, max-age=86400" } }); }
    if (mri && (metodo === "PUT" || metodo === "DELETE")) { if (!admin) return soloGestor(); const k = "rodaje:" + cli + ":img:" + mri[1];
      if (metodo === "DELETE") { await env.MEDIA.delete(k); return json({ ok: true }); }
      const b = await req.arrayBuffer(); if (b.byteLength > 8e6) return json({ error: "Demasiado grande" }, 413);
      await env.MEDIA.put(k, b, { metadata: { tipo: req.headers.get("content-type") || "image/jpeg" } }); return json({ ok: true, bytes: b.byteLength }); }
    if ((r === "/rodaje" || r === "/rodaje.pdf") && (metodo === "PUT" || metodo === "DELETE")) {
      if (!admin) return soloGestor();
      const k = "rodaje:" + cli + (r === "/rodaje" ? ":html" : ":pdf");
      if (metodo === "DELETE") { await env.MEDIA.delete(k); return json({ ok: true }); }
      const b = r === "/rodaje" ? await req.text() : await req.arrayBuffer(); await env.MEDIA.put(k, b); return json({ ok: true, bytes: b.length || b.byteLength });
    }

    if (r === "/estado" && metodo === "GET") { const e = await pideDB("leer", {}); if (!admin) delete e.sync; return json({ ...e, yo, cliente: { id: cli, nombre: CLIENTES[cli].nombre } }); }
    if (r === "/info" && metodo === "GET") { const e = await pideDB("leer", {}); return json({ id: cli, nombre: CLIENTES[cli].nombre, marca: CLIENTES[cli].marca, conocimiento: e.site?.conocimiento || "" }); }
    // Actividad del cliente (entradas, tiempo en la web, descargas). Lo que hace el gestor no cuenta.
    if (r === "/evento" && metodo === "POST") {
      if (admin) return json({ ok: true, ignorado: true });
      const b = await req.json().catch(() => ({}));
      const tipo = ["entrada", "latido", "salida", "descarga"].includes(b.tipo) ? b.tipo : null;
      if (!tipo) return json({ error: "tipo" }, 400);
      const disp = dispositivo(req.headers.get("user-agent") || "");
      const res = await pideDB("evento", { tipo, disp, id: String(b.id || "").slice(0, 60), titulo: String(b.titulo || "").slice(0, 120), kind: String(b.kind || "").slice(0, 20) });
      const nom = CLIENTES[cli].nombre;
      if (res.avisar && tipo === "entrada") ctx.waitUntil(avisa(env, "_studio", { titulo: "🟢 " + nom + " ha entrado", cuerpo: "Está en su web ahora mismo · " + disp, url: "/crm#c=" + cli, tag: "ent-" + cli }));
      if (res.avisar && tipo === "descarga") ctx.waitUntil(avisa(env, "_studio", { titulo: "⬇️ " + nom + " ha descargado", cuerpo: (b.titulo ? "«" + String(b.titulo).slice(0, 80) + "»" : "Una pieza") + ({ video: " · reel", foto: " · foto", carrusel: " · carrusel" }[b.kind] || "") + " · " + disp, url: "/crm#avisos", tag: "dl-" + cli + "-" + String(b.id || "").slice(0, 30) }));
      return json({ ok: true });
    }
    // ── Agenda de grabaciones y sugerencias ──
    // El cliente pide fecha (✓). Franz confirma (✓✓). Si el cliente la cambia, vuelve a ✓. Cada paso avisa al otro.
    if (r === "/agenda" && metodo === "GET") return json(await pideDB("agendaLeer", {}));
    // Número de versión: el portal lo mira cada pocos segundos y, si cambia, se actualiza solo.
    if (r === "/ver" && metodo === "GET") return json(await pideDB("verLeer", {}));
    const mag = r.match(/^\/agenda(?:\/([\w-]+))?$/);
    if (mag && ["POST", "PATCH", "DELETE"].includes(metodo)) {
      const b = metodo === "DELETE" ? {} : await req.json().catch(() => ({}));
      let accion = metodo === "POST" ? "nueva" : metodo === "DELETE" ? "anula" : b.accion === "confirmar" ? "confirma" : "cambia";
      if ((accion === "nueva") === !!mag[1]) return json({ error: "No existe" }, 404);
      if (accion === "confirma" && !admin) return soloGestor();
      let datos = null;
      if (accion === "nueva" || accion === "cambia") { const v = citaValida(b, !admin); if (v.error) return json(v, 400); datos = v.datos; }
      const res = await pideDB("agenda", { accion, id: mag[1] || "", datos, admin, quien: admin ? "Franz" : s.nombre });
      if (res.error) return json(res, 400);
      const c = res.item, nom = CLIENTES[cli].nombre, linea = cuando(c) + " — " + corta(c.que);
      if (!admin) ctx.waitUntil(avisa(env, "_studio", { url: "/crm#agenda", tag: "ag-" + c.id,
        ...{ nueva: { titulo: "📅 " + nom + " quiere grabar", cuerpo: linea + " · Toca para confirmar" },
             cambia: { titulo: "✏️ " + nom + " ha cambiado una cita", cuerpo: linea + " · Pendiente de confirmar" },
             anula: { titulo: "❌ " + nom + " ha anulado una cita", cuerpo: linea } }[accion] }));
      else ctx.waitUntil(avisa(env, cli, { url: "/c/" + cli + "/#agenda", tag: "ag-" + c.id,
        ...(accion === "anula" ? { titulo: "Grabación anulada", cuerpo: linea + " · Escríbenos si queréis otra fecha" }
          : { titulo: "✓✓ Grabación confirmada", cuerpo: linea } ) }));
      return json(res);
    }
    if (r === "/sugerencias" && metodo === "POST") {
      const b = await req.json().catch(() => ({})), texto = String(b.texto || "").trim().slice(0, 1500);
      if (!texto) return json({ error: "Escribe tu idea" }, 400);
      const res = await pideDB("sug", { accion: "nueva", texto, quien: admin ? "Franz" : s.nombre });
      if (!admin) ctx.waitUntil(avisa(env, "_studio", { titulo: "💡 Nueva sugerencia de " + CLIENTES[cli].nombre, cuerpo: corta(texto, 140), url: "/crm#sugerencias", tag: "sug-" + res.item.id }));
      return json(res);
    }
    const msg = r.match(/^\/sugerencias\/([\w-]+)$/);
    if (msg && (metodo === "PATCH" || metodo === "DELETE")) {
      if (!admin) return soloGestor();
      const b = metodo === "PATCH" ? await req.json().catch(() => ({})) : {};
      const cambios = {};
      if (["nueva", "vista", "hecha"].includes(b.estado)) cambios.estado = b.estado;
      if (typeof b.respuesta === "string") cambios.respuesta = b.respuesta.trim().slice(0, 1500);
      const res = await pideDB("sug", { accion: metodo === "DELETE" ? "borra" : "cambia", id: msg[1], cambios });
      if (res.error) return json(res, 400);
      if (cambios.respuesta && res.nuevaRespuesta) ctx.waitUntil(avisa(env, cli, { titulo: "💬 Franz ha respondido a vuestra idea", cuerpo: corta(cambios.respuesta, 140), url: "/c/" + cli + "/#agenda", tag: "sug-" + msg[1] }));
      return json(res);
    }
    if (r === "/carpetas" && metodo === "POST") { if (!admin) return soloGestor(); return json(await pideDB("carpeta", await req.json())); }
    if (r === "/sync" && metodo === "GET") { if (!admin) return soloGestor(); return json(await pideDB("syncLeer", { latido: url.searchParams.has("latido") })); }
    if (r === "/sync/pedir" && metodo === "POST") { if (!admin) return soloGestor(); return json(await pideDB("syncPedir", {})); }
    if (r === "/sync/informe" && metodo === "POST") { if (!admin) return soloGestor(); return json(await pideDB("syncInforme", { informe: await req.json() })); }
    if (r === "/media" && metodo === "POST") {
      if (!admin) return soloGestor();
      const doc = await req.json(), res = await pideDB("addMedia", { doc });
      if (doc.uso !== "animacion" && res.id) await pideDB("novedad", { cli, titulo: String(doc.title || "").slice(0, 80), kind: doc.kind });   // aviso al cliente (agrupado)
      return json(res);
    }
    if (r.startsWith("/media/") && (metodo === "DELETE" || metodo === "PATCH")) {
      if (!admin) return soloGestor();
      return json(await pideDB(metodo === "DELETE" ? "delMedia" : "editMedia", { id: decodeURIComponent(r.split("/").pop()), cambios: metodo === "PATCH" ? await req.json() : null }));
    }
    if (r === "/orden" && metodo === "POST") {
      if (!admin) return soloGestor();
      const b = await req.json().catch(() => ({}));
      if (!Array.isArray(b.ids) || !b.ids.length || b.ids.length > 2000) return json({ error: "Lista no válida" }, 400);
      return json(await pideDB("ordena", { ids: b.ids }));
    }
    // ── Calendario de publicaciones (se rehace solo cada lunes; el gestor puede rehacerlo cuando quiera) ──
    if ((r === "/plan" && metodo === "GET") || (r === "/plan/rehacer" && metodo === "POST")) {
      const forzar = r === "/plan/rehacer";
      if (forzar && !admin) return soloGestor();
      const x = await pideDB("planLeer", {});
      const viejo = !x.plan || x.plan.semana !== lunesDe();
      if (forzar || viejo) {
        const g = await pideDB("planGen", { forzar });
        if (g.ok) ctx.waitUntil(generaPlan(env, cli).then((plan) => pideDB("planPon", { plan })).catch((e) => pideDB("planFallo", { error: String(e.message || e).slice(0, 200) })));
        return json({ plan: forzar ? null : x.plan, preparando: true });
      }
      return json({ plan: x.plan, preparando: false });
    }
    if (r === "/plan/hecho" && metodo === "POST") { const b = await req.json().catch(() => ({})); return json(await pideDB("planHecho", { id: String(b.id || ""), hecho: !!b.hecho })); }

    // ── Instagram del cliente ──
    if (r === "/ig" && metodo === "GET") return json({ configurado: !!(env.META_APP_ID && env.META_APP_SECRET), ...(await pideDB("igLeer", {})) });
    if (r === "/ig/conectar" && metodo === "GET") {
      if (!env.META_APP_ID || !env.META_APP_SECRET) return ir(admin ? "/crm?ig=sin-app#instagram" : "/c/" + cli + "/?ig=sin-app#inicio");
      const exp = Date.now() + 20 * 60e3, state = cli + "." + exp + "." + (await firma(env.CLAVE, "ig:" + cli + ":" + exp));
      return ir((env.FB_DIALOG || "https://www.facebook.com") + "/" + GV + "/dialog/oauth?" + new URLSearchParams({ client_id: env.META_APP_ID, redirect_uri: DOMINIO + "/api/ig/vuelta", state, scope: IG_SCOPE, response_type: "code" }));
    }
    if (r === "/ig/desconectar" && metodo === "POST") return json(await pideDB("igQuita", {}));
    // JPG preparado por el navegador del cliente (Instagram solo acepta JPG y proporciones de 4:5 a 1,91:1).
    if (r === "/ig/imagen" && metodo === "POST") {
      if ((req.headers.get("content-type") || "") !== "image/jpeg") return json({ error: "Solo JPG" }, 400);
      const datos = await req.arrayBuffer();
      if (!datos.byteLength || datos.byteLength > 8e6) return json({ error: "Imagen no válida" }, 400);
      const id = "ig" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      await env.MEDIA.put("m:" + id, datos, { metadata: { tipo: "image/jpeg", tam: datos.byteLength } });
      return json({ id });
    }
    if (r === "/ig/publicar" && metodo === "POST") {
      if (admin) return json({ error: "La decisión de publicar es del cliente: se hace desde su web" }, 403);
      const b = await req.json().catch(() => ({}));
      const ig = await pideDB("igLeer", {});
      if (!ig.conectado) return json({ error: "Primero conectad vuestra cuenta de Instagram" }, 400);
      const m = ((await pideDB("leer", {})).media || []).find((x) => x.id === String(b.mediaId || ""));
      if (!m || m.uso === "animacion") return json({ error: "Esa pieza ya no existe" }, 404);
      const caption = String(b.caption || "").trim();
      if (caption.length > 2200) return json({ error: "El texto pasa de 2.200 caracteres, el límite de Instagram" }, 400);
      if ((caption.match(/#[^\s#]+/g) || []).length > 30) return json({ error: "Instagram admite como mucho 30 hashtags" }, 400);
      const ahora = Date.now(), cuando = Math.max(ahora, Number(b.cuando) || ahora);
      if (cuando > ahora + 75 * 864e5) return json({ error: "Se puede programar como mucho con 75 días" }, 400);
      const jpg = b.jpg && typeof b.jpg === "object" ? b.jpg : {};
      const lista = m.kind === "carrusel" ? (m.assets?.length ? m.assets : [{ assetId: m.assetId }]).slice(0, 10) : [{ assetId: m.assetId }];
      const piezas = [], faltan = [];
      for (const a of lista) {
        const video = (await tipoDe(env, a.assetId)).startsWith("video/");
        const j = String(jpg[a.assetId] || "");
        if (!video && !/^ig[0-9a-f]{16}$/.test(j)) faltan.push(a.assetId);
        piezas.push({ assetId: a.assetId, video, ...(video ? {} : { jpg: j }) });
      }
      if (faltan.length) return json({ necesitaJpg: [...new Set(faltan)] });
      const it = { id: crypto.randomUUID().slice(0, 12), mediaId: m.id, kind: m.kind, titulo: String(m.title || "").slice(0, 120), caption, piezas, cuando, estado: "programada", creado: ahora, por: s.nombre };
      const res = await pideDB("igCola", { it, cli });
      if (res.error) return json(res, 400);
      const ya = cuando - ahora < 120e3;
      ctx.waitUntil(avisa(env, "_studio", { titulo: "📲 " + CLIENTES[cli].corto + (ya ? " publica en Instagram" : " programa en Instagram"), cuerpo: "«" + corta(it.titulo || "Una pieza", 60) + "»" + (ya ? "" : " · " + fechaHora(cuando)), url: "/crm#instagram", tag: "igc-" + it.id }));
      return json(res);
    }
    if (r.startsWith("/ig/cola/") && (metodo === "DELETE" || metodo === "POST")) return json(await pideDB(metodo === "DELETE" ? "igCancela" : "igReintenta", { id: decodeURIComponent(r.split("/").pop()) }));
    if (r === "/ig/metricas" && metodo === "GET") {
      if (!admin) return soloGestor();
      const x = await pideDB("igLeer", { conToken: true });
      if (!x.conectado) return json({ conectado: false });
      let cuenta = {};
      try { cuenta = await gpide(env, "/" + x.id, { fields: "username,followers_count,media_count", access_token: x.token }); } catch (e) { cuenta = { error: e.message }; }
      const pubs = x.cola.filter((i) => i.estado === "publicada" && i.igId).slice(0, 30);
      const metricas = await Promise.all(pubs.map(async (i) => {
        const lee = async (mt) => Object.fromEntries(((await gpide(env, "/" + i.igId + "/insights", { metric: mt, access_token: x.token })).data || []).map((d) => [d.name, d.values?.[0]?.value ?? d.total_value?.value ?? 0]));
        try { return { id: i.id, ...(await lee("views,reach,likes,comments,saved,shares,total_interactions")) }; }
        catch { try { return { id: i.id, ...(await lee("reach,likes,comments,saved,shares")) }; } catch (e) { return { id: i.id, error: e.message }; } }
      }));
      return json({ conectado: true, cuenta, metricas });
    }
    if (r === "/site" && metodo === "PUT") {
      if (!admin) return soloGestor();
      const actual = (await pideDB("leer", {})).site || {};
      return json(await pideDB("site", { site: { ...actual, ...(await req.json()) } }));
    }
    if (r === "/versiones" && metodo === "POST") {
      const v = await req.json();
      const doc = { mediaId: String(v.mediaId || ""), text: String(v.text || "").slice(0, 5000), hashtags: String(v.hashtags || "").slice(0, 1000), platform: String(v.platform || "").slice(0, 30), author: s.nombre, createdAt: Date.now() };
      if (!doc.mediaId || !doc.text) return json({ error: "Falta el texto" }, 400);
      return json(await pideDB("addVer", { doc }));
    }
    if (r.startsWith("/versiones/") && metodo === "DELETE") return json(await pideDB("delVer", { id: decodeURIComponent(r.split("/").pop()), quien: s.nombre, admin }));

    // IA: conversación con la marca del cliente y lo que el gestor le ha enseñado.
    // Liam mira la foto y dice solo qué es («Tosta de salmón»): sin descripción. Se guarda para no repetirlo.
    if (r === "/nombre" && metodo === "POST") {
      const { mediaId = "", imagen = "" } = await req.json().catch(() => ({}));
      const m = ((await pideDB("leer", {})).media || []).find((x) => x.id === String(mediaId));
      if (!m) return json({ error: "No existe" }, 404);
      if (m.nombre) return json({ nombre: m.nombre });
      if (!imagen || imagen.length > 1_500_000) return json({ nombre: "" });
      try {
        const t = await ia(env, { system: CLIENTES[cli].marca, imagen, messages: [{ role: "user", content: "Mira la imagen. ¿Qué producto, plato o servicio del negocio se ve? Responde SOLO con su nombre en español, de 1 a 4 palabras, como lo diría el propio negocio (ejemplos: «Tosta de salmón», «Tarta de queso», «Manicura semipermanente»). Sin descripción, sin comillas, sin punto final." }] });
        let n = String(t || "").split("\n").map((x) => x.trim()).find(Boolean) || "";
        n = n.replace(/^[«"'“*\s-]+|[»"'”*.\s]+$/g, "").replace(/^(es|son|se ve|veo)\s+(una?|el|la|los|las)?\s*/i, "").slice(0, 40).trim();
        if (n && n.split(/\s+/).length <= 6) { n = n[0].toUpperCase() + n.slice(1); await pideDB("editMedia", { id: m.id, cambios: { nombre: n } }); return json({ nombre: n }); }
      } catch {}
      return json({ nombre: "" });
    }
    // Lo que se dice en un reel: se transcribe una sola vez y se guarda con la pieza.
    const mhab = r.match(/^\/media\/([\w-]{4,40})\/habla$/);
    if (mhab && metodo === "POST") {
      const e = await pideDB("leer", {}), m = (e.media || []).find((x) => x.id === mhab[1]);
      if (!m || m.kind !== "video") return json({ error: "No existe" }, 404);
      if (typeof m.habla === "string") return json({ habla: m.habla });
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.length < 1000 || bytes.length > 9e6) return json({ error: "Audio vacío o demasiado largo" }, 400);
      const t = await oyeReel(env, bytes);
      if (t == null) return json({ error: "No pude escucharlo ahora" }, 502);
      await pideDB("habla", { id: m.id, texto: t.slice(0, 6000) });
      return json({ habla: t.slice(0, 6000) });
    }
    if (r === "/ia" && metodo === "POST") {
      const { prompt = "", messages = null, imagen = "", sistema = "", mediaId = "" } = await req.json().catch(() => ({}));
      const msgs = Array.isArray(messages) && messages.length ? messages.slice(-24).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 6000) })) : [{ role: "user", content: String(prompt) }];
      if (!msgs[0].content || JSON.stringify(msgs).length > 40000) return json({ error: "Pregunta vacía o demasiado larga" }, 400);
      while (msgs.length && msgs[0].role !== "user") msgs.shift();
      const site = (await pideDB("leer", {})).site || {};
      // Lo que se dice en el reel (transcrito una vez y guardado con la pieza): la IA lo usa para entender de qué habla.
      let oido = "";
      if (mediaId) { const m = ((await pideDB("leer", {})).media || []).find((x) => x.id === String(mediaId)); if (m?.habla) oido = "LO QUE SE DICE EN EL VÍDEO (transcripción del audio; úsala para entender de qué habla y que la descripción cuente eso, con sus datos y su historia; no la copies entera, como mucho una cita breve si es potente; corrige errores evidentes de la transcripción):\n«" + String(m.habla).slice(0, 3500) + "»"; }
      const system = [CLIENTES[cli].marca, reglaHashtags(CLIENTES[cli]), site.conocimiento ? "Lo que debes saber de este negocio (datos fiables: respétalos siempre; el enfoque del texto lo marca la idea que te den los propietarios):\n" + site.conocimiento : "", oido, String(sistema).slice(0, admin ? 24000 : 4000)].filter(Boolean).join("\n\n");
      // A veces el modelo rápido cuela letras de otro alfabeto («Cu నాలుగు…»): si pasa, se vuelve a escribir.
      const raro = (t) => /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(String(t));
      try { let t = await ia(env, { system, messages: msgs, imagen: imagen || null, max: 900 }); for (let i = 0; i < 2 && raro(t); i++) t = await ia(env, { system, messages: msgs, imagen: imagen || null, max: 900 });
        return json({ text: t }); }
      catch (e) { return json({ error: "La IA no respondió: " + String(e.message || e).slice(0, 200) }, 502); }
    }
    return json({ error: "No existe" }, 404);
  },
};

// ── Durable Object: la biblioteca ──
export class Almacen {
  constructor(state, env) { this.st = state.storage; this.env = env; }
  // Avisos a los teléfonos de este almacén (cliente o estudio).
  async pushLocal(datos) {
    const st = this.st, subs = (await st.get("subs")) || [], vivos = [];
    for (const sb of subs) { try { const s2 = await enviaPush(this.env, sb, datos); if (s2 !== 404 && s2 !== 410) vivos.push(sb); } catch { vivos.push(sb); } }
    if (vivos.length !== subs.length) await st.put("subs", vivos);
  }
  // Un solo despertador para todo: avisos de contenido nuevo y publicaciones de Instagram.
  async agenda() {
    const st = this.st, n = await st.get("novedades"), cola = (await st.get("igcola")) || [], ts = [];
    if (n?.piezas?.length) ts.push(n.hasta || Date.now());
    for (const x of cola) { if (x.estado === "programada") ts.push(x.cuando); if (x.estado === "procesando") ts.push(x.siguiente || Date.now()); }
    if (!ts.length) return;
    const t = Math.max(Date.now() + 1000, Math.min(...ts)), ya = await st.getAlarm();
    if (!ya || ya > t || ya < Date.now()) await st.setAlarm(t);
  }
  async alarm() {
    const st = this.st, n = await st.get("novedades");
    // Avisa al cliente del contenido nuevo, agrupando lo que llega en el mismo par de minutos.
    if (n && (!n.hasta || n.hasta <= Date.now() + 1000)) {
      await st.delete("novedades");
      if (n.piezas?.length && n.cli) {
        const nombres = { video: "reel", foto: "foto", carrusel: "carrusel" };
        const uno = n.piezas.length === 1, x = n.piezas[0];
        const datos = uno ? { titulo: "Nuevo " + (nombres[x.kind] || "contenido") + " listo ✨", cuerpo: (x.titulo ? "«" + x.titulo + "»: " : "") + "ya podéis descargarlo y publicarlo." }
          : { titulo: n.piezas.length + " piezas nuevas listas ✨", cuerpo: "Tenéis contenido nuevo para publicar: " + [...new Set(n.piezas.map((p) => (nombres[p.kind] || "pieza") + "s"))].join(", ") + "." };
        await this.pushLocal({ ...datos, url: "/c/" + n.cli + "/", tag: "nuevo" });
      }
    }
    await this.igTrabaja();
    await this.agenda();
  }
  // Publica en Instagram lo que toca. Guarda cada pieza por separado para no pisar cambios hechos mientras tanto.
  async igTrabaja() {
    const st = this.st, ig = await st.get("ig"), ahora = Date.now();
    const toca = ((await st.get("igcola")) || []).filter((x) => (x.estado === "programada" && x.cuando <= ahora + 5000) || (x.estado === "procesando" && (x.siguiente || 0) <= ahora + 5000));
    for (const it of toca) {
      const fresco = ((await st.get("igcola")) || []).find((x) => x.id === it.id);
      if (!fresco || fresco.estado === "cancelada") continue;
      const cli = ig?.cli || (await st.get("igcli")) || "", tit = "«" + corta(it.titulo || "Una pieza", 60) + "»";
      let aviso = null;
      try {
        if (!ig) throw new Error("La cuenta de Instagram no está conectada");
        it.estado = "procesando";
        if ((await igPaso(this.env, ig, it)) === "hecho") { it.estado = "publicada"; it.publicada = Date.now(); const media = (await st.get("media")) || [], mm = media.find((x) => x.id === it.mediaId); if (mm) { mm.publicadaEn = it.publicada; await st.put("media", media); } aviso = { titulo: "✅ Publicado en Instagram", cuerpo: tit }; }
        else { it.intentos = (it.intentos || 0) + 1; if (it.intentos > 80) throw new Error("Instagram está tardando demasiado en procesar el vídeo"); it.siguiente = Date.now() + 30e3; }
      } catch (e) { it.estado = "error"; it.error = String(e.message || e).slice(0, 300); aviso = { titulo: "⚠️ No se pudo publicar en Instagram", cuerpo: tit + ": " + it.error }; }
      const cola = (await st.get("igcola")) || [], i = cola.findIndex((x) => x.id === it.id);
      if (i >= 0) { if (cola[i].estado === "cancelada") continue; cola[i] = it; await st.put("igcola", cola); }
      if (aviso) {
        try { await this.pushLocal({ ...aviso, url: "/c/" + cli + "/", tag: "ig-" + it.id }); } catch {}
        try { await avisa(this.env, "_studio", { ...aviso, titulo: aviso.titulo + (CLIENTES[cli] ? " · " + CLIENTES[cli].corto : ""), url: "/crm#instagram", tag: "ig-" + it.id }); } catch {}
      }
    }
  }
  async fetch(req) {
    const d = await req.json(), st = this.st;
    const lee = async () => ({ media: (await st.get("media")) || [], versiones: (await st.get("versiones")) || [], site: (await st.get("site")) || {},
      carpetas: (await st.get("carpetas")) || [], ver: (await st.get("ver")) || 0, sync: (await st.get("sync")) || {},
      descargas: (await st.get("descargas")) || {} });   // qué piezas ha descargado ya el cliente (✓✓ en su web)
    const r = (x) => new Response(JSON.stringify(x));
    const escribe = ["addMedia", "editMedia", "delMedia", "site", "addVer", "delVer", "carpeta", "ordena"].includes(d.op);
    if (escribe) await st.put("ver", ((await st.get("ver")) || 0) + 1);
    if (["agenda", "sug"].includes(d.op)) await st.put("ag", ((await st.get("ag")) || 0) + 1);   // la agenda tiene su propio número   // el Mac mira este número para saber si hay cambios
    // Apunta en el historial de actividad (lo que ve el gestor en «Avisos»).
    const apunta = async (e) => { const a = (await st.get("act")) || { dias: {}, eventos: [] }; a.eventos.unshift({ t: Date.now(), ...e }); a.eventos = a.eventos.slice(0, 300); await st.put("act", a); };
    const limpia = (x) => String(x || "").split("/").map((t) => t.replace(/[\\:*?"<>|]/g, "").replace(/^\.+/, "").trim().slice(0, 60)).filter(Boolean).join("/");
    switch (d.op) {
      case "carpeta": {
        // { accion: crear|renombrar|borrar, kind: foto|video, ruta, nueva }
        const kind = ["video", "carrusel"].includes(d.kind) ? d.kind : "foto";
        let car = (await st.get("carpetas")) || [];
        const media = (await st.get("media")) || [];
        const ruta = limpia(d.ruta);
        const deKind = (c) => c.kind === kind;
        const dentro = (x, base) => x === base || x.startsWith(base + "/");
        if (d.accion === "crear") {
          if (!ruta) return r({ error: "Pon un nombre" });
          const partes = ruta.split("/");
          for (let i = 1; i <= partes.length; i++) { const sub = partes.slice(0, i).join("/"); if (!car.some((c) => deKind(c) && c.ruta === sub)) car.push({ kind, ruta: sub, creada: Date.now() }); }
        } else if (d.accion === "renombrar") {
          const nueva = limpia(d.nueva);
          if (!ruta || !nueva) return r({ error: "Falta el nombre" });
          if (car.some((c) => deKind(c) && c.ruta === nueva)) return r({ error: "Ya existe una carpeta con ese nombre" });
          car = car.map((c) => deKind(c) && dentro(c.ruta, ruta) ? { ...c, ruta: nueva + c.ruta.slice(ruta.length) } : c);
          for (const m of media) if (m.kind === kind && m.uso !== "animacion" && dentro(m.carpeta || "", ruta)) m.carpeta = nueva + m.carpeta.slice(ruta.length);
          await st.put("media", media);
        } else if (d.accion === "borrar") {
          // Lo que había dentro pasa a la carpeta de arriba: no se borra ninguna foto ni vídeo.
          const padre = ruta.includes("/") ? ruta.slice(0, ruta.lastIndexOf("/")) : "";
          car = car.filter((c) => !(deKind(c) && dentro(c.ruta, ruta)));
          for (const m of media) if (m.kind === kind && m.uso !== "animacion" && dentro(m.carpeta || "", ruta)) m.carpeta = padre;
          await st.put("media", media);
        }
        car.sort((a, b) => a.ruta.localeCompare(b.ruta, "es"));
        await st.put("carpetas", car);
        return r({ ok: true });
      }
      case "syncLeer": { const s = (await st.get("sync")) || {}; if (d.latido) { s.visto = Date.now(); await st.put("sync", s); } return r({ ...s, ver: (await st.get("ver")) || 0 }); }
      case "syncPedir": { const s = (await st.get("sync")) || {}; s.pedido = Date.now(); await st.put("sync", s); return r(s); }
      case "syncInforme": { const s = (await st.get("sync")) || {}; s.informe = { ...d.informe, at: Date.now() }; s.visto = Date.now(); await st.put("sync", s); return r(s); }
      case "planLeer": return r({ plan: (await st.get("plan")) || null });
      case "planGen": { const g = (await st.get("planGen")) || 0; if (!d.forzar && Date.now() - g < 120e3) return r({ ok: false }); await st.put("planGen", Date.now()); return r({ ok: true }); }
      case "planPon": await st.put("plan", d.plan); await st.delete("planGen"); return r({ ok: true });
      case "planFallo": await st.delete("planGen"); await st.put("planError", { t: Date.now(), error: d.error }); return r({ ok: true });
      case "planHecho": {
        const plan = await st.get("plan"), h = plan?.dias?.flatMap((x) => x.huecos).find((x) => x.id === d.id);
        if (!h) return r({ error: "Ese hueco ya no está en el calendario" });
        h.hecho = d.hecho ? Date.now() : 0; await st.put("plan", plan);
        // Lo publicado en el feed ya no se vuelve a recomendar (sí en historias, para darle una segunda vida).
        if (h.tipo !== "historia" && h.mediaId) { const media = (await st.get("media")) || [], m = media.find((x) => x.id === h.mediaId); if (m) { if (d.hecho) m.publicadaEn = Date.now(); else delete m.publicadaEn; await st.put("media", media); await st.put("ver", ((await st.get("ver")) || 0) + 1); } }
        return r({ ok: true, hueco: h });
      }
      case "igPon": await st.put("ig", d.ig); await st.put("igcli", d.ig.cli); return r({ ok: true });
      case "igQuita": await st.delete("ig"); return r({ ok: true });
      case "igLeer": {
        const ig = (await st.get("ig")) || null, o = { conectado: !!ig, username: ig?.username || "", pagina: ig?.pagina || "", desde: ig?.conectado || 0, cola: ((await st.get("igcola")) || []).filter((x) => x.estado !== "cancelada") };
        if (d.conToken && ig) { o.token = ig.token; o.id = ig.id; }
        return r(o);
      }
      case "igCola": {
        const cola = (await st.get("igcola")) || [];
        if (cola.some((x) => x.mediaId === d.it.mediaId && ["programada", "procesando"].includes(x.estado))) return r({ error: "Esta pieza ya está programada" });
        cola.unshift(d.it); await st.put("igcola", cola.slice(0, 300)); await st.put("igcli", d.cli);
        await this.agenda(); return r({ ok: true, it: d.it });
      }
      case "igCancela": case "igReintenta": {
        const cola = (await st.get("igcola")) || [], it = cola.find((x) => x.id === d.id);
        if (d.op === "igCancela") { if (!it || it.estado !== "programada") return r({ error: "Ya no se puede cancelar" }); it.estado = "cancelada"; }
        else { if (!it || it.estado !== "error") return r({ error: "No hay nada que reintentar" }); Object.assign(it, { estado: "programada", cuando: Date.now() }); for (const k of ["contenedor", "hijos", "error", "intentos", "siguiente"]) delete it[k]; }
        await st.put("igcola", cola); await this.agenda(); return r({ ok: true });
      }
      case "subs": return r({ subs: (await st.get("subs")) || [] });
      case "subAdd": {
        const l = ((await st.get("subs")) || []).filter((x) => x.endpoint !== d.sub.endpoint);
        l.push({ ...d.sub, disp: d.disp || "", alta: Date.now() });
        await st.put("subs", l.slice(-20)); return r({ ok: true, total: Math.min(l.length, 20) });
      }
      case "subDel": { const l = ((await st.get("subs")) || []).filter((x) => x.endpoint !== d.endpoint); await st.put("subs", l); return r({ ok: true }); }
      case "novedad": {
        const n = (await st.get("novedades")) || { cli: d.cli, piezas: [] };
        n.cli = d.cli; n.hasta = n.hasta || Date.now() + 120e3; n.piezas.push({ titulo: d.titulo, kind: d.kind }); await st.put("novedades", n);
        await this.agenda();
        return r({ ok: true });
      }
      case "evento": {
        const a = (await st.get("act")) || { dias: {}, eventos: [] }, ahora = Date.now(), hoy = diaDe(ahora);
        const dia = (a.dias[hoy] ||= { visitas: 0, descargas: 0, minutos: 0 });
        let avisar = false;
        if (d.tipo === "latido" || d.tipo === "entrada") {
          if (a.ultimoLatido && ahora - a.ultimoLatido < 90e3) dia.minutos = Math.round((dia.minutos + (ahora - a.ultimoLatido) / 60e3) * 10) / 10;
          a.ultimoLatido = ahora; a.disp = d.disp;
        }
        if (d.tipo === "entrada") {
          dia.visitas++; a.ultimaEntrada = ahora;
          avisar = ahora - (a.avisoEntrada || 0) > 10 * 60e3; if (avisar) a.avisoEntrada = ahora;
          a.eventos.unshift({ t: ahora, tipo: "entrada", disp: d.disp });
        }
        if (d.tipo === "salida") { if (a.ultimoLatido && ahora - a.ultimoLatido < 90e3) dia.minutos = Math.round((dia.minutos + (ahora - a.ultimoLatido) / 60e3) * 10) / 10; a.ultimoLatido = 0; a.ultimaSalida = ahora; }
        if (d.tipo === "descarga") {
          dia.descargas++; a.ultimoLatido = ahora;
          const prev = a.eventos.find((e) => e.tipo === "descarga" && e.id === d.id);
          avisar = !prev || ahora - prev.t > 60e3;
          a.eventos.unshift({ t: ahora, tipo: "descarga", id: d.id, titulo: d.titulo, kind: d.kind, disp: d.disp });
          // ✓✓ por pieza: cuántas veces y cuándo. Se olvidan las piezas que ya no están en la biblioteca.
          if (d.id) {
            const ds = (await st.get("descargas")) || {}, x = ds[d.id] || { n: 0, primera: ahora };
            ds[d.id] = { n: x.n + 1, primera: x.primera, ultima: ahora, disp: d.disp };
            const hay = new Set(((await st.get("media")) || []).map((m) => m.id));
            for (const k of Object.keys(ds)) if (!hay.has(k)) delete ds[k];
            await st.put("descargas", ds);
          }
        }
        a.eventos = a.eventos.slice(0, 300);
        for (const k of Object.keys(a.dias)) if (ahora - new Date(k).getTime() > 90 * 864e5) delete a.dias[k];
        await st.put("act", a); return r({ avisar });
      }
      case "actLeer": {
        const a = (await st.get("act")) || { dias: {}, eventos: [] }, ahora = Date.now();
        const suma = (n) => { const o = { visitas: 0, descargas: 0, minutos: 0 }; for (let i = 0; i < n; i++) { const x = a.dias[diaDe(ahora - i * 864e5)]; if (x) { o.visitas += x.visitas; o.descargas += x.descargas; o.minutos += x.minutos; } } o.minutos = Math.round(o.minutos); return o; };
        const total = Object.values(a.dias).reduce((o, x) => ({ visitas: o.visitas + x.visitas, descargas: o.descargas + x.descargas, minutos: o.minutos + x.minutos }), { visitas: 0, descargas: 0, minutos: 0 });
        total.minutos = Math.round(total.minutos);
        return r({ enLinea: !!a.ultimoLatido && ahora - a.ultimoLatido < 75e3, ultimoLatido: a.ultimoLatido || 0, ultimaEntrada: a.ultimaEntrada || 0, ultimaSalida: a.ultimaSalida || 0, disp: a.disp || "",
          hoy: suma(1), semana: suma(7), mes: suma(30), total, eventos: a.eventos.slice(0, Math.min(Number(d.n) || 25, 120)), avisos: ((await st.get("subs")) || []).length });
      }
      case "leer": return r(await lee());
      case "verLeer": return r({ ver: (await st.get("ver")) || 0, ag: (await st.get("ag")) || 0 });
      case "agendaLeer": return r({ agenda: (await st.get("agenda")) || [], sugerencias: (await st.get("sugerencias")) || [] });
      case "agenda": {
        let l = (await st.get("agenda")) || [];
        const ahora = Date.now();
        let it;
        if (d.accion === "nueva") {
          if (l.filter((x) => x.estado !== "anulada" && x.fecha >= diaDe(ahora)).length >= 60) return r({ error: "Demasiadas citas pendientes" });
          it = { id: crypto.randomUUID().slice(0, 12), ...d.datos, estado: d.admin ? "confirmada" : "pendiente", creada: ahora, modificada: ahora, porQuien: d.quien, confirmada: d.admin ? ahora : 0 };
          l.push(it);
        } else {
          it = l.find((x) => x.id === d.id);
          if (!it) return r({ error: "Esa cita ya no existe" });
          if (it.estado === "anulada") return r({ error: "Esa cita está anulada" });
          if (d.accion === "cambia") Object.assign(it, d.datos, { modificada: ahora, porQuien: d.quien, estado: d.admin ? "confirmada" : "pendiente", confirmada: d.admin ? ahora : 0 });
          else if (d.accion === "confirma") Object.assign(it, { estado: "confirmada", confirmada: ahora });
          else if (d.accion === "anula") Object.assign(it, { estado: "anulada", anulada: ahora, porQuien: d.quien });
        }
        // Se guardan las próximas y las de los últimos 12 meses.
        const corte = diaDe(ahora - 365 * 864e5);
        l = l.filter((x) => x.fecha >= corte).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
        await st.put("agenda", l);
        await apunta({ tipo: "agenda", accion: d.accion, id: it.id, fecha: it.fecha, hora: it.hora, que: String(it.que).slice(0, 160), quien: d.quien, gestor: !!d.admin });
        return r({ ok: true, item: it });
      }
      case "sug": {
        let l = (await st.get("sugerencias")) || [];
        const ahora = Date.now();
        if (d.accion === "nueva") {
          const it = { id: crypto.randomUUID().slice(0, 12), texto: d.texto, creada: ahora, estado: "nueva", respuesta: "", respondida: 0, porQuien: d.quien };
          l.unshift(it); await st.put("sugerencias", l.slice(0, 200));
          await apunta({ tipo: "sugerencia", id: it.id, texto: d.texto.slice(0, 200), quien: d.quien });
          return r({ ok: true, item: it });
        }
        const it = l.find((x) => x.id === d.id);
        if (!it) return r({ error: "Esa sugerencia ya no existe" });
        if (d.accion === "borra") { await st.put("sugerencias", l.filter((x) => x.id !== d.id)); return r({ ok: true }); }
        const nuevaRespuesta = "respuesta" in d.cambios && d.cambios.respuesta && d.cambios.respuesta !== it.respuesta;
        Object.assign(it, d.cambios);
        if (nuevaRespuesta) { it.respondida = ahora; if (it.estado === "nueva") it.estado = "vista"; }
        await st.put("sugerencias", l);
        return r({ ok: true, item: it, nuevaRespuesta });
      }
      case "addMedia": {
        const media = (await st.get("media")) || [];
        const doc = { ...d.doc, id: d.doc.id || crypto.randomUUID().slice(0, 18), createdAt: d.doc.createdAt || Date.now() };
        doc.carpeta = limpia(doc.carpeta);
        if (doc.carpeta && doc.uso !== "animacion") {
          const car = (await st.get("carpetas")) || [];
          const partes = doc.carpeta.split("/");
          for (let i = 1; i <= partes.length; i++) { const sub = partes.slice(0, i).join("/"); if (!car.some((c) => c.kind === doc.kind && c.ruta === sub)) car.push({ kind: doc.kind, ruta: sub, creada: Date.now() }); }
          car.sort((a, b) => a.ruta.localeCompare(b.ruta, "es")); await st.put("carpetas", car);
        }
        // Entra en su sitio por fecha sin deshacer el orden que el gestor haya puesto a mano.
        const pos = media.findIndex((x) => x.kind === doc.kind && (x.createdAt || 0) <= doc.createdAt);
        if (pos < 0) media.push(doc); else media.splice(pos, 0, doc);
        await st.put("media", media); return r({ id: doc.id });
      }
      case "habla": {   // transcripción del reel (solo este campo; la puede guardar el cliente)
        const media = (await st.get("media")) || [], m = media.find((x) => x.id === d.id);
        if (!m) return r({ error: "no existe" });
        m.habla = String(d.texto || "").slice(0, 6000); await st.put("media", media); return r({ ok: true });
      }
      case "editMedia": {
        const media = (await st.get("media")) || [];
        const m = media.find((x) => x.id === d.id); if (!m) return r({ error: "no existe" });
        Object.assign(m, d.cambios, { id: m.id });
        if ("carpeta" in (d.cambios || {})) m.carpeta = limpia(m.carpeta);
        await st.put("media", media); return r({ ok: true });
      }
      case "ordena": {
        // Orden manual del gestor: las piezas indicadas ocupan sus mismos huecos en el orden pedido.
        const media = (await st.get("media")) || [], ids = (Array.isArray(d.ids) ? d.ids : []).map(String);
        const pos = [], piezas = [];
        media.forEach((m, i) => { if (ids.includes(m.id)) pos.push(i); });
        for (const id of ids) { const m = media.find((x) => x.id === id); if (m && !piezas.includes(m)) piezas.push(m); }
        if (pos.length !== piezas.length) return r({ error: "La lista ha cambiado; recarga" });
        pos.forEach((i, k) => { media[i] = piezas[k]; });
        await st.put("media", media); return r({ ok: true });
      }
      case "delMedia": {
        const media = ((await st.get("media")) || []).filter((x) => x.id !== d.id);
        await st.put("media", media);
        await st.put("versiones", ((await st.get("versiones")) || []).filter((v) => v.mediaId !== d.id));
        return r({ ok: true });
      }
      case "site": await st.put("site", { ...(d.site || {}), updatedAt: Date.now() }); return r({ ok: true });
      case "addVer": {
        const v = (await st.get("versiones")) || [];
        const doc = { ...d.doc, id: crypto.randomUUID().slice(0, 18) };
        v.unshift(doc); await st.put("versiones", v.slice(0, 800)); return r({ id: doc.id });
      }
      case "delVer": {
        const v = (await st.get("versiones")) || [];
        const x = v.find((y) => y.id === d.id);
        if (!x) return r({ ok: true });
        if (!d.admin && x.author !== d.quien) return r({ error: "Solo quien la escribió puede borrarla" });
        await st.put("versiones", v.filter((y) => y.id !== d.id)); return r({ ok: true });
      }
      case "freno": {
        const f = (await st.get("f:" + d.ip)) || { n: 0, t: 0 };
        return r({ bloqueado: f.n >= 8 && Date.now() - f.t < 15 * 60e3 });
      }
      case "fallo": {
        const f = (await st.get("f:" + d.ip)) || { n: 0, t: 0 };
        const n = Date.now() - f.t > 15 * 60e3 ? 1 : f.n + 1;
        await st.put("f:" + d.ip, { n, t: Date.now() }); return r({ ok: true });
      }
      case "acierto": await st.delete("f:" + d.ip); return r({ ok: true });
    }
    return r({ error: "op" });
  }
}
