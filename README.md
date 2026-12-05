# Focus 20

Lista de tareas minimalista. Las tareas pierden tamaño y opacidad según su posición: la primera pesa lo máximo y la número 20 es invisible hasta que haces zoom. Es una PWA sin frameworks, sin backend y sin dependencias; las tareas se guardan en `localStorage` del dispositivo.

Publicada en https://magosouljah.github.io/focus20/

## Cómo se usa

| Acción | Táctil | Mouse / teclado |
|---|---|---|
| Completar | Toque en el círculo | Click en el círculo |
| Editar | Toque en el texto (doble toque selecciona todo) | Click (doble click selecciona todo) |
| Ver más tareas | Deslizar hacia arriba o pellizcar; con el zoom al máximo, un gesto nuevo desplaza la página | Rueda hacia abajo |
| Cerrar el teclado | Palomita de la barra superior o toque fuera del campo | — |
| Reordenar | Pulsación larga y arrastrar | Flechas o agarradera al pasar el mouse; `Alt` + `↑` / `↓` |
| Negritas | `**texto**` | `**texto**` |

Tocar una tarea demasiado pequeña acerca el zoom en lugar de accionarla. El botón de las tres líneas apaga el modo de enfoque: todas las tareas al mismo tamaño; deslizar desplaza la página.

## Estructura

```
index.html            Marcado
styles.css            Estilos
sw.js                 Service worker (offline y actualizaciones)
manifest.webmanifest  Instalación como app
js/
  app.js       Punto de entrada: acciones del usuario y conexión entre módulos
  config.js    Constantes de producto y de sensación (límites, física, tiempos)
  store.js     Estado y persistencia en localStorage
  metrics.js   Tamaño y opacidad de una tarea según posición y zoom
  list.js      La lista en el DOM: filas, sincronización y animaciones
  edit.js      Edición en línea
  zoom.js      Zoom: suavizado, inercia, relevo a scroll, efecto liga, rueda
  reorder.js   Reordenar arrastrando
  gestures.js  Árbitro de gestos táctiles: toque, deslizar, pellizco, pulsación larga
  keyboard.js  Teclado en pantalla: palomita de la barra y cerrar al tocar fuera
```

Para ajustar cómo se siente (fricción de la inercia, duración de la pulsación larga, tamaño mínimo accionable, crecer al editar) basta con `js/config.js`.

## Desarrollo local

```
python -m http.server 8080
```

Abre `http://localhost:8080`. Los módulos ES no cargan desde `file://`, así que hace falta el servidor.

## Publicar

GitHub Pages sirve la rama `main` desde la raíz. El service worker usa "red primero": una app instalada recibe la versión nueva la siguiente vez que se abre con conexión. Si agregas o renombras archivos, actualiza la lista `ASSETS` y sube el número de `CACHE` en `sw.js`.

## iPhone

Abre la URL en Safari y toca Compartir → Añadir a pantalla de inicio. Ábrela una vez con internet para que funcione sin conexión. Las tareas no se sincronizan entre dispositivos.
