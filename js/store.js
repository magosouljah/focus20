// Estado de la app y su persistencia en localStorage.
// La clave y la forma de los datos no cambian: las tareas existentes se conservan.

import { LIMIT, MAX_ZOOM } from './config.js';

const KEY = 'focus-day-20-v2';

/** @type {{tasks: {id: string, text: string}[], focus: boolean, zoom: number}} */
export const state = { tasks: [], focus: true, zoom: 0 };

/** `false` cuando el navegador no permite leer o escribir localStorage. */
export let persistent = true;

const isTask = t => t && typeof t.id === 'string' && typeof t.text === 'string';
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved) return;
    if (Array.isArray(saved.tasks)) state.tasks = saved.tasks.filter(isTask).slice(0, LIMIT);
    state.focus = saved.focus !== false;
    state.zoom = Number.isFinite(saved.zoom) ? clamp(saved.zoom, 0, MAX_ZOOM) : 0;
  } catch {
    persistent = false;
  }
}

/** Guarda el estado. Devuelve `false` si no se pudo. */
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    persistent = false;
  }
  return persistent;
}

export function newId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
}

export const indexOfTask = id => state.tasks.findIndex(t => t.id === id);

/** Mueve una tarea a otra posición dentro de la lista. */
export function moveTask(from, to) {
  const [task] = state.tasks.splice(from, 1);
  state.tasks.splice(to, 0, task);
}
