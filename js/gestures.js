// Gestos táctiles. Un solo árbitro decide qué es cada contacto:
//
//   toque           → no interviene: el navegador entrega su click normal
//   deslizar        → recorrido de zoom/scroll (solo en modo enfoque)
//   dos dedos       → pellizco de zoom
//   pulsación larga → levantar una tarea para reordenarla
//
// El mouse no pasa por aquí: usa rueda (js/zoom.js) y agarradera (js/reorder.js).

import { TOUCH } from './config.js';
import { state } from './store.js';
import { listEl } from './list.js';
import { holdTravel, travelBy, releaseTravel, startPinch, pinchTo } from './zoom.js';
import { isReordering, beginReorder, moveReorder, endReorder } from './reorder.js';

const VELOCITY_WINDOW_MS = 100; // tramo final del gesto con el que se mide la velocidad
const STALE_MS = 80;            // si el dedo se detuvo este tiempo, suelta sin impulso

const touches = new Map(); // pointerId → { x, y }
let gesture = null;        // { kind: 'pending' | 'travel' | 'pinch' | 'reorder' | 'ignored', … }
let suppressClicksUntil = 0;

export function initGestures() {
  addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  // Tras un gesto, el click que sintetiza el navegador no debe accionar nada.
  addEventListener('click', event => {
    if (performance.now() < suppressClicksUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, { capture: true });
  // Mientras se arrastra una tarea la página no debe desplazarse por su cuenta.
  listEl.addEventListener('touchmove', event => {
    if (isReordering() && event.cancelable) event.preventDefault();
  }, { passive: false });
  // Android abre un menú contextual con la pulsación larga.
  addEventListener('contextmenu', event => {
    if (!event.target.closest('input')) event.preventDefault();
  });
}

const suppressClicks = () => { suppressClicksUntil = performance.now() + TOUCH.suppressClickMs; };

function onDown(event) {
  if (event.pointerType !== 'touch') return;
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });

  if (touches.size === 2 && gesture?.kind !== 'reorder') return beginPinch();
  if (touches.size !== 1) return;
  if (event.target.closest('input')) { gesture = { kind: 'ignored' }; return; }

  // Tocar una lista en movimiento la detiene; ese toque no acciona nada.
  const caught = state.focus && holdTravel();
  const row = liftableRow(event.target);
  gesture = {
    kind: 'pending',
    caught,
    startX: event.clientX,
    startY: event.clientY,
    longPress: row && setTimeout(() => lift(row), TOUCH.longPressMs),
  };
}

function onMove(event) {
  const touch = touches.get(event.pointerId);
  if (!touch || !gesture) return;
  touch.x = event.clientX;
  touch.y = event.clientY;

  switch (gesture.kind) {
    case 'pending': return decide(event);
    case 'travel': return travel(event);
    case 'pinch': return pinchTo(fingerSpread() / gesture.spread);
    case 'reorder': return moveReorder(event.clientY);
  }
}

function onUp(event) {
  if (!touches.delete(event.pointerId) || !gesture) return;
  clearTimeout(gesture.longPress);

  switch (gesture.kind) {
    case 'pending':
      if (state.focus) releaseTravel();
      if (gesture.caught) suppressClicks();
      break;
    case 'travel':
      releaseTravel(releaseVelocity(event.timeStamp));
      suppressClicks();
      break;
    case 'pinch':
      releaseTravel();
      suppressClicks();
      break;
    case 'reorder':
      endReorder();
      suppressClicks();
      break;
  }
  // Si queda un dedo en pantalla, se ignora hasta que también se levante.
  gesture = touches.size ? { kind: 'ignored' } : null;
}

// --- Decidir qué gesto es ----------------------------------------------------

/** El dedo salió del margen de toque: deja de ser un tap. */
function decide(event) {
  const dx = event.clientX - gesture.startX;
  const dy = event.clientY - gesture.startY;
  if (Math.hypot(dx, dy) < TOUCH.slop) return;
  clearTimeout(gesture.longPress);

  // Fuera del modo enfoque el scroll es el nativo del navegador.
  if (!state.focus || Math.abs(dx) > Math.abs(dy)) {
    if (state.focus) releaseTravel();
    gesture = { kind: 'ignored' };
    return;
  }
  gesture = { kind: 'travel', lastY: event.clientY, samples: [] };
}

function liftableRow(target) {
  const row = target.closest('.task');
  return row && !row.matches('.tiny, .editing, .leaving, .done') ? row : null;
}

function lift(row) {
  if (gesture?.kind !== 'pending' || !row.isConnected) return;
  if (state.focus) releaseTravel();
  const [touch] = touches.values();
  gesture = { kind: 'reorder' };
  beginReorder(row, touch.y);
}

// --- Recorrido ---------------------------------------------------------------

function travel(event) {
  // Subir el dedo avanza hacia abajo en la lista.
  travelBy(gesture.lastY - event.clientY);
  gesture.lastY = event.clientY;
  const { samples } = gesture;
  samples.push({ time: event.timeStamp, y: event.clientY });
  // Siempre quedan al menos dos muestras: con una sola no hay velocidad que medir.
  while (samples.length > 2 && samples[0].time < event.timeStamp - VELOCITY_WINDOW_MS) samples.shift();
}

/** Velocidad del dedo al soltar, en px/ms. */
function releaseVelocity(now) {
  const { samples } = gesture;
  const first = samples[0];
  const last = samples.at(-1);
  if (!last || now - last.time > STALE_MS || last.time === first.time) return 0;
  return (first.y - last.y) / (last.time - first.time);
}

// --- Pellizco ----------------------------------------------------------------

function beginPinch() {
  clearTimeout(gesture?.longPress);
  if (!state.focus) { gesture = { kind: 'ignored' }; return; }
  startPinch();
  gesture = { kind: 'pinch', spread: fingerSpread() };
}

function fingerSpread() {
  const [a, b] = [...touches.values()];
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
}
