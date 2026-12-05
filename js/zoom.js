// Zoom de enfoque: cuánto de la lista se ve a tamaño legible.
//
// Hay dos formas de moverlo:
//  · Suavizado hacia un objetivo: rueda del mouse y zoom automático.
//  · Recorrido directo: el dedo lo mueve sin retraso y, al soltar, sigue por
//    inercia. Lo que sobra al chocar con un límite se muestra como efecto liga.
//
// Zoom y scroll van en dos tiempos. Este módulo solo hace zoom: un gesto, por
// fuerte que sea, termina en el zoom máximo. A partir de ahí la página se
// desplaza con el scroll nativo del sistema (ver `updateTouchMode`), que corre
// fuera de este código y por eso es fluido.

import { MAX_ZOOM, ZOOM, RUBBER } from './config.js';
import { state, save } from './store.js';
import { refreshMetrics, setZooming } from './list.js';

const app = document.getElementById('app');
const page = document.scrollingElement;
const SETTLE_MS = 140;

const clampZoom = zoom => Math.max(0, Math.min(MAX_ZOOM, zoom));

let frame = 0;
let lastTime = 0;
let settleTimer = 0;

let easeTarget = null;     // zoom objetivo del suavizado, o null
let velocity = 0;          // px/ms de inercia; positivo = hacia abajo en la lista
let stretching = false;    // el dedo está sosteniendo la lista pasada de un límite
let overshoot = 0;         // px que el recorrido se pasó de un límite
let overshootVelocity = 0; // px/ms del resorte que lo devuelve
let pinchBase = 0;

// --- Zoom -------------------------------------------------------------------

function setZoom(zoom) {
  state.zoom = clampZoom(zoom);
  setZooming(true);
  refreshMetrics();
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => { setZooming(false); save(); }, SETTLE_MS);
  updateTouchMode();
}

/** Zoom al que se dirige la lista (el actual si está quieta). */
export const zoomTarget = () => easeTarget ?? state.zoom;

/** Lleva el zoom suavemente hasta `zoom`. */
export function easeZoomTo(zoom) {
  velocity = 0;
  easeTarget = clampZoom(zoom);
  run();
}

/** Detiene cualquier movimiento en curso. */
export function stopMotion() {
  easeTarget = null;
  velocity = 0;
}

// --- Zoom o scroll nativo -----------------------------------------------------

/**
 * ¿Le toca al scroll nativo un gesto en esa dirección? Sí cuando ya no queda
 * zoom que recorrer hacia abajo, o cuando la página está desplazada (primero
 * vuelve arriba; otro gesto aleja el zoom). Fuera del modo enfoque, siempre.
 */
export function pageScrollsNatively(goingDown) {
  if (!state.focus || page.scrollTop > 0) return true;
  return goingDown && zoomIsSpent();
}

/** Zoom al máximo y además hay contenido fuera de pantalla que alcanzar. */
function zoomIsSpent() {
  return state.zoom >= MAX_ZOOM && page.scrollHeight > page.clientHeight + 1;
}

/**
 * El navegador solo recibe el gesto vertical (scroll nativo) cuando el zoom
 * está al máximo y la lista no cabe en pantalla; en cualquier otro caso lo
 * recibe la app, así que si todo cabe la página no se mueve. El navegador lo
 * decide al empezar cada toque: el cambio vale a partir del siguiente gesto.
 */
export function updateTouchMode() {
  document.body.classList.toggle('zoom-gesture', state.focus && !zoomIsSpent());
}

// La altura de la lista cambia al agregar, completar o hacer zoom.
new ResizeObserver(updateTouchMode).observe(app);

// --- Recorrido con el dedo ---------------------------------------------------

/** El dedo toca: atrapa el movimiento. Devuelve si la lista se estaba moviendo. */
export function holdTravel() {
  const wasMoving = velocity !== 0 || easeTarget !== null;
  stopMotion();
  // Si quedaba un estirón de un gesto anterior, el resorte lo sigue
  // devolviendo por su cuenta: este gesto no tiene que deshacerlo.
  stretching = false;
  return wasMoving;
}

/** El dedo avanzó `px` (positivo = hacia abajo en la lista). */
export function travelBy(px) {
  if (stretching) px = easeStretch(px);
  const excess = advance(px);
  if (excess) {
    // El dedo empuja más allá de un límite: desde ahora sostiene el estirón.
    stretching = true;
    overshootVelocity = 0;
    overshoot += excess;
  }
  showOvershoot();
}

