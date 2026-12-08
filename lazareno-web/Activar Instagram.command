#!/bin/zsh
# Activa la publicación en Instagram de Franz Mir Studio.
# Guarda el App ID y la clave secreta de tu app de Meta solo en este Mac (secretos.json) y vuelve a publicar la web.
cd "$(dirname "$0")/.web" || exit 1
echo "Activar Instagram en Franz Mir Studio"
echo
read "ID?App ID de tu app de Meta: "
read -s "SEC?Clave secreta de la app (no se verá al escribir): "; echo
if [[ ! "$ID" =~ '^[0-9]{5,25}$' ]]; then echo "El App ID son solo números. No se ha cambiado nada."; read -k1 "?Pulsa una tecla para cerrar"; exit 1; fi
if [[ ${#SEC} -lt 16 ]]; then echo "La clave secreta parece incompleta. No se ha cambiado nada."; read -k1 "?Pulsa una tecla para cerrar"; exit 1; fi
META_ID="$ID" META_SEC="$SEC" node -e 'const fs=require("fs");const f="secretos.json";const s=JSON.parse(fs.readFileSync(f,"utf8"));s.META_APP_ID=process.env.META_ID;s.META_APP_SECRET=process.env.META_SEC;fs.writeFileSync(f,JSON.stringify(s,null,2))'
unset SEC
node publicar.mjs && echo && echo "✓ Instagram activado. Ya puedes cerrar esta ventana."
read -k1 "?Pulsa una tecla para cerrar"
