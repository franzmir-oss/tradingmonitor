#!/bin/zsh
# Pone Muse (la IA de Meta) como cerebro de la web de Franz Mir Studio.
# Guarda la clave solo en este Mac (secretos.json) y vuelve a publicar la web. La IA anterior queda de reserva.
cd "$(dirname "$0")/.web" || exit 1
echo "Activar Muse en Franz Mir Studio"
echo
read -s "KEY?Clave de API de Meta (MODEL_API_KEY; no se verá al escribir): "; echo
read "MOD?Modelo (pulsa Intro para muse-spark-1.1): "
if [[ ${#KEY} -lt 20 ]]; then echo "La clave parece incompleta. No se ha cambiado nada."; read -k1 "?Pulsa una tecla para cerrar"; exit 1; fi
if [[ -n "$MOD" && ! "$MOD" =~ '^[a-z0-9][a-z0-9._-]{2,60}$' ]]; then echo "Ese nombre de modelo no parece válido. No se ha cambiado nada."; read -k1 "?Pulsa una tecla para cerrar"; exit 1; fi
MUSE_K="$KEY" MUSE_M="$MOD" node -e 'const fs=require("fs");const f="secretos.json";const s=JSON.parse(fs.readFileSync(f,"utf8"));s.META_MODEL_KEY=process.env.MUSE_K;if(process.env.MUSE_M)s.MUSE_MODELO=process.env.MUSE_M;else delete s.MUSE_MODELO;fs.writeFileSync(f,JSON.stringify(s,null,2))'
unset KEY
node publicar.mjs && echo && echo "✓ Muse activado. Ya puedes cerrar esta ventana."
read -k1 "?Pulsa una tecla para cerrar"
