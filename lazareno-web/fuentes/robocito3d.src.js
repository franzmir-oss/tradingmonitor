// Robocito en 3D real (Three.js): un modelo hecho de piezas, con luces y materiales, fondo transparente.
// window.Robocito3D.crea(contenedor) → { feliz, habla, nivel, saluda, gira, mira, salta, piensa, duerme, anima(nombre), quita }
// anima(): salta, brinca, gira, saluda, sonrie, gafas, quitagafas, patinete, foto, baila, asiente, niega, guina, sorpresa
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const CREMA = 0xe8dbc3, VINO = 0x74102c;

// Superelipsoide: una esfera «cuadrada» como la cabeza y el cuerpo del robot de la foto.
function superForma(ax, ay, az, e = 0.6, seg = 48) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
    p.setXYZ(i, f(p.getX(i)) * ax, f(p.getY(i)) * ay, f(p.getZ(i)) * az);
  }
  g.computeVertexNormals();
  return g;
}

function materiales() {
  return {
    crema: new THREE.MeshPhysicalMaterial({ color: CREMA, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.3, sheenColor: new THREE.Color(0xffffff) }),
    cara: new THREE.MeshPhysicalMaterial({ color: 0xf2e9d8, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    borde: new THREE.MeshPhysicalMaterial({ color: 0xd6c6aa, roughness: 0.5 }),
    cuello: new THREE.MeshPhysicalMaterial({ color: 0xcfc0a8, roughness: 0.55 }),
    vino: new THREE.MeshPhysicalMaterial({ color: VINO, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    vinoOsc: new THREE.MeshPhysicalMaterial({ color: 0x3d0513, roughness: 0.25, clearcoat: 0.8 }),
    ojo: new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 }),
    brillo: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    boca: new THREE.MeshPhysicalMaterial({ color: 0x1b1b1b, roughness: 0.5 }),
    bocaDentro: new THREE.MeshPhysicalMaterial({ color: 0x3a0a16, roughness: 0.6 }),
    moflete: new THREE.MeshBasicMaterial({ color: 0xe8889f, transparent: true, opacity: 0 }),
    cristal: new THREE.MeshPhysicalMaterial({ color: 0x14030a, roughness: 0.05, clearcoat: 1, metalness: 0.2 }),
    gafa: new THREE.MeshPhysicalMaterial({ color: 0x0a0a0f, roughness: 0.06, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 }),
    montura: new THREE.MeshPhysicalMaterial({ color: 0x111114, roughness: 0.3, metalness: 0.4 }),
    rueda: new THREE.MeshPhysicalMaterial({ color: 0x1c1c22, roughness: 0.7 }),
    flash: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }),
  };
}

