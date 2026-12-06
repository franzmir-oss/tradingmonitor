// Franz Mir Studio · portal de contenidos para clientes en Cloudflare (Worker + Durable Objects + KV + IA).
// - Entrada con usuario y contraseña. Cada cliente ve solo su portal (mismo sistema, su propio estilo).
// - Franz (gestor) entra con su usuario y su PIN y ve todos los clientes; el Modo estudio es solo suyo.
// - Archivos en Workers KV (trozos de 24 MB para los grandes); biblioteca de cada cliente en su Durable Object.
// - Claves fuera del código: PIN_ADMIN, CLAVE (firma de sesiones), CLAVES_CLIENTES y ANTHROPIC_API_KEY son secretos.
import PORTAL from "./portal.html";
import ENTRADA from "./entrada.html";
import SW from "./sw.js.txt";
import MANIFEST from "./manifest.webmanifest";
import I180 from "./icono-180.png";
import I192 from "./icono-192.png";
import I512 from "./icono-512.png";
import IMASK from "./icono-maskable-512.png";
import { CLIENTES, clientePorUsuario, normaliza } from "./clientes.js";
const DOMINIO = "https://franzmirstudio.pages.dev";

const ESTATICOS = {
  "/manifest.webmanifest": [MANIFEST, "application/manifest+json"],
  "/sw.js": [SW, "text/javascript"],
  "/icono-180.png": [I180, "image/png"],
  "/apple-touch-icon.png": [I180, "image/png"],
  "/icono-192.png": [I192, "image/png"],
  "/icono-512.png": [I512, "image/png"],
  "/icono-maskable-512.png": [IMASK, "image/png"],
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
    CINTA_JSON: JSON.stringify(c.cinta), MARCA_JSON: JSON.stringify(c.marca), CLIENTE_JSON: JSON.stringify({ id, nombre: c.nombre, corto: c.corto }) };
  return PORTAL.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in v ? v[k] : m));
}
const nuevoId = () => b64u(crypto.getRandomValues(new Uint8Array(12)));

// ── IA: Claude si hay clave ANTHROPIC_API_KEY; si no, Workers AI (gratis en la cuenta) ──
async function ia(env, { system = "", messages, imagen = null }) {
  if (env.ANTHROPIC_API_KEY) {
    const msgs = messages.map((m, i) => (i === 0 && imagen && m.role === "user") ? { role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: imagen } }, { type: "text", text: m.content }] } : m);
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: env.MODELO || "claude-sonnet-5-5", max_tokens: 2000, ...(system ? { system } : {}), messages: msgs }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j.content.map((b) => b.text || "").join("");
    // Sin saldo, clave mal o servicio caído: sigue con la IA gratuita de Cloudflare.
    if (![401, 402, 403, 429].includes(r.status) && r.status < 500) throw new Error(j?.error?.message || "ia");
  }
  const sis = (system ? system + "\n\n" : "") + "Respondes siempre en español de España.";
  if (imagen && messages.length === 1) {
    try {
      const bytes = [...Uint8Array.from(atob(imagen), (c) => c.charCodeAt(0))];
      const prompt = sis + "\n\n" + messages[0].content;
      const pide = () => env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", { prompt, image: bytes, max_tokens: 900 });
      let r;
      try { r = await pide(); } catch (e) { if (!/agree/i.test(String(e))) throw e; await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", { prompt: "agree" }); r = await pide(); }
      if (r?.response) return typeof r.response === "string" ? r.response : JSON.stringify(r.response);
    } catch {}
  }
  const r = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "system", content: sis }, ...messages], max_tokens: 1500 });
  return typeof r.response === "string" ? r.response : JSON.stringify(r.response);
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