/** El dedo suelta con `releaseVelocity` px/ms: la inercia continúa el gesto. */
export function releaseTravel(releaseVelocity = 0) {
  velocity = stretching ? 0 : releaseVelocity; // soltar un estirón no da impulso
  stretching = false;
  run();
}

export function startPinch() {
  holdTravel();
  pinchBase = state.zoom;
}

/** `ratio` es la separación actual de los dedos entre la inicial. */
export function pinchTo(ratio) {
  setZoom(pinchBase + Math.log2(ratio) * ZOOM.pinchGain);
}

/** Avanza `px` de recorrido de zoom. Devuelve los px que no cupieron. */
function advance(px) {
  const room = px > 0 ? (MAX_ZOOM - state.zoom) / ZOOM.perPixel : -state.zoom / ZOOM.perPixel;
  const used = px > 0 ? Math.min(px, room) : Math.max(px, room);
  if (used) setZoom(state.zoom + used * ZOOM.perPixel);
  return px - used;
}

/**
 * Mientras el dedo sostiene un estirón, moverlo de regreso primero lo afloja.
 * Devuelve los px que sobran una vez aflojado del todo.
 */
function easeStretch(px) {
  if (Math.sign(px) === Math.sign(overshoot)) return px;
  const eased = Math.sign(px) * Math.min(Math.abs(px), Math.abs(overshoot));
  overshoot += eased;
  if (!overshoot) stretching = false;
  return px - eased;
}

function showOvershoot() {
  const shown = RUBBER.gain * overshoot / (1 + Math.abs(overshoot) / RUBBER.range);
  app.style.transform = Math.abs(shown) < 0.1 ? '' : `translate3d(0,${-shown}px,0)`;
}

// --- Bucle de animación ------------------------------------------------------

function run() {
  if (frame) return;
  lastTime = performance.now();
  frame = requestAnimationFrame(step);
}

function step(now) {
  const dt = Math.min(48, now - lastTime);
  lastTime = now;
  const moving = [stepEase(dt), stepInertia(dt), stepRubber(dt)].some(Boolean);
  frame = moving ? requestAnimationFrame(step) : 0;
}

function stepEase(dt) {
  if (easeTarget === null) return false;
  const remaining = easeTarget - state.zoom;
  if (Math.abs(remaining) < 0.001) {
    setZoom(easeTarget);
    easeTarget = null;
    return false;
  }
  setZoom(state.zoom + remaining * (1 - Math.exp(-dt / ZOOM.easeMs)));
  return true;
}

function stepInertia(dt) {
  if (!velocity) return false;
  const blocked = advance(velocity * dt);
  velocity *= Math.pow(ZOOM.friction, dt);
  if (blocked) {
    // Chocó con un límite: el impulso restante se convierte en rebote.
    overshootVelocity = Math.max(-RUBBER.maxImpact, Math.min(RUBBER.maxImpact, velocity));
    velocity = 0;
  } else if (Math.abs(velocity) < ZOOM.minVelocity) {
    velocity = 0;
  }
  return velocity !== 0;
}

function stepRubber(dt) {
  if (stretching || (!overshoot && !overshootVelocity)) return false;
  const w = RUBBER.frequency;
  overshootVelocity += (-w * w * overshoot - 2 * w * overshootVelocity) * dt;
  overshoot += overshootVelocity * dt;
  const settled = Math.abs(overshoot) < 0.3 && Math.abs(overshootVelocity) < 0.01;
  if (settled) overshoot = overshootVelocity = 0;
  showOvershoot();
  return !settled;
}

// --- Rueda del mouse ---------------------------------------------------------

let wheelScrollsPage = false;
let lastWheelTime = -Infinity;

/**
 * Rueda abajo acerca el zoom. Igual que con el dedo, un gesto de rueda hace
 * zoom o desplaza la página, no las dos cosas: lo decide su primer evento.
 */
export function initWheelZoom() {
  app.addEventListener('wheel', event => {
    if (!state.focus || event.ctrlKey || !event.deltaY || event.target.closest('input')) return;
    const newGesture = event.timeStamp - lastWheelTime > ZOOM.wheelGestureGapMs;
    lastWheelTime = event.timeStamp;
    if (newGesture) {
      wheelScrollsPage = event.deltaY > 0 ? zoomTarget() >= MAX_ZOOM : page.scrollTop > 0;
    }
    if (wheelScrollsPage) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const px = Math.max(-ZOOM.wheelMaxStep, Math.min(ZOOM.wheelMaxStep, event.deltaY * unit));
    easeZoomTo(zoomTarget() + px * ZOOM.perWheelPixel);
  }, { passive: false });
}
