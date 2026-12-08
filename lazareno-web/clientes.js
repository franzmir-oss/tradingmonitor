// Clientes de Franz Mir Studio. Cada uno entra con su usuario y ve solo su portal, con su estilo.
// Las contraseñas NO están aquí: llegan como secreto (CLAVES_CLIENTES = {"lazareno":"…", …}).
// Para añadir un cliente: copia un bloque, cambia id, nombre, usuario, colores, textos y su «marca» (cómo escribe la IA).

const LOGO_LAZARENO = `<g id="emb" fill="none" style="stroke:var(--emb)"><ellipse cx="375" cy="440" rx="285" ry="365" stroke-width="7"/><ellipse cx="375" cy="440" rx="266" ry="346" stroke-width="4"/><path d="M329 176V300M376 176V292M422 176V300" stroke-width="22"/><path d="M300 296H452V520H300Z" stroke-width="22"/><path d="M300 362H254V560H496V362H452" stroke-width="22"/><path d="M318 320L376 356L434 320M318 382L376 418L434 382M318 444L376 494L434 444" stroke-width="20"/><path d="M376 494V600" stroke-width="22"/><g style="fill:var(--emb)" stroke="none" font-family="Jost,'Century Gothic',sans-serif" font-weight="600" font-size="54" text-anchor="middle"><text x="375" y="672">panadería</text><text x="375" y="724">pastelería</text></g></g>`;

const LOGO_CRISTINA = `<g id="emb" fill="none" style="stroke:var(--emb)"><ellipse cx="375" cy="440" rx="285" ry="365" stroke-width="3"/><ellipse cx="375" cy="440" rx="268" ry="348" stroke-width="1.5"/><path d="M375 120c-30 40-30 80 0 110c30-30 30-70 0-110z" stroke-width="3"/><path d="M375 230v40" stroke-width="3"/><g style="fill:var(--emb)" stroke="none" text-anchor="middle"><text x="375" y="520" font-family="'Cormorant Garamond',Didot,serif" font-weight="400" font-size="230" letter-spacing="-6">CP</text><text x="375" y="640" font-family="Jost,sans-serif" font-weight="300" font-size="40" letter-spacing="14">CRISTINA PRIETO</text><text x="375" y="700" font-family="Jost,sans-serif" font-weight="300" font-size="30" letter-spacing="12">CENTRO DE BELLEZA</text></g></g>`;