const HTML = (t) => new Response(t, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex, nofollow", "referrer-policy": "same-origin" } });
const ir = (a) => new Response(null, { status: 302, headers: { location: a } });

export default {
  async fetch(req, env) {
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
      return HTML(ENTRADA.replace("{{SESION_JSON}}", JSON.stringify(admin ? { rol: "admin", nombre: s.nombre, clientes: Object.entries(CLIENTES).map(([id, c]) => ({ id, nombre: c.nombre })) } : null)));
    }
    if (p === "/api/login" && metodo === "POST") {
      const ip = req.headers.get("cf-connecting-ip") || "?";
      if ((await pideEn(env, "_studio", "freno", { ip })).bloqueado) return json({ error: "Demasiados intentos. Espera 15 minutos." }, 429);
      const { usuario = "", clave = "" } = await req.json().catch(() => ({}));
      const u = normaliza(usuario);
      let ses = null;
      if (["franz", "franzmir", "franzmirstudio", "fran", "franmira", "franmirastudio"].includes(u) && igual(String(clave), String(env.PIN_ADMIN))) ses = { rol: "admin", nombre: "Franz" };
      else { const id = clientePorUsuario(usuario); if (id && claves[id] && igual(String(clave), String(claves[id]))) ses = { rol: "cliente", cliente: id, nombre: CLIENTES[id].corto }; }
      if (!ses) { await pideEn(env, "_studio", "fallo", { ip }); return json({ error: "Usuario o contraseña incorrectos" }, 401); }
      await pideEn(env, "_studio", "acierto", { ip });
      ses.exp = Date.now() + DIAS * 864e5;
      return json({ rol: ses.rol, destino: ses.rol === "cliente" ? "/c/" + ses.cliente + "/" : "/" }, 200, { "set-cookie": await cookie(env, ses) });
    }
    if (p === "/api/salir") return json({ ok: true }, 200, { "set-cookie": "lz=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" });

    // ── Portal de cada cliente ──
    const mc = p.match(/^\/c\/([a-z0-9-]+)\/?$/);
    if (mc) {
      if (!CLIENTES[mc[1]]) return ir("/");
      if (!s || (!admin && s.cliente !== mc[1])) return ir("/");
      if (!p.endsWith("/")) return ir(p + "/");
      return HTML(portalDe(mc[1]));
    }
    if (p.startsWith("/m/")) { if (!s) return new Response("Sin acceso", { status: 401 }); return sirveArchivo(req, env, p.slice(3)); }
    if (!p.startsWith("/api/")) return ir("/");
    if (!s) return json({ error: "Entra con tu usuario" }, 401);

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
    // Studio PIN dentro de un portal: convierte la sesión en la del gestor.
    if (p === "/api/entrar" && metodo === "POST") {
      const ip = req.headers.get("cf-connecting-ip") || "?";
      if ((await pideEn(env, "_studio", "freno", { ip })).bloqueado) return json({ error: "Demasiados intentos. Espera 15 minutos." }, 429);
      const { pin = "" } = await req.json().catch(() => ({}));
      if (!igual(String(pin), String(env.PIN_ADMIN))) { await pideEn(env, "_studio", "fallo", { ip }); return json({ error: "PIN incorrecto" }, 401); }
      await pideEn(env, "_studio", "acierto", { ip });
      return json({ rol: "admin", nombre: "Franz" }, 200, { "set-cookie": await cookie(env, { rol: "admin", nombre: "Franz", exp: Date.now() + DIAS * 864e5 }) });
    }
    if (p === "/api/clientes" && metodo === "GET") { if (!admin) return json({ error: "Solo el gestor" }, 403); return json(Object.entries(CLIENTES).map(([id, c]) => ({ id, nombre: c.nombre, corto: c.corto, marca: c.marca }))); }

    // ── API de cada cliente: /api/c/<cliente>/… ──
    const ma = p.match(/^\/api\/c\/([a-z0-9-]+)(\/.*)$/);
    if (!ma || !CLIENTES[ma[1]]) return json({ error: "No existe" }, 404);
    const cli = ma[1], r = ma[2];
    if (!admin && s.cliente !== cli) return json({ error: "Sin acceso" }, 403);
    const pideDB = (op, datos) => pideEn(env, cli, op, datos);
    const yo = { rol: admin ? "admin" : "ver", nombre: s.nombre };
    const soloGestor = () => json({ error: "Solo el gestor" }, 403);

    if (r === "/estado" && metodo === "GET") { const e = await pideDB("leer", {}); if (!admin) delete e.sync; return json({ ...e, yo, cliente: { id: cli, nombre: CLIENTES[cli].nombre } }); }
    if (r === "/info" && metodo === "GET") { const e = await pideDB("leer", {}); return json({ id: cli, nombre: CLIENTES[cli].nombre, marca: CLIENTES[cli].marca, conocimiento: e.site?.conocimiento || "" }); }
    if (r === "/carpetas" && metodo === "POST") { if (!admin) return soloGestor(); return json(await pideDB("carpeta", await req.json())); }
    if (r === "/sync" && metodo === "GET") { if (!admin) return soloGestor(); return json(await pideDB("syncLeer", { latido: url.searchParams.has("latido") })); }
    if (r === "/sync/pedir" && metodo === "POST") { if (!admin) return soloGestor(); return json(await pideDB("syncPedir", {})); }
    if (r === "/sync/informe" && metodo === "POST") { if (!admin) return soloGestor(); return json(await pideDB("syncInforme", { informe: await req.json() })); }
    if (r === "/media" && metodo === "POST") { if (!admin) return soloGestor(); return json(await pideDB("addMedia", { doc: await req.json() })); }
    if (r.startsWith("/media/") && (metodo === "DELETE" || metodo === "PATCH")) {
      if (!admin) return soloGestor();
      return json(await pideDB(metodo === "DELETE" ? "delMedia" : "editMedia", { id: decodeURIComponent(r.split("/").pop()), cambios: metodo === "PATCH" ? await req.json() : null }));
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
    if (r === "/ia" && metodo === "POST") {
      const { prompt = "", messages = null, imagen = "", sistema = "" } = await req.json().catch(() => ({}));
      const msgs = Array.isArray(messages) && messages.length ? messages.slice(-24).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 6000) })) : [{ role: "user", content: String(prompt) }];
      if (!msgs[0].content || JSON.stringify(msgs).length > 40000) return json({ error: "Pregunta vacía o demasiado larga" }, 400);
      while (msgs.length && msgs[0].role !== "user") msgs.shift();
      const site = (await pideDB("leer", {})).site || {};
      const system = [CLIENTES[cli].marca, site.conocimiento ? "Lo que debes saber de este negocio (datos fiables: respétalos siempre; el enfoque del texto lo marca la idea que te den los propietarios):\n" + site.conocimiento : "", String(sistema).slice(0, 4000)].filter(Boolean).join("\n\n");
      try { return json({ text: await ia(env, { system, messages: msgs, imagen: imagen || null }) }); }
      catch (e) { return json({ error: "La IA no respondió: " + String(e.message || e).slice(0, 200) }, 502); }
    }
    return json({ error: "No existe" }, 404);
  },
};

