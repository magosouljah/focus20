# Focus PWA

## Publicar con GitHub Pages
Crea un repositorio público llamado `focus20`, sube los archivos de esta carpeta a la raíz de `main`, y habilita Settings → Pages → Deploy from a branch → main → / (root). Abre la URL HTTPS que GitHub te indique.

## iPhone
Abre la URL en Safari, toca Compartir → Añadir a pantalla de inicio. Abre la app una vez con internet para instalar los recursos offline. El modo de enfoque permite deslizar hacia arriba para revelar las tareas de abajo, hacia abajo para reducirlas, o pellizcar con dos dedos. Desactiva las tres líneas para scroll normal. Las tareas se guardan en el dispositivo; no se sincronizan entre dispositivos ni se importan automáticamente desde el HTML local.

## Desarrollo local
Desde esta carpeta: `python -m http.server 8000`. Abre `http://localhost:8000`. Para instalar en iPhone, usa un servidor HTTPS; la dirección local HTTP del PC no basta para un service worker.
