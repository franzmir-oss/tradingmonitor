#!/bin/zsh
# Pone Gemini (Google, plan gratuito) como cerebro de Liam en Franz Mir Studio.
# Comprueba la clave, la guarda solo en este Mac (secretos.json) y vuelve a publicar la web.
# Si Gemini falla o se pasa del límite gratuito, Liam sigue con la IA gratuita de Cloudflare.
cd "$(dirname "$0")/.web" || exit 1
echo "Activar Gemini para Liam"
echo
echo "1. Entra en https://aistudio.google.com/apikey con tu cuenta de Google"
echo "2. Pulsa «Create API key» y cópiala"
echo
read -s "KEY?Pega aquí la clave de Gemini (no se verá al escribir) y pulsa Intro: "; echo
if [[ ${#KEY} -lt 20 ]]; then echo "La clave parece incompleta. No se ha cambiado nada."; read -k1 "?Pulsa una tecla para cerrar"; exit 1; fi
echo "Comprobando la clave con Google…"
GEM_K="$KEY" node -e '
const k = process.env.GEM_K;
(async () => {
  for (const m of ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"]) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "x-goog-api-key": k, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Di solo: hola" }] }], generationConfig: { maxOutputTokens: 20 } }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { console.log("✓ La clave funciona (" + m + ")."); process.exit(0); }
    if (r.status === 400 || r.status === 401 || r.status === 403) { console.log("✗ Google no acepta la clave: " + (j.error?.message || r.status)); process.exit(1); }
  }
  console.log("✗ Google no ha respondido bien. Prueba dentro de un rato."); process.exit(1);
})();' || { unset KEY; read -k1 "?No se ha cambiado nada. Pulsa una tecla para cerrar"; exit 1; }
GEM_K="$KEY" node -e 'const fs=require("fs");const f="secretos.json";const s=JSON.parse(fs.readFileSync(f,"utf8"));s.GEMINI_API_KEY=process.env.GEM_K;fs.writeFileSync(f,JSON.stringify(s,null,2),{mode:0o600})'
unset KEY
node publicar.mjs && echo && echo "✓ Gemini activado para Liam. Recarga la página de Liam y háblale."
read -k1 "?Pulsa una tecla para cerrar"