// ── Durable Object: la biblioteca ──
export class Almacen {
  constructor(state) { this.st = state.storage; }
  async fetch(req) {
    const d = await req.json(), st = this.st;
    const lee = async () => ({ media: (await st.get("media")) || [], versiones: (await st.get("versiones")) || [], site: (await st.get("site")) || {},
      carpetas: (await st.get("carpetas")) || [], ver: (await st.get("ver")) || 0, sync: (await st.get("sync")) || {} });
    const r = (x) => new Response(JSON.stringify(x));
    const escribe = ["addMedia", "editMedia", "delMedia", "site", "addVer", "delVer", "carpeta"].includes(d.op);
    if (escribe) await st.put("ver", ((await st.get("ver")) || 0) + 1);   // el Mac mira este número para saber si hay cambios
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
      case "leer": return r(await lee());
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
        media.unshift(doc); media.sort((a, b) => b.createdAt - a.createdAt);
        await st.put("media", media); return r({ id: doc.id });
      }
      case "editMedia": {
        const media = (await st.get("media")) || [];
        const m = media.find((x) => x.id === d.id); if (!m) return r({ error: "no existe" });
        Object.assign(m, d.cambios, { id: m.id });
        if ("carpeta" in (d.cambios || {})) m.carpeta = limpia(m.carpeta);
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
