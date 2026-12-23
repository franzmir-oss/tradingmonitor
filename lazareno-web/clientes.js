// Clientes de Franz Mir Studio. Cada uno entra con su usuario y ve solo su portal, con su estilo.
// Las contraseñas NO están aquí: llegan como secreto (CLAVES_CLIENTES = {"lazareno":"…", …}).
// Para añadir un cliente: copia un bloque, cambia id, nombre, usuario, colores, textos y su «marca» (cómo escribe la IA).

const LOGO_LAZARENO = `<g id="emb" fill="none" style="stroke:var(--emb)"><ellipse cx="375" cy="440" rx="285" ry="365" stroke-width="7"/><ellipse cx="375" cy="440" rx="266" ry="346" stroke-width="4"/><path d="M329 176V300M376 176V292M422 176V300" stroke-width="22"/><path d="M300 296H452V520H300Z" stroke-width="22"/><path d="M300 362H254V560H496V362H452" stroke-width="22"/><path d="M318 320L376 356L434 320M318 382L376 418L434 382M318 444L376 494L434 444" stroke-width="20"/><path d="M376 494V600" stroke-width="22"/><g style="fill:var(--emb)" stroke="none" font-family="Jost,'Century Gothic',sans-serif" font-weight="600" font-size="54" text-anchor="middle"><text x="375" y="672">panadería</text><text x="375" y="724">pastelería</text></g></g>`;

const LOGO_CRISTINA = `<g id="emb" fill="none" style="stroke:var(--emb)"><ellipse cx="375" cy="440" rx="285" ry="365" stroke-width="3"/><ellipse cx="375" cy="440" rx="268" ry="348" stroke-width="1.5"/><path d="M375 120c-30 40-30 80 0 110c30-30 30-70 0-110z" stroke-width="3"/><path d="M375 230v40" stroke-width="3"/><g style="fill:var(--emb)" stroke="none" text-anchor="middle"><text x="375" y="520" font-family="'Cormorant Garamond',Didot,serif" font-weight="400" font-size="230" letter-spacing="-6">CP</text><text x="375" y="640" font-family="Jost,sans-serif" font-weight="300" font-size="40" letter-spacing="14">CRISTINA PRIETO</text><text x="375" y="700" font-family="Jost,sans-serif" font-weight="300" font-size="30" letter-spacing="12">CENTRO DE BELLEZA</text></g></g>`;

