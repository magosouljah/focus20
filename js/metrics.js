// Tamaño y opacidad de una tarea según su posición y el zoom.
// La primera pesa lo máximo; la número 20 es invisible con zoom 0.

import { LIMIT, MAX_ZOOM, FULL_SIZE, REVEAL_SIZE } from './config.js';
import { state } from './store.js';

const SIZE_CURVE = 3.7;
const OPACITY_CURVE = 3.2;
const FULL = { size: FULL_SIZE, opacity: 1, softness: 0, ring: 1.9 };

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Métricas visuales de la tarea en la posición `index`. */
export function metricsAt(index) {
  if (!state.focus) return FULL;
  const depth = (index / (LIMIT - 1)) / Math.pow(2, state.zoom);
  const base = Math.max(0, 1 - depth);
  const size = FULL_SIZE * Math.pow(base, SIZE_CURVE);
  // Un suavizado leve evita que los trazos finos parpadeen al cruzar la
  // rejilla de píxeles; las tareas de arriba quedan intactas.
  const distant = 1 - smoothstep(2, 10, size);
  const coverage = smoothstep(0.65, 3.2, size);
  return {
    size,
    opacity: Math.pow(base, OPACITY_CURVE) * coverage,
    softness: 0.48 * distant,
    ring: 1.9 + 0.65 * distant,
  };
}

/** Zoom mínimo con el que la tarea en `index` alcanza un tamaño cómodo. */
export function zoomToReveal(index) {
  const depth = index / (LIMIT - 1);
  if (depth === 0) return 0;
  const base = Math.pow(REVEAL_SIZE / FULL_SIZE, 1 / SIZE_CURVE);
  return Math.max(0, Math.min(MAX_ZOOM, Math.log2(depth / (1 - base))));
}