export const CLIENTES = {
  lazareno: {
    nombre: "Lazareno Gourmet", corto: "Lazareno", usuario: "Lazareno", lugar: "Aranjuez",
    fuentes: "family=Jost:wght@300;400;500;600&family=Manrope:wght@400;600;800",
    tema: "",                                   // el estilo original (negro, oro de trigo)
    logo: LOGO_LAZARENO,
    adorno: `<g class="fl"><circle cx="85" cy="110" r="44" fill="url(#gold)"/><path d="M56 104q29-22 58 0" stroke="#7a4a1e" stroke-width="5" fill="none"/></g>`,
    anillo: "LAZARENO GOURMET · DESDE 1927 · ARANJUEZ · PAN ARTESANO ·",
    cinta: ["Pan artesano", "Pastelería", "Desde 1927", "Cafetería", "Aranjuez", "Hecho a mano"],
    ejemplo: "Ej.: queremos decir que el roscón de este año lleva nata de verdad y que se puede encargar por mensaje",
    horas: [["8:30", "Laborables. Antes del desayuno: pan, bollería y café."], ["13:30", "Martes a jueves. Encargos de tartas y celebraciones."], ["20:30", "Toda la semana. El mejor alcance: «qué compro mañana»."], ["10:30", "Sábado y domingo. Desayunos en familia y turistas."]],
    horasIntro: "Una pastelería se decide justo antes de cada antojo. Estos son los momentos de partida; los ajustaremos con vuestras estadísticas reales.",
    marca: "Eres el community manager de Lazareno Gourmet, panadería, pastelería y cafetería artesana familiar de Aranjuez (Madrid), abierta desde 1927 y hoy en su cuarta generación. Escribes en español de España, con un tono cálido, orgulloso de la tradición y cercano al vecino de Aranjuez y al turista que visita el Palacio Real. Primera línea con gancho, frases cortas, emojis con moderación y una llamada a la acción clara (venir, encargar por mensaje, guardar el post). Nunca inventes precios, fechas, ofertas ni datos que no te den. No pongas nombre a un dulce o producto si no te lo dicen: descríbelo (hojaldre, crema, almendra…).",
  },
  "cristina-prieto": {
    nombre: "Cristina Prieto", corto: "Cristina Prieto", usuario: "Cristina Prieto", lugar: "Centro de Belleza",
    fuentes: "family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Jost:wght@300;400;500;600",
    // Paleta: rosa palo apagado de fondo, rojo borgoña con blanco para menú y botones, casi sin blancos.
    tema: `:root{color-scheme:light;--bg:#d9bab7;--ink:#2e1418;--soft:#5e3c41;--card:#e7d0cd;--line:#c49e9b;--choc:#6e1a28;--fresa:#7b1e2e;--fresa2:#7b1e2e;--butter:#e2c8c5;--emb:#6e1a28;--seal1:#efe2e0;--seal2:#d9bab7;--sealtxt:#6e1a28;--sombra:#5c152233}
html,body{background:#d9bab7}
body{font-family:Jost,system-ui,sans-serif;font-weight:400;color:#2e1418}
h1,h2,h3{font-family:'Cormorant Garamond',Didot,serif;font-weight:600;letter-spacing:.005em;color:#4e1019}
h1{font-style:italic}
nav{background:color-mix(in srgb,#6e1a28 96%,transparent)!important;color:#fff!important;border-bottom:0}
nav a.l{color:#f6e9e7!important}
nav a.l:hover,nav a.l[aria-current=page]{background:#fff!important;color:#6e1a28!important}
.mini{background:#efe2e0;border-radius:50%}
.btn,.tag,.inhero{background:#7b1e2e!important;color:#fff!important}
.btn:hover{background:#5c1522!important}
.btn.o{background:transparent!important;border-color:#7b1e2e!important;color:#6e1a28!important}
.sm{background:#e7d0cd!important;color:#4e1019!important;border-color:#c49e9b!important}
.hero{background:linear-gradient(180deg,#e2c6c3,#d9bab7)!important;color:#2e1418!important}
.hero p{color:#5e3c41!important}
.hero::after{background:linear-gradient(90deg,#d9bab7f2 0,#d9bab799 55%,#d9bab722)!important}
.hero.has-bg::after{background:linear-gradient(90deg,#d9bab7 0,#d9bab7cc 30%,transparent 60%),linear-gradient(0deg,#d9bab799,transparent 35%)!important}
@media (max-width:860px){.hero.has-bg::after{background:linear-gradient(0deg,#d9bab7 0,#d9bab7 48%,transparent 62%)!important}}
.hero.has-bg .bg{filter:saturate(.85) brightness(.98)}
.rib{background:#7b1e2e!important;color:#fff!important}
.rib span::after{color:#e7b8bf!important}
.choc,.cine{background:#cfaeab!important;color:#2e1418!important}
.choc .lead,.cine .lead,.cinfo .note{color:#5e3c41!important}
.times div{background:#e7d0cd!important;border-color:#c49e9b!important;color:#2e1418!important}
.times b{color:#7b1e2e!important}
.cinfo .panel{background:#e7d0cd!important;border-color:#c49e9b!important;color:#2e1418!important}
.cinfo .sm{background:#d9bab7!important;color:#4e1019!important;border-color:#c49e9b!important}
.cinfo .hash,.hash{color:#7b1e2e!important}
.arr{background:#e7d0cd!important;color:#6e1a28!important;border-color:#c49e9b!important}
.dots i.on{background:#7b1e2e!important}
footer{background:#6e1a28!important;color:#f3e3e1!important}
footer a,footer .sm{color:#fff!important}
.login{background:radial-gradient(circle at 50% 20%,#e7d0cd,#c9a6a3 75%)!important;color:#2e1418!important}
.lbox input{background:#efe2e0!important;color:#2e1418!important;border-color:#c49e9b!important}
.lbox p{color:#5e3c41!important}#l-err{color:#7b1e2e!important}
.toast{background:#6e1a28!important;color:#fff!important}
.btn,.sm,.chips button,textarea,input[type=text],select,.lbox input{font-family:Jost,system-ui,sans-serif!important}
.seal{filter:drop-shadow(0 18px 30px #5c152240)!important}`,
    logo: LOGO_CRISTINA,
    adorno: `<g class="fl"><circle cx="90" cy="112" r="34" fill="#e7d0cd"/><path d="M90 92c-10 12-10 24 0 34c10-10 10-22 0-34z" fill="#7b1e2e"/></g>`,
    anillo: "CRISTINA PRIETO · CENTRO DE BELLEZA · CUIDADO · BIENESTAR ·",
    cinta: ["Belleza", "Cuidado facial", "Bienestar", "Manicura", "Tratamientos", "Cristina Prieto"],
    ejemplo: "Ej.: queremos contar que esta semana hay huecos para tratamiento facial y que se reserva por mensaje",
    horas: [["9:30", "Laborables. Antes de organizar la semana: citas y huecos libres."], ["14:00", "Martes a jueves. Pausa de la comida: reservas rápidas."], ["20:30", "Toda la semana. El mejor alcance: momento de autocuidado."], ["11:00", "Sábado. Planes de belleza para el fin de semana y eventos."]],
    horasIntro: "En belleza se reserva cuando una piensa en sí misma. Estos son los momentos de partida; los ajustaremos con vuestras estadísticas reales.",
    marca: "Eres la community manager de Cristina Prieto, centro de belleza. Escribes en español de España con un tono elegante, cercano y delicado, que transmite cuidado, confianza y bienestar. Primera línea con gancho, frases cortas, emojis finos y con moderación (✨🤍🌸), y una llamada a la acción clara (reservar cita por mensaje o llamada, guardar el post). Nunca inventes precios, tratamientos, fechas, promociones ni resultados que no te den, y no prometas resultados médicos.",
  },
};

// «Cristina Prieto», «cristina prieto», «CristinaPrieto», «cristina-prieto» → mismo cliente
export const normaliza = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function clientePorUsuario(usuario) {
  const u = normaliza(usuario);
  return Object.keys(CLIENTES).find((id) => normaliza(CLIENTES[id].usuario) === u || normaliza(id) === u || normaliza(CLIENTES[id].nombre) === u) || null;
}