function modelo(M) {
  const m = (g, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); return o; };
  const raiz = new THREE.Group(), giro = new THREE.Group(), bote = new THREE.Group();
  raiz.add(giro); giro.add(bote);

  // Cuerpo
  bote.add(m(superForma(0.5, 0.45, 0.42, 0.78), M.crema, 0, 0.62, 0));
  const collar = m(superForma(0.44, 0.11, 0.38, 0.6), M.vino, 0, 0.99, 0.0); bote.add(collar);
  bote.add(m(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 32), M.cuello, 0, 1.08, 0));

  // Cámara de fotos que sujeta con las dos manos
  const cam = new THREE.Group(); cam.position.set(0, 0.62, 0.43); bote.add(cam);
  cam.add(m(superForma(0.27, 0.18, 0.1, 0.35), M.vino));
  cam.add(m(superForma(0.09, 0.05, 0.07, 0.4), M.vino, 0, 0.19, -0.01));
  const aro = m(new THREE.CylinderGeometry(0.12, 0.13, 0.08, 48), M.vinoOsc, 0, -0.01, 0.1); aro.rotation.x = Math.PI / 2; cam.add(aro);
  const anillo = m(new THREE.TorusGeometry(0.105, 0.018, 16, 48), M.vino, 0, -0.01, 0.145); cam.add(anillo);
  cam.add(m(new THREE.SphereGeometry(0.075, 32, 16), M.cristal, 0, -0.01, 0.12));
  cam.add(m(new THREE.SphereGeometry(0.018, 12, 8), M.brillo, -0.03, 0.02, 0.19));
  cam.add(m(new THREE.SphereGeometry(0.02, 12, 8), M.vinoOsc, 0.17, 0.11, 0.08));
  cam.add(m(new THREE.SphereGeometry(0.02, 12, 8), M.vinoOsc, 0.21, 0.11, 0.08));

  // Brazos: hombro vino, brazo crema, puño vino y mano que agarra la cámara.
  const brazo = (lado) => {
    const g = new THREE.Group(); g.position.set(0.5 * lado, 0.86, 0.02);
    g.add(m(new THREE.SphereGeometry(0.13, 32, 16), M.vino));
    const b = m(new THREE.CapsuleGeometry(0.11, 0.26, 8, 24), M.crema, 0.02 * lado, -0.2, 0.12); b.rotation.x = -0.75; b.rotation.z = 0.25 * lado; g.add(b);
    const puno = m(new THREE.TorusGeometry(0.105, 0.035, 12, 32), M.vino, -0.01 * lado, -0.29, 0.25); puno.rotation.x = -0.75 + Math.PI / 2; puno.rotation.y = 0.25 * lado; g.add(puno);
    g.add(m(superForma(0.12, 0.11, 0.12, 0.8), M.crema, -0.15 * lado, -0.28, 0.42));
    bote.add(g); return g;
  };
  const brazoI = brazo(-1), brazoD = brazo(1);

  // Cabeza (gira y asiente sobre el cuello)
  const cabeza = new THREE.Group(); cabeza.position.set(0, 1.08, 0); bote.add(cabeza);
  cabeza.add(m(superForma(0.64, 0.58, 0.54, 0.68, 64), M.crema, 0, 0.6, 0));
  cabeza.add(m(superForma(0.2, 0.06, 0.18, 0.8), M.vino, 0, 1.16, 0));
  const antena = new THREE.Group(); antena.position.set(0, 1.19, 0); cabeza.add(antena);
  antena.add(m(new THREE.CylinderGeometry(0.028, 0.035, 0.26, 16), M.vino, 0, 0.13, 0));
  const bola = m(new THREE.SphereGeometry(0.075, 32, 16), M.vino.clone(), 0, 0.28, 0); bola.material.emissive = new THREE.Color(0xff4d7a); bola.material.emissiveIntensity = 0; antena.add(bola);
  for (const s of [-1, 1]) { const o = m(superForma(0.08, 0.19, 0.19, 0.75), M.vino, 0.63 * s, 0.6, 0); cabeza.add(o); }
  // Cara: borde y placa clara
  cabeza.add(m(superForma(0.5, 0.41, 0.12, 0.62, 48), M.borde, 0, 0.58, 0.43));
  const placa = m(superForma(0.475, 0.385, 0.12, 0.62, 48), M.cara, 0, 0.58, 0.442); cabeza.add(placa);
  const rasgos = new THREE.Group(); rasgos.position.set(0, 0.58, 0.565); cabeza.add(rasgos);
  const ojos = new THREE.Group(); rasgos.add(ojos);
  const ojo = (x) => { const g = new THREE.Group(); g.position.set(x, 0.06, 0); const o = m(new THREE.SphereGeometry(0.085, 32, 16), M.ojo); o.scale.z = 0.45; g.add(o); g.add(m(new THREE.SphereGeometry(0.024, 12, 8), M.brillo, 0.03, 0.032, 0.035)); ojos.add(g); return g; };
  const ojoI = ojo(-0.2), ojoD = ojo(0.2);
  const curva = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.075, -0.11, 0), new THREE.Vector3(0, -0.175, 0.01), new THREE.Vector3(0.075, -0.11, 0));
  const sonrisa = m(new THREE.TubeGeometry(curva, 24, 0.012, 8), M.boca); rasgos.add(sonrisa);
  const forma = new THREE.Shape(); forma.moveTo(-0.1, -0.1); forma.quadraticCurveTo(0, -0.105, 0.1, -0.1); forma.quadraticCurveTo(0.09, -0.24, 0, -0.24); forma.quadraticCurveTo(-0.09, -0.24, -0.1, -0.1);
  const risa = m(new THREE.ShapeGeometry(forma, 16), M.bocaDentro, 0, 0, 0.004); risa.visible = false; rasgos.add(risa);
  const abierta = m(new THREE.CircleGeometry(0.06, 32), M.bocaDentro, 0, -0.14, 0.006); abierta.visible = false; rasgos.add(abierta);
  const mofletes = [-1, 1].map((s) => { const o = m(new THREE.CircleGeometry(0.055, 24), M.moflete, 0.32 * s, -0.1, -0.005); o.scale.y = 0.55; rasgos.add(o); return o; });

  // Gafas de sol (bajan desde arriba cuando se las pone)
  const gafas = new THREE.Group(); gafas.visible = false; rasgos.add(gafas);
  for (const x of [-0.2, 0.2]) { const l = m(superForma(0.13, 0.085, 0.025, 0.55, 32), M.gafa, x, 0.06, 0.04); gafas.add(l); gafas.add(m(new THREE.SphereGeometry(0.018, 10, 6), M.brillo, x - 0.06, 0.1, 0.066)); }
  const puente = m(new THREE.CylinderGeometry(0.012, 0.012, 0.15, 8), M.montura, 0, 0.1, 0.045); puente.rotation.z = Math.PI / 2; gafas.add(puente);
  for (const x of [-1, 1]) { const v = m(new THREE.BoxGeometry(0.03, 0.025, 0.06), M.montura, 0.335 * x, 0.1, 0.01); gafas.add(v); }
  // Flash de la cámara de fotos
  const flash = m(new THREE.SphereGeometry(0.05, 16, 10), M.flash, -0.17, 0.11, 0.1); cam.add(flash);
  // Patinete: tabla, ruedas, barra y manillar
  const patin = new THREE.Group(); patin.visible = false; giro.add(patin);
  patin.add(m(new THREE.BoxGeometry(0.36, 0.05, 1.05), M.vino, 0, 0.13, 0.08));
  const ruedas = [-0.36, 0.52].map((z) => { const r = m(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 24), M.rueda, 0, 0.095, z); r.rotation.z = Math.PI / 2; patin.add(r); return r; });
  const barra = m(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 12), M.montura, 0, 0.58, 0.6); barra.rotation.x = -0.12; patin.add(barra);
  const manillar = m(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 12), M.montura, 0, 1.03, 0.66); manillar.rotation.z = Math.PI / 2; patin.add(manillar);
  for (const x of [-1, 1]) { const p = m(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 12), M.vino, 0.3 * x, 1.03, 0.66); p.rotation.z = Math.PI / 2; patin.add(p); }

  return { raiz, giro, bote, cabeza, antena, bola, ojos, ojoI, ojoD, rasgos, placa, sonrisa, risa, abierta, mofletes, brazoD, brazoI, gafas, cam, flash, patin, ruedas };
}

