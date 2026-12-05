// Gestos táctiles. Un solo árbitro decide qué es cada contacto:
//
//   toque           → no interviene: el navegador entrega su click normal
//   deslizar        → zoom en modo enfoque; con el zoom al máximo, o fuera del
//                     modo enfoque, es el scroll nativo y aquí no se toca
//   dos dedos       → pellizco de zoom
//   pulsación larga → levantar una tarea para reordenarla
//
// El mouse no pasa por aquí: usa rueda (js/zoom.js) y agarradera (js/reorder.js).

import { TOUCH } from './config.js';
import { state } from './store.js';
import { holdTravel, travelBy, releaseTravel, startPinch, pinchTo, pageScrollsNatively } from './zoom.js';
import { isReordering, beginReorder, moveReorder, endReorder } from './reorder.js';

const VELOCITY_WINDOW_MS = 100; // tramo final del gesto con el que se mide la velocidad
const STALE_MS = 80;            // si el dedo se detuvo este tiempo, suelta sin impulso

const page = document.scrollingElement;
const touches = new Map(); // pointerId → { x, y }
let gesture = null;        // { kind: 'pending' | 'travel' | 'pinch' | 'reorder' | 'ignored', … }
let suppressClicksUntil = 0;
let touchStartY = 0;       // dónde empezó el toque en curso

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
  // El scroll nativo se frena solo en dos casos: mientras se arrastra una
  // tarea, y cuando la página ya está arriba y el dedo tira hacia abajo. Ese
  // tirón nunca es del navegador (que lo usaría para "tirar para recargar"):
  // en modo enfoque aleja el zoom y fuera de él no hace nada.
  addEventListener('touchstart', event => {
    if (event.touches.length === 1) touchStartY = event.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchmove', event => {
    if (event.cancelable && (isReordering() || pullsDownAtTop(event))) event.preventDefault();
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

  // Horizontal, o le toca al scroll nativo: la app no interviene.
  if (Math.abs(dx) > Math.abs(dy) || pageScrollsNatively(dy < 0)) {
    if (state.focus) releaseTravel();
    gesture = { kind: 'ignored' };
    return;
  }
  gesture = { kind: 'travel', lastY: event.clientY, samples: [] };
}

/** Un solo dedo tira hacia abajo con la página ya en su tope superior. */
function pullsDownAtTop(event) {
  if (event.touches.length !== 1 || event.target.closest('input')) return false;
  return event.touches[0].clientY > touchStartY && page.scrollTop <= 0;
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
