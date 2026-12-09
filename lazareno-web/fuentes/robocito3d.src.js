// Robocito en 3D real (Three.js): un modelo hecho de piezas, con luces y materiales, fondo transparente.
// window.Robocito3D.crea(contenedor) → { feliz(on), habla(on), saluda(), gira(), mira(x,y), quita() }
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

  return { raiz, giro, bote, cabeza, antena, bola, ojos, ojoI, ojoD, rasgos, placa, sonrisa, risa, abierta, mofletes, brazoD, brazoI };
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

  const est = { feliz: false, habla: false, saluda: 0, gira: null, mira: [0, 0], miraObj: [0, 0], parpadeo: 2 + Math.random() * 2, vivo: true, visible: true, auto: opt.auto !== false, miraHasta: 0, duerme: false, piensa: false, salto: null };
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
    if (est.salto !== null) { const k = (t - est.salto) / 0.55; if (k >= 1) est.salto = null; else { sy += Math.sin(Math.PI * k) * 0.32; esc = 1 + Math.sin(Math.PI * 2 * k) * 0.04; } }
    R.bote.position.y = sy; R.bote.scale.set(2 - esc, esc, 2 - esc);
    R.antena.rotation.z = Math.sin(t * 2.6) * 0.18; R.antena.rotation.x = Math.sin(t * 1.7) * 0.08;
    est.parpadeo -= dt; let ojoY = 1;
    if (est.parpadeo < 0.12) ojoY = Math.max(0.08, Math.abs(est.parpadeo - 0.06) / 0.06);
    if (est.parpadeo < 0) est.parpadeo = 2.5 + Math.random() * 3;
    if (est.duerme) ojoY = 0.08;
    R.ojoI.scale.y = R.ojoD.scale.y = ojoY;
    // Pensando: la bola de la antena se enciende y late.
    R.bola.material.emissiveIntensity = suave(R.bola.material.emissiveIntensity, est.piensa ? 0.6 + Math.sin(t * 8) * 0.4 : 0, 0.15);
    if (est.piensa) R.antena.rotation.z = Math.sin(t * 9) * 0.25;
    if (est.piensa) est.miraObj = [0.45, 0.7]; else if (est.duerme) est.miraObj = [0, -0.6];
    if (est.auto && !est.piensa && !est.duerme && t > est.miraHasta) { proxMira -= dt; if (proxMira < 0) { proxMira = 1.6 + Math.random() * 2.4; est.miraObj = Math.random() < 0.35 ? [0, 0] : [(Math.random() - 0.5) * 1.4, (Math.random() - 0.3) * 0.6]; }
} if (est.auto && opt.gira !== false && !est.duerme && !est.piensa) { proxGiro -= dt; if (proxGiro < 0 && !est.habla) { proxGiro = 18 + Math.random() * 14; api.gira(); } }
    est.mira[0] = suave(est.mira[0], est.miraObj[0], 0.08); est.mira[1] = suave(est.mira[1], est.miraObj[1], 0.08);
    R.cabeza.rotation.y = est.mira[0] * 0.45; R.cabeza.rotation.x = -est.mira[1] * 0.25;
    R.ojos.position.x = est.mira[0] * 0.035; R.ojos.position.y = est.mira[1] * 0.025;
    // Giro completo de 360°
    if (est.gira) { const k = Math.min(1, (t - est.gira) / 1.4); R.giro.rotation.y = easeInOut(k) * Math.PI * 2; if (k >= 1) { est.gira = null; R.giro.rotation.y = 0; } }
    else R.giro.rotation.y = Math.sin(t * 0.6) * 0.22;
    // Cara: sonrisa, risa o boca hablando
    const feliz = est.feliz || est.felizHasta > t;
    R.sonrisa.visible = !feliz && !est.habla; R.risa.visible = feliz && !est.habla; R.abierta.visible = est.habla;
    if (est.habla) { const a = Math.abs(Math.sin(t * 13) * 0.7 + Math.sin(t * 7.3) * 0.5); R.abierta.scale.set(1 + a * 0.15, 0.25 + a * 0.85, 1); R.cabeza.rotation.z = Math.sin(t * 3.2) * 0.05; }
    else R.cabeza.rotation.z = suave(R.cabeza.rotation.z, feliz ? -0.1 : 0, 0.1);
    for (const o of R.mofletes) o.material.opacity = suave(o.material.opacity, feliz ? 0.85 : 0, 0.15);
    // Saludo con el brazo derecho
    if (est.saluda > 0) { est.saluda -= dt; const k = Math.min(1, (2.2 - est.saluda) * 4, est.saluda * 4); R.brazoD.rotation.z = k * (2.3 + Math.sin(t * 12) * 0.35); R.brazoD.rotation.x = -k * 0.3; }
    else { R.brazoD.rotation.z = suave(R.brazoD.rotation.z, 0, 0.2); R.brazoD.rotation.x = suave(R.brazoD.rotation.x, 0, 0.2); }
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
    quita() { est.vivo = false; ro.disconnect(); io.disconnect(); renderer.dispose(); pm.dispose(); renderer.forceContextLoss(); cv.remove(); },
  };
  requestAnimationFrame(paso);
  return api;
}

window.Robocito3D = { crea };
window.dispatchEvent(new Event("robocito3d"));
