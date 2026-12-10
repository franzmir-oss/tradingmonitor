// Liam como «llamada» dentro del estudio: pantalla completa o bolita arriba mientras usas el resto de la página.
(() => {
  if (window.LiamLlamada) return;
  const css = document.createElement("style");
  css.textContent = `
#liam-llamada{position:fixed;z-index:2147483000;border:0;background:#fff;transition:top .35s cubic-bezier(.2,.8,.2,1),left .35s cubic-bezier(.2,.8,.2,1),width .35s cubic-bezier(.2,.8,.2,1),height .35s cubic-bezier(.2,.8,.2,1),border-radius .35s,box-shadow .35s}
#liam-llamada.grande{top:0;left:0;width:100vw;height:100dvh;border-radius:0}
#liam-boton{position:fixed;right:16px;bottom:calc(18px + env(safe-area-inset-bottom));z-index:2147482990;width:86px;height:86px;border:0;padding:0;border-radius:50%;background:radial-gradient(circle at 50% 38%,#fff 0%,#f1f1f5 70%);box-shadow:0 14px 34px rgba(20,20,30,.22),0 0 0 1px rgba(20,20,30,.05);cursor:pointer;animation:liamflota 3.2s ease-in-out infinite;-webkit-tap-highlight-color:transparent}
#liam-boton>div{position:absolute;inset:-4px -4px 2px}
#liam-boton span{position:absolute;left:50%;bottom:-20px;transform:translateX(-50%);font:600 11px -apple-system,system-ui,sans-serif;color:#74102c;background:#fff;padding:2px 8px;border-radius:99px;box-shadow:0 2px 8px rgba(0,0,0,.1);white-space:nowrap}
#liam-boton.salta{animation:liamsalta .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes liamflota{50%{transform:translateY(-7px)}}
@keyframes liamsalta{40%{transform:translateY(-26px) scale(1.06)}}
.lv-fab{display:none!important}body.liam-activo #liam-boton{display:none!important}
#liam-llamada.mini{top:calc(8px + env(safe-area-inset-top));left:calc(50vw - min(160px,46vw));width:min(320px,92vw);height:64px;border-radius:32px;box-shadow:0 12px 34px rgba(20,20,30,.22),0 0 0 1px rgba(20,20,30,.06)}`;
  document.head.appendChild(css);
  let fr = null, modo = "grande";
  // Botón flotante: Liam en 3D, salta cuando lo tocas y entra en modo Liam
  const boton = document.createElement("button"); boton.id = "liam-boton"; boton.setAttribute("aria-label", "Hablar con Liam");
  boton.innerHTML = '<div></div><span>Liam</span>';
  let mini3d = null;
  const pide3D = () => new Promise((ok) => { if (window.Robocito3D) return ok(window.Robocito3D); const e = document.createElement("script"); e.src = "/robocito3d.js?v=5"; e.onload = () => ok(window.Robocito3D || null); e.onerror = () => ok(null); document.head.appendChild(e); });
  const ponBoton = () => { if (!document.body.contains(boton)) document.body.appendChild(boton);
    pide3D().then((R) => { if (R && !mini3d) { try { mini3d = R.crea(boton.firstChild, { fps: 30, gira: false }); mini3d.mira(0, .05, 2); } catch {} } }); };
  document.body ? ponBoton() : addEventListener("DOMContentLoaded", ponBoton);
  setInterval(() => { if (mini3d && !fr && Math.random() < .35) (Math.random() < .5 ? mini3d.saluda : mini3d.salta)?.call(mini3d); }, 7000);
  boton.onclick = () => { boton.classList.remove("salta"); void boton.offsetWidth; boton.classList.add("salta"); try { mini3d?.salta(); mini3d?.feliz?.(0, 1); } catch {} setTimeout(() => abre("grande"), 380); };
  const pon = (m) => { modo = m; document.body.classList.toggle("liam-activo", !!fr); if (!fr) return; fr.className = m; sessionStorage.setItem("liam-modo", m); try { fr.contentWindow.postMessage({ liamModo: m }, location.origin); } catch {} };
  function abre(m) {
    m = m || "grande";
    if (!fr) {
      fr = document.createElement("iframe"); fr.id = "liam-llamada"; fr.title = "Liam";
      fr.allow = "microphone; camera; autoplay; display-capture";
      fr.src = "/liam?llamada=1" + (m === "mini" ? "&modo=mini" : "");
      fr.className = m; fr.onload = () => pon(modo);
      document.body.appendChild(fr);
      sessionStorage.setItem("liam-llamada", "1");
    }
    pon(m);
  }
  function cuelga() { fr?.remove(); fr = null; document.body.classList.remove("liam-activo"); sessionStorage.removeItem("liam-llamada"); sessionStorage.removeItem("liam-modo"); sessionStorage.removeItem("liam-desde"); }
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
