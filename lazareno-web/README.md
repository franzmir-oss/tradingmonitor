# Lazareno Gourmet · web en la nube

Portal de contenidos (Inicio, Vídeos, Fotos, Modo estudio) servido por un Worker de Cloudflare.
No depende del Mac: la web, los vídeos y las fotos viven en Cloudflare.

- `worker.js` — servidor: claves de acceso, biblioteca (Durable Object), archivos (Workers KV), IA (Workers AI).
- `publico/` — la web, manifiesto y service worker (app en el iPhone) e iconos.
- `publicar.mjs` — publica o actualiza la web (`node publicar.mjs`).
- `importar.mjs` + `importar/biblioteca.json` — sube piezas con sus textos.

El PIN del Modo estudio vive solo en `secretos.json` junto a los scripts (fuera de git).