export const CLIENTES = {
  lazareno: {
    nombre: "Lazareno Gourmet", corto: "Lazareno", usuario: "Lazareno", lugar: "Aranjuez",
    // Tiendas: se añaden con 📍 al final de cada descripción para redes.
    ubicaciones: ["Lazareno Gourmet · Calle del Real, 23 · Aranjuez", "Lazareno Gourmet · Calle Abasto, 112 · Aranjuez", "Lazareno Gourmet · Avenida Plaza de Toros, 38 · Aranjuez"],
    fuentes: "family=Jost:wght@300;400;500;600&family=Manrope:wght@400;600;800",
    tema: "",                                   // el estilo original (negro, oro de trigo)
    logo: LOGO_LAZARENO,
    adorno: `<g class="fl"><circle cx="85" cy="110" r="44" fill="url(#gold)"/><path d="M56 104q29-22 58 0" stroke="#7a4a1e" stroke-width="5" fill="none"/></g>`,
    anillo: "LAZARENO GOURMET · DESDE 1927 · ARANJUEZ · PAN ARTESANO ·",
    cinta: ["Pan artesano", "Pastelería", "Desde 1927", "Cafetería", "Aranjuez", "Hecho a mano"],
    ejemplo: "Ej.: queremos decir que el roscón de este año lleva nata de verdad y que se puede encargar por mensaje",
    horas: [["8:30", "Laborables. Antes del desayuno: pan, bollería y café."], ["13:30", "Martes a jueves. Encargos de tartas y celebraciones."], ["20:30", "Toda la semana. El mejor alcance: «qué compro mañana»."], ["10:30", "Sábado y domingo. Desayunos en familia y turistas."]],
    // Calendario de publicaciones: horas de partida (hora de Madrid) hasta tener sus estadísticas de Instagram.
    plan: { reel: { lab: "20:30", fin: "11:00" }, carrusel: { lab: "13:30", fin: "12:30" }, foto: { lab: "08:30", fin: "10:00" }, historia: { lab: ["08:15", "13:15", "19:45"], fin: ["10:30", "19:30"] } },
    horasIntro: "Una pastelería se decide justo antes de cada antojo. Estos son los momentos de partida; los ajustaremos con vuestras estadísticas reales.",
    // Hashtags: 4 como máximo. Ciudad + zona + 2 del sector, de los más buscados en España.
    hashtags: { ciudad: "#Aranjuez", zona: "#Madrid", sector: ["#pasteleria", "#reposteria", "#panaderia", "#gastronomia", "#pasteleriaartesanal", "#tartas", "#dulces", "#cafeteria", "#desayunos", "#foodie", "#roscondereyes", "#panartesano"] },
    marca: "Eres el community manager de Lazareno Gourmet, panadería, pastelería y cafetería artesana familiar de Aranjuez (Madrid), abierta desde 1927 y hoy en su cuarta generación. Escribes en español de España, con un tono cálido, orgulloso de la tradición y cercano al vecino de Aranjuez y al turista que visita el Palacio Real. Primera línea con gancho, frases cortas, emojis con moderación y una llamada a la acción clara (venir, encargar por mensaje, guardar el post). Nunca inventes precios, fechas, ofertas ni datos que no te den. No pongas nombre a un dulce o producto si no te lo dicen: descríbelo (hojaldre, crema, almendra…).",
  },
  "cristina-prieto": {
    nombre: "Cristina Prieto", corto: "Cristina Prieto", usuario: "Cristina Prieto", lugar: "Centro de Belleza",
    ubicaciones: ["Centro de Belleza Cristina Prieto · Valdemoro (Madrid)"],
    fuentes: "family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Jost:wght@300;400;500;600",
    // Paleta: rosa palo apagado de fondo, rojo borgoña con blanco para menú y botones, casi sin blancos.
    // Con el diseño claro común (diseno.css + capa clara del portal) solo se guarda lo propio del sello.
    tema: `:root{--emb:#6e1a28;--seal1:#efe2e0;--seal2:#f6eeec;--sealtxt:#6e1a28}
.mini{background:#efe2e0;border-radius:50%}`,
    logo: LOGO_CRISTINA,
    adorno: `<g class="fl"><circle cx="90" cy="112" r="34" fill="#e7d0cd"/><path d="M90 92c-10 12-10 24 0 34c10-10 10-22 0-34z" fill="#7b1e2e"/></g>`,
    anillo: "CRISTINA PRIETO · CENTRO DE BELLEZA · CUIDADO · BIENESTAR ·",
    cinta: ["Belleza", "Cuidado facial", "Bienestar", "Manicura", "Tratamientos", "Cristina Prieto"],
    ejemplo: "Ej.: queremos contar que esta semana hay huecos para tratamiento facial y que se reserva por mensaje",
    horas: [["9:30", "Laborables. Antes de organizar la semana: citas y huecos libres."], ["14:00", "Martes a jueves. Pausa de la comida: reservas rápidas."], ["20:30", "Toda la semana. El mejor alcance: momento de autocuidado."], ["11:00", "Sábado. Planes de belleza para el fin de semana y eventos."]],
    plan: { reel: { lab: "20:30", fin: "11:30" }, carrusel: { lab: "14:00", fin: "12:00" }, foto: { lab: "09:30", fin: "11:00" }, historia: { lab: ["09:15", "14:00", "20:00"], fin: ["11:00", "20:00"] } },
    horasIntro: "En belleza se reserva cuando una piensa en sí misma. Estos son los momentos de partida; los ajustaremos con vuestras estadísticas reales.",
    hashtags: { ciudad: "#Valdemoro", zona: "#Madrid", sector: ["#belleza", "#estetica", "#centrodeestetica", "#cuidadofacial", "#tratamientofacial", "#skincare", "#manicura", "#unas", "#pestañas", "#depilacion", "#bienestar", "#cosmetica"] },
    marca: "Eres la community manager de Cristina Prieto, centro de belleza. Escribes en español de España con un tono elegante, cercano y delicado, que transmite cuidado, confianza y bienestar. Primera línea con gancho, frases cortas, emojis finos y con moderación (✨🤍🌸), y una llamada a la acción clara (reservar cita por mensaje o llamada, guardar el post). Nunca inventes precios, tratamientos, fechas, promociones ni resultados que no te den, y no prometas resultados médicos.",
  },
};

// «Cristina Prieto», «cristina prieto», «CristinaPrieto», «cristina-prieto» → mismo cliente
export const normaliza = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function clientePorUsuario(usuario) {
  const u = normaliza(usuario);
  return Object.keys(CLIENTES).find((id) => normaliza(CLIENTES[id].usuario) === u || normaliza(id) === u || normaliza(CLIENTES[id].nombre) === u) || null;
}
