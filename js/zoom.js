// Zoom de enfoque: cuánto de la lista se ve a tamaño legible.
//
// Hay dos formas de moverlo:
//  · Suavizado hacia un objetivo: rueda del mouse y zoom automático.
//  · Recorrido directo: el dedo lo mueve sin retraso y, al soltar, sigue por
//    inercia. El recorrido es un solo gesto continuo: primero zoom y, al
//    llegar al máximo, scroll de la página (y al revés de regreso). Lo que
//    sobra al chocar con un límite se muestra como efecto liga.

import { MAX_ZOOM, ZOOM, RUBBER } from './config.js';
import { state, save } from './store.js';
import { refreshMetrics, setZooming } from './list.js';

const app = document.getElementById('app');
const page = document.scrollingElement;
const SETTLE_MS = 140;

const clampZoom = zoom => Math.max(0, Math.min(MAX_ZOOM, zoom));
const scrollRoomBelow = () => Math.max(0, page.scrollHeight - page.clientHeight - page.scrollTop);

let frame = 0;
let lastTime = 0;
let settleTimer = 0;

let easeTarget = null;     // zoom objetivo del suavizado, o null
let velocity = 0;          // px/ms de inercia; positivo = hacia abajo en la lista
let held = false;          // hay un dedo sosteniendo el recorrido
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

// --- Recorrido con el dedo ---------------------------------------------------

/** El dedo toca: atrapa el movimiento. Devuelve si la lista se estaba moviendo. */
export function holdTravel() {
  const wasMoving = velocity !== 0 || easeTarget !== null;
  stopMotion();
  held = true;
  return wasMoving;
}

/** El dedo avanzó `px` (positivo = hacia abajo en la lista). */
export function travelBy(px) {
  overshoot += advance(px);
  showOvershoot();
}

/** El dedo suelta con `releaseVelocity` px/ms: la inercia continúa el gesto. */
export function releaseTravel(releaseVelocity = 0) {
  held = false;
  velocity = overshoot ? 0 : releaseVelocity;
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

/**
 * Reparte `px` de recorrido: hacia abajo primero zoom y después scroll; hacia
 * arriba primero scroll y después zoom. Devuelve los px que no cupieron.
 */
function advance(px) {
  px = recoverOvershoot(px);
  if (px > 0) {
    px -= zoomBy(Math.min(px, (MAX_ZOOM - state.zoom) / ZOOM.perPixel));
    px -= scrollBy(Math.min(px, scrollRoomBelow()));
  } else if (px < 0) {
    px -= scrollBy(Math.max(px, -page.scrollTop));
    px -= zoomBy(Math.max(px, -state.zoom / ZOOM.perPixel));
  }
  return px;
}

function zoomBy(px) {
  if (px) setZoom(state.zoom + px * ZOOM.perPixel);
  return px;
}

function scrollBy(px) {
  if (px) page.scrollTop += px;
  return px;
}

/** Regresar de un límite primero deshace lo que se había pasado. */
function recoverOvershoot(px) {
  if (!overshoot || Math.sign(px) === Math.sign(overshoot)) return px;
  const recovered = Math.sign(px) * Math.min(Math.abs(px), Math.abs(overshoot));
  overshoot += recovered;
  return px - recovered;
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
  if (held || (!overshoot && !overshootVelocity)) return false;
  const w = RUBBER.frequency;
  overshootVelocity += (-w * w * overshoot - 2 * w * overshootVelocity) * dt;
  overshoot += overshootVelocity * dt;
  const settled = Math.abs(overshoot) < 0.3 && Math.abs(overshootVelocity) < 0.01;
  if (settled) overshoot = overshootVelocity = 0;
  showOvershoot();
  return !settled;
}

// --- Rueda del mouse ---------------------------------------------------------

/** Rueda abajo acerca; al llegar al máximo, la página hace scroll normal. */
export function initWheelZoom() {
  app.addEventListener('wheel', event => {
    if (!state.focus || event.ctrlKey || !event.deltaY || event.target.closest('input')) return;
    const goingDown = event.deltaY > 0;
    const pageScrolls = goingDown ? zoomTarget() >= MAX_ZOOM : page.scrollTop > 0;
    if (pageScrolls) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const px = Math.max(-ZOOM.wheelMaxStep, Math.min(ZOOM.wheelMaxStep, event.deltaY * unit));
    easeZoomTo(zoomTarget() + px * ZOOM.perWheelPixel);
  }, { passive: false });
}
