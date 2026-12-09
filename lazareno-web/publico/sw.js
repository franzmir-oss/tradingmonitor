// Service worker mínimo: permite instalar la app y abre la web aunque la conexión vaya lenta.
// La biblioteca y los archivos siempre se piden a la red (están protegidos por usuario y contraseña).
const C = "fmstudio-v8";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(["/manifest.webmanifest", "/icono-192.png", "/mantenimiento.html"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/m/")) return;
  // Al abrir una página: si la web no responde en 10 s (p. ej. bloqueos de las operadoras los días de fútbol),
  // se enseña la nota de mantenimiento guardada en el teléfono, que vuelve sola a la web cuando responde.
  if (e.request.mode === "navigate") {
    e.respondWith(Promise.race([fetch(e.request), new Promise((_, ko) => setTimeout(() => ko(new Error("sin respuesta")), 10000))])
      .catch(() => caches.match("/mantenimiento.html").then((r) => r || Response.error())));
    return;
  }
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("/"))));
});

// Avisos: el servidor manda {titulo, cuerpo, url, tag} cifrado; aquí se enseña la notificación.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { cuerpo: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "Franz Mir Studio", { body: d.cuerpo || "", icon: "/icono-192.png?v=4", badge: "/icono-192.png?v=4", tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => {
    for (const c of l) if (c.url.startsWith(location.origin) && "focus" in c) { if ("navigate" in c) c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
