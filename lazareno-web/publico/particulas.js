/* particulas.js · Franz Mir Studio
   Puntos burdeos que forman, en bucle: cerebro → cámara de fotos → iPhone → logo de Instagram.
   Cada forma se muestrea de su foto de referencia (/formas/*.png: silueta opaca sobre transparente).
   Giro 3D continuo de 360 grados con profundidad z real y proyección en perspectiva.
   JavaScript puro sobre un canvas 2D, sin librerías. */
(function () {
  "use strict";
  var CFG = {
    total: 4200,                  // número de partículas
    colorLejos: [168, 92, 116],   // burdeos aclarado (fondo)
    colorCerca: [109, 15, 43],    // burdeos #6D0F2B (frente)
    espera: 3200, transicion: 1400, // ms: mantener / morph
    vueltaSeg: 14,                // segundos por vuelta completa
    inclinaMax: 0.18,             // inclinación X (radianes)
    grosor: 0.42,                 // profundidad z del volumen
    imagenes: ["/formas/cerebro.png", "/formas/camara.png", "/formas/iphone.png", "/formas/instagram.png"]
  };

  /* Muestreo: dibuja la foto en un canvas oculto y se queda con los píxeles opacos (la silueta real). */
  function muestrear(img, pintarRespaldo) {
    var L = 240, c = document.createElement("canvas");
    c.width = L; c.height = L;
    var g = c.getContext("2d", { willReadFrequently: true });
    if (img) {
      var s = Math.min(L / img.width, L / img.height) * 0.92;
      g.drawImage(img, (L - img.width * s) / 2, (L - img.height * s) / 2, img.width * s, img.height * s);
    } else { pintarRespaldo(g, L); }
    var d = g.getImageData(0, 0, L, L).data, pts = [], paso = 2;
    for (var y = 0; y < L; y += paso)
      for (var x = 0; x < L; x += paso)
        if (d[(y * L + x) * 4 + 3] > 128) pts.push([x / L * 2 - 1, y / L * 2 - 1]);
    return pts;
  }

  /* Normaliza la silueta a CFG.total puntos (ordenados por ángulo, para un morph limpio)
     y les da volumen z: más grosor en el centro. Nada de lámina plana. */
  function normalizar(pts) {
    if (!pts.length) pts = [[0, 0]];
    pts.sort(function (a, b) {
      var aa = Math.atan2(a[1], a[0]), ab = Math.atan2(b[1], b[0]);
      if (aa !== ab) return aa - ab;
      return (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]);
    });
    var out = [], i, p, r2, z;
    for (i = 0; i < CFG.total; i++) {
      p = pts[Math.floor(i * pts.length / CFG.total)];
      r2 = p[0] * p[0] + p[1] * p[1];
      // Dos caras (delante y detrás) y un relleno interior: de frente la silueta queda nítida
      // y al girar se ve el cuerpo. Grosor máximo en el centro, menor hacia los bordes.
      var h = CFG.grosor * Math.sqrt(Math.max(0.03, 1 - r2));
      z = i % 3 === 0 ? h : i % 3 === 1 ? -h : (Math.random() * 2 - 1) * h;
      out.push([p[0], p[1], z]);
    }
    return out;
  }

  /* Respaldo SOLO si falta una foto de referencia: silueta provisional. */
  function respaldo(i) {
    return function (g, L) {
      g.fillStyle = "#000"; g.strokeStyle = "#000";
      var u = L / 100;
      if (i === 0) {
        g.beginPath(); g.ellipse(50 * u, 52 * u, 34 * u, 27 * u, 0, 0, 7); g.fill();
        g.beginPath(); g.ellipse(36 * u, 38 * u, 16 * u, 12 * u, -.5, 0, 7); g.fill();
        g.beginPath(); g.ellipse(64 * u, 38 * u, 16 * u, 12 * u, .5, 0, 7); g.fill();
      } else if (i === 1) {
        g.fillRect(14 * u, 34 * u, 72 * u, 46 * u); g.fillRect(38 * u, 26 * u, 24 * u, 10 * u);
        g.beginPath(); g.arc(50 * u, 57 * u, 15 * u, 0, 7); g.fill();
      } else if (i === 2) {
        g.beginPath(); g.rect(32 * u, 8 * u, 36 * u, 84 * u); g.fill();
      } else {
        g.lineWidth = 9 * u; g.strokeRect(16 * u, 16 * u, 68 * u, 68 * u);
        g.lineWidth = 8 * u; g.beginPath(); g.arc(50 * u, 50 * u, 15 * u, 0, 7); g.stroke();
        g.beginPath(); g.arc(69 * u, 31 * u, 4.5 * u, 0, 7); g.fill();
      }
    };
  }

  function cargar(src) {
    return new Promise(function (ok) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { ok(null); };
      im.src = src;
    });
  }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  Promise.all(CFG.imagenes.map(cargar)).then(function (imgs) {
    iniciar(imgs.map(function (im, i) { return normalizar(muestrear(im, respaldo(i))); }));
  });

  function iniciar(formas) {
    var cv = document.getElementById("lienzo-particulas");
    if (!cv) return;
    var ctx = cv.getContext("2d");
    var W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2), CX = 0, CY = 0, escala = 1;
    var reducir = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function tamano() {
      W = innerWidth; H = innerHeight;
      cv.width = W * DPR; cv.height = H * DPR;
      cv.style.width = W + "px"; cv.style.height = H + "px";
      // La figura flota en el centro; en móvil, arriba, dejando sitio al acceso.
      var movil = W < 761 || H > W * 1.15;
      CX = W / 2;
      CY = movil ? H * 0.22 : H * 0.43;
      escala = movil ? Math.min(W * 0.36, H * 0.17) : Math.min(W * 0.3, H * 0.33);
    }
    tamano(); addEventListener("resize", tamano);
    var ratonX = 0; // parallax suave con el ratón
    addEventListener("pointermove", function (e) { ratonX = (e.clientX / W - .5) * 0.25; });

    // Colores precalculados por nivel de profundidad (menos trabajo por fotograma).
    var NIV = 24, colores = [];
    for (var k = 0; k <= NIV; k++) {
      var f = k / NIV, a = CFG.colorLejos, b = CFG.colorCerca;
      colores.push("rgb(" + Math.round(a[0] + (b[0] - a[0]) * f) + "," + Math.round(a[1] + (b[1] - a[1]) * f) + "," + Math.round(a[2] + (b[2] - a[2]) * f) + ")");
    }
    var ult = -1, forma = 0, faseT = 0, ultimo = performance.now(), visible = true;
    document.addEventListener("visibilitychange", function () { visible = !document.hidden; ultimo = performance.now(); });

    // Ciclo: espera en la forma → morph a la siguiente
    function dibujar(ahora) {
      requestAnimationFrame(dibujar);
      if (!visible) return;
      var dt = Math.min(ahora - ultimo, 50); ultimo = ahora;
      faseT += dt;
      var ciclo = CFG.espera + CFG.transicion;
      if (faseT >= ciclo) { faseT -= ciclo; forma = (forma + 1) % formas.length; }
      var sig = (forma + 1) % formas.length, mezcla = 0;
      if (faseT > CFG.espera) mezcla = ease((faseT - CFG.espera) / CFG.transicion);
      // Giro Y continuo: vuelta completa, sin límite angular
      var t = ahora / 1000;
      var aY = reducir ? 0.6 : t * Math.PI * 2 / CFG.vueltaSeg + ratonX;
      var aX = reducir ? 0 : Math.sin(t * .45) * CFG.inclinaMax;
      var cY = Math.cos(aY), sY = Math.sin(aY), cX = Math.cos(aX), sX = Math.sin(aX), FOV = 3.2;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // Brillo cálido detrás de la figura y sombra suave en el suelo
      var res = 1 + Math.sin(t * 0.9) * 0.04;
      var gl = ctx.createRadialGradient(CX, CY, 0, CX, CY, escala * 1.25 * res);
      gl.addColorStop(0, "rgba(244,190,170,0.55)"); gl.addColorStop(0.45, "rgba(232,170,186,0.22)"); gl.addColorStop(1, "rgba(232,170,186,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(CX, CY, escala * 1.25 * res, 0, 6.2832); ctx.fill();
      var sy0 = CY + escala * 1.22;
      ctx.save(); ctx.translate(CX, sy0); ctx.scale(1, 0.12);
      var so = ctx.createRadialGradient(0, 0, 0, 0, 0, escala * 1.1);
      so.addColorStop(0, "rgba(16,24,32,0.22)"); so.addColorStop(1, "rgba(16,24,32,0)");
      ctx.fillStyle = so; ctx.beginPath(); ctx.arc(0, 0, escala * 1.1, 0, 6.2832); ctx.fill(); ctx.restore();
      ult = -1;
      var A = formas[forma], B = formas[sig], i, p, q;
      for (i = 0; i < CFG.total; i++) {
        p = A[i]; q = B[i];
        var x = p[0] + (q[0] - p[0]) * mezcla;
        var y = p[1] + (q[1] - p[1]) * mezcla;
        var z = p[2] + (q[2] - p[2]) * mezcla;               // morph
        var x1 = x * cY + z * sY, z1 = -x * sY + z * cY;     // rotación Y (360°)
        var y2 = y * cX - z1 * sX, z2 = y * sX + z1 * cX;    // rotación X (inclinación)
        var pr = FOV / (FOV + z2);                            // perspectiva
        var sx = CX + x1 * escala * pr, sy = CY + y2 * escala * pr;
        var prof = Math.min(1, Math.max(0, (1.1 - z2) / 2.2));
        var niv = Math.round(prof * NIV);
        if (niv !== ult) { ctx.fillStyle = colores[niv]; ult = niv; }
        var rad = (0.7 + 1.1 * prof) * pr;
        ctx.beginPath(); ctx.arc(sx, sy, rad, 0, 6.2832); ctx.fill();
      }
    }
    requestAnimationFrame(dibujar);
  }
})();
