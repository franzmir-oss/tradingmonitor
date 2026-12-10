// Liam como «llamada» dentro del estudio: pantalla completa o bolita arriba mientras usas el resto de la página.
(() => {
  if (window.LiamLlamada) return;
  const css = document.createElement("style");
  css.textContent = `
#liam-llamada{position:fixed;z-index:2147483000;border:0;background:#fff;transition:top .35s cubic-bezier(.2,.8,.2,1),left .35s cubic-bezier(.2,.8,.2,1),width .35s cubic-bezier(.2,.8,.2,1),height .35s cubic-bezier(.2,.8,.2,1),border-radius .35s,box-shadow .35s}
#liam-llamada.grande{top:0;left:0;width:100vw;height:100dvh;border-radius:0}
#liam-llamada.mini{top:calc(8px + env(safe-area-inset-top));left:calc(50vw - min(160px,46vw));width:min(320px,92vw);height:64px;border-radius:32px;box-shadow:0 12px 34px rgba(20,20,30,.22),0 0 0 1px rgba(20,20,30,.06)}`;
  document.head.appendChild(css);
  let fr = null, modo = "grande";
  const pon = (m) => { modo = m; if (!fr) return; fr.className = m; sessionStorage.setItem("liam-modo", m); try { fr.contentWindow.postMessage({ liamModo: m }, location.origin); } catch {} };
  function abre(m) {
    m = m || "grande";
    if (!fr) {
      fr = document.createElement("iframe"); fr.id = "liam-llamada"; fr.title = "Liam";
      fr.allow = "microphone; camera; autoplay";
      fr.src = "/liam?llamada=1" + (m === "mini" ? "&modo=mini" : "");
      fr.className = m; fr.onload = () => pon(modo);
      document.body.appendChild(fr);
      sessionStorage.setItem("liam-llamada", "1");
    }
    pon(m);
  }
  function cuelga() { fr?.remove(); fr = null; sessionStorage.removeItem("liam-llamada"); sessionStorage.removeItem("liam-modo"); sessionStorage.removeItem("liam-desde"); }
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data?.liam) return;
    const a = e.data.liam;
    if (a === "mini" || a === "grande") pon(a);
    if (a === "colgar") cuelga();
  });
  window.LiamLlamada = { abre, cuelga };
  // La llamada sigue al cambiar de página dentro del estudio (vuelve como bolita)
  if (sessionStorage.getItem("liam-llamada")) abre("mini");
})();