const suave = (a, b, k) => a + (b - a) * k;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function crea(cont, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  const cv = renderer.domElement; cv.style.cssText = "width:100%;height:100%;display:block";
  cont.appendChild(cv);
  const escena = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  escena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; escena.environmentIntensity = 0.55;
  escena.add(new THREE.HemisphereLight(0xfff6ee, 0x5a2030, 0.6));
  const sol = new THREE.DirectionalLight(0xffffff, 1.6); sol.position.set(2, 4, 5); escena.add(sol);
  const contra = new THREE.DirectionalLight(0xffd6e0, 0.9); contra.position.set(-3, 2, -4); escena.add(contra);
  const M = materiales(), R = modelo(M);
  escena.add(R.raiz);
  const camara = new THREE.PerspectiveCamera(26, 0.8, 0.1, 50);
  const encuadre = () => { const w = cont.clientWidth || 1, h = cont.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camara.aspect = w / h;
    const alto = 2.7, ancho = 2.0, d = Math.max(alto / (2 * Math.tan((camara.fov * Math.PI) / 360)), ancho / camara.aspect / (2 * Math.tan((camara.fov * Math.PI) / 360)));
    camara.position.set(0, 1.25, d * 1.05); camara.lookAt(0, 1.22, 0); camara.updateProjectionMatrix(); };
  encuadre();
  const ro = new ResizeObserver(encuadre); ro.observe(cont);

  const est = { feliz: false, habla: false, saluda: 0, gira: null, mira: [0, 0], miraObj: [0, 0], parpadeo: 2 + Math.random() * 2, vivo: true, visible: true, auto: opt.auto !== false, miraHasta: 0, duerme: false, piensa: false, salto: null,
    nivel: null, bocaV: 0, brincos: 0, gafas: false, gafasK: 0, patin: null, foto: null, baila: 0, asiente: 0, niega: 0, guina: 0, sorpresa: 0 };
  const fps = opt.fps || 60;
  let ult = performance.now(), t = 0, proxMira = 1.5, proxGiro = 8 + Math.random() * 8;
  const io = new IntersectionObserver((e) => { est.visible = e[0].isIntersecting; }); io.observe(cont);

  const paso = () => {
    if (!est.vivo) return;
    requestAnimationFrame(paso);
    const ahora = performance.now();
    if (!est.visible || document.hidden) { ult = ahora; return; }
    if (ahora - ult < 1000 / fps - 2) return;
    const dt = Math.min((ahora - ult) / 1000, 0.05); ult = ahora;
    t += dt;
    // Vida: flota, la antena se mueve, parpadea y mira alrededor.
    const vel = est.duerme ? 0.7 : 2.1;
    let sy = Math.sin(t * vel) * (est.duerme ? 0.035 : 0.025), esc = 1;
    if (est.salto !== null) { const k = (t - est.salto) / 0.55; if (k >= 1) { est.salto = est.brincos > 0 ? t : null; est.brincos = Math.max(0, est.brincos - 1); } else { sy += Math.sin(Math.PI * k) * 0.32; esc = 1 + Math.sin(Math.PI * 2 * k) * 0.04; } }
    // Patinete: da vueltas en círculo encima de la tabla
    if (est.patin !== null) {
      const k = t - est.patin, dur = 8;
      R.patin.visible = true; sy = sy * 0.4 + 0.05;
      const a = k * 1.6, px = Math.sin(a) * 0.42, pz = (Math.cos(a) - 1) * 0.4;
      const dx = Math.cos(a) * 0.42, dz = -Math.sin(a) * 0.4;
      R.raiz.position.x = suave(R.raiz.position.x, k < dur ? px : 0, 0.2); R.raiz.position.z = suave(R.raiz.position.z, k < dur ? pz : 0, 0.2);
      R.raiz.rotation.y = suave(R.raiz.rotation.y, k < dur ? Math.atan2(dx, dz) * 0.8 : 0, 0.15);
      R.raiz.rotation.z = k < dur ? -0.12 : 0;
      for (const r of R.ruedas) r.rotation.x += dt * 9;
      if (k > dur + 0.6) { est.patin = null; R.patin.visible = false; R.raiz.position.set(0, 0, 0); R.raiz.rotation.set(0, 0, 0); }
    }
    // Baile: se balancea y mueve los brazos
    let bailaZ = 0; if (est.baila > t) { bailaZ = Math.sin(t * 7) * 0.14; sy += Math.abs(Math.sin(t * 7)) * 0.05; }
    R.bote.position.y = sy; R.bote.scale.set(2 - esc, esc, 2 - esc); R.bote.rotation.z = suave(R.bote.rotation.z, bailaZ, 0.25);
    R.antena.rotation.z = Math.sin(t * 2.6) * 0.18; R.antena.rotation.x = Math.sin(t * 1.7) * 0.08;
    est.parpadeo -= dt; let ojoY = 1;
    if (est.parpadeo < 0.12) ojoY = Math.max(0.08, Math.abs(est.parpadeo - 0.06) / 0.06);
    if (est.parpadeo < 0) est.parpadeo = 2.5 + Math.random() * 3;
    if (est.duerme) ojoY = 0.08;
    const ojoG = est.sorpresa > t ? 1.3 : 1;
    R.ojoI.scale.y = ojoY * ojoG; R.ojoD.scale.y = (est.guina > t ? 0.1 : ojoY) * ojoG; R.ojoI.scale.x = R.ojoD.scale.x = ojoG;
    // Gafas de sol: caen desde arriba
    est.gafasK = suave(est.gafasK, est.gafas ? 1 : 0, 0.12); R.gafas.visible = est.gafasK > 0.02; R.gafas.position.y = (1 - est.gafasK) * 0.55;
    // Pensando: la bola de la antena se enciende y late.
    R.bola.material.emissiveIntensity = suave(R.bola.material.emissiveIntensity, est.piensa ? 0.6 + Math.sin(t * 8) * 0.4 : 0, 0.15);
    if (est.piensa) R.antena.rotation.z = Math.sin(t * 9) * 0.25;
    if (est.piensa) est.miraObj = [0.45, 0.7]; else if (est.duerme) est.miraObj = [0, -0.6];
    if (est.auto && !est.piensa && !est.duerme && t > est.miraHasta) { proxMira -= dt; if (proxMira < 0) { proxMira = 1.6 + Math.random() * 2.4; est.miraObj = Math.random() < 0.35 ? [0, 0] : [(Math.random() - 0.5) * 1.4, (Math.random() - 0.3) * 0.6]; }
} if (est.auto && opt.gira !== false && !est.duerme && !est.piensa) { proxGiro -= dt; if (proxGiro < 0 && !est.habla) { proxGiro = 18 + Math.random() * 14; api.gira(); } }
    est.mira[0] = suave(est.mira[0], est.miraObj[0], 0.08); est.mira[1] = suave(est.mira[1], est.miraObj[1], 0.08);
    R.cabeza.rotation.y = est.mira[0] * 0.45 + (est.niega > t ? Math.sin(t * 14) * 0.35 * Math.min(1, (est.niega - t) * 3) : 0);
    R.cabeza.rotation.x = -est.mira[1] * 0.25 + (est.asiente > t ? Math.sin(t * 13) * 0.22 * Math.min(1, (est.asiente - t) * 3) : 0);
    R.ojos.position.x = est.mira[0] * 0.035; R.ojos.position.y = est.mira[1] * 0.025;
    // Giro completo de 360°
    if (est.gira) { const k = Math.min(1, (t - est.gira) / 1.4); R.giro.rotation.y = easeInOut(k) * Math.PI * 2; if (k >= 1) { est.gira = null; R.giro.rotation.y = 0; } }
    else R.giro.rotation.y = Math.sin(t * 0.6) * 0.22;
    // Cara: sonrisa, risa o boca hablando
    const feliz = est.feliz || est.felizHasta > t;
    const oh = est.sorpresa > t && !est.habla;
    R.sonrisa.visible = !feliz && !est.habla && !oh; R.risa.visible = feliz && !est.habla && !oh; R.abierta.visible = est.habla || oh;
    if (oh) { R.abierta.scale.set(0.8, 0.9, 1); R.abierta.position.y = -0.15; }
    if (est.habla) { const a = est.nivel != null ? (est.bocaV = suave(est.bocaV, Math.min(1, est.nivel), 0.55)) : Math.abs(Math.sin(t * 13) * 0.7 + Math.sin(t * 7.3) * 0.5);
      R.abierta.scale.set(0.9 + a * 0.35, 0.12 + a * 1.1, 1); R.abierta.position.y = -0.14 - a * 0.02; R.cabeza.rotation.z = Math.sin(t * 3.2) * 0.05 + (a - 0.4) * 0.03; R.cabeza.rotation.x -= a * 0.06; }
    else R.cabeza.rotation.z = suave(R.cabeza.rotation.z, feliz ? -0.1 : 0, 0.1);
    for (const o of R.mofletes) o.material.opacity = suave(o.material.opacity, feliz ? 0.85 : 0, 0.15);
    // Saludo con el brazo derecho
    if (est.saluda > 0) { est.saluda -= dt; const k = Math.min(1, (2.2 - est.saluda) * 4, est.saluda * 4); R.brazoD.rotation.z = k * (2.3 + Math.sin(t * 12) * 0.35); R.brazoD.rotation.x = -k * 0.3; }
    else if (est.baila > t) { R.brazoD.rotation.z = 1.2 + Math.sin(t * 7) * 0.7; R.brazoD.rotation.x = 0; }
    else { R.brazoD.rotation.z = suave(R.brazoD.rotation.z, 0, 0.2); R.brazoD.rotation.x = suave(R.brazoD.rotation.x, est.foto !== null ? -0.35 : 0, 0.2); }
    if (est.baila > t) R.brazoI.rotation.z = -1.2 - Math.sin(t * 7 + 1.5) * 0.7; else { R.brazoI.rotation.z = suave(R.brazoI.rotation.z, 0, 0.2); }
    R.brazoI.rotation.x = suave(R.brazoI.rotation.x, est.foto !== null ? -0.35 : 0, 0.2);
    // Foto: sube la cámara, flash y la baja
    if (est.foto !== null) { const k = t - est.foto; R.cam.position.y = suave(R.cam.position.y, k < 1.4 ? 0.76 : 0.62, 0.18); R.cam.position.z = suave(R.cam.position.z, k < 1.4 ? 0.52 : 0.43, 0.18);
      R.flash.material.opacity = k > 0.55 && k < 0.8 ? 1 - (k - 0.55) * 4 : 0; R.flash.scale.setScalar(1 + (k > 0.55 && k < 0.8 ? (k - 0.55) * 8 : 0));
      if (k > 2) { est.foto = null; R.cam.position.set(0, 0.62, 0.43); R.flash.material.opacity = 0; } }
    renderer.render(escena, camara);
  };
  const api = {
    feliz(on, seg) { if (seg) est.felizHasta = t + seg; else est.feliz = !!on; },
    habla(on) { est.habla = !!on; if (!on) est.felizHasta = t + 1.6; },
    saluda() { est.saluda = 2.2; est.felizHasta = t + 2.4; },
    gira() { if (!est.gira) est.gira = t; },
    mira(x, y, seg) { est.miraObj = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))]; est.miraHasta = t + (seg || 0); },
    duerme(on) { est.duerme = !!on; },
    piensa(on) { est.piensa = !!on; },
    salta() { est.salto = t; },
    nivel(v) { est.nivel = v == null ? null : +v; },
    anima(n, seg) {
      n = String(n || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, "");
      const s = seg || 0;
      switch (n) {
        case "salta": case "salto": est.salto = t; break;
        case "brinca": case "brincos": est.brincos = 2; est.salto = t; break;
        case "gira": case "vuelta": api.gira(); break;
        case "saluda": case "hola": api.saluda(); break;
        case "sonrie": case "feliz": case "risa": est.felizHasta = t + (s || 2.5); break;
        case "gafas": case "gafasdesol": case "ponteasgafas": est.gafas = true; est.felizHasta = t + 1.5; break;
        case "quitagafas": case "singafas": est.gafas = false; break;
        case "patinete": case "patin": est.patin = t; est.felizHasta = t + 9; break;
        case "foto": case "haceunafoto": est.foto = t; break;
        case "baila": case "baile": est.baila = t + (s || 4); est.felizHasta = t + (s || 4); break;
        case "asiente": case "si": est.asiente = t + 1; break;
        case "niega": case "no": est.niega = t + 1; break;
        case "guina": case "guino": est.guina = t + 0.45; est.felizHasta = t + 1.2; break;
        case "sorpresa": case "sorprendido": est.sorpresa = t + 1.4; break;
        case "piensa": est.piensa = true; setTimeout(() => (est.piensa = false), 1800); break;
        default: return false;
      }
      return true;
    },
    quita() { est.vivo = false; ro.disconnect(); io.disconnect(); renderer.dispose(); pm.dispose(); renderer.forceContextLoss(); cv.remove(); },
  };
  requestAnimationFrame(paso);
  return api;
}

window.Robocito3D = { crea };
window.dispatchEvent(new Event("robocito3d"));
