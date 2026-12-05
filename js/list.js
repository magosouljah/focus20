// La lista en el DOM. Cada tarea conserva su <li> entre cambios, de modo que
// el tamaño y la posición pueden animarse en vez de redibujar todo.

import { FULL_SIZE, TINY_SIZE } from './config.js';
import { state } from './store.js';
import { metricsAt } from './metrics.js';

export const listEl = document.getElementById('tasks');

const LEAVE_MS = 420;
const FLIP_MS = 300;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const CHECK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="ring" cx="12" cy="12" r="10.6" fill="none" stroke="currentColor"/><circle class="dot" cx="12" cy="12" r="5.2" fill="currentColor"/></svg>';
const HANDLE_ICON = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="3" r="1.25"/><circle cx="10.5" cy="3" r="1.25"/><circle cx="5.5" cy="8" r="1.25"/><circle cx="10.5" cy="8" r="1.25"/><circle cx="5.5" cy="13" r="1.25"/><circle cx="10.5" cy="13" r="1.25"/></svg>';
const ROW_TEMPLATE = `
  <div class="task-optics"><div class="task-visual"><button type="button" class="check">${CHECK_ICON}</button></div></div>
  <div class="controls">
    <button type="button" class="move" data-dir="-1" aria-label="Subir tarea" title="Subir tarea">↑</button>
    <button type="button" class="move" data-dir="1" aria-label="Bajar tarea" title="Bajar tarea">↓</button>
    <button type="button" class="move handle" tabindex="-1" aria-label="Arrastrar para reordenar" title="Arrastrar para reordenar">${HANDLE_ICON}</button>
  </div>`;

/** id de tarea → su <li>. */
const rows = new Map();

// El texto puede ocupar varias líneas: la fila toma su alto del contenido real.
const heightObserver = new ResizeObserver(entries => {
  for (const { target, contentRect } of entries) {
    target.closest('.task')?.style.setProperty('--base-height', `${contentRect.height}px`);
  }
});

export const rowOf = id => rows.get(id);

/** Filas en el orden de las tareas. */
export const orderedRows = () => state.tasks.map(task => rows.get(task.id)).filter(Boolean);

/** Sin transiciones mientras el zoom cambia de forma continua. */
export const setZooming = on => listEl.classList.toggle('zooming', on);

// --- Construcción de filas --------------------------------------------------

function createRow(task) {
  const row = document.createElement('li');
  row.className = 'task';
  row.dataset.id = task.id;
  row.innerHTML = ROW_TEMPLATE;
  const visual = row.querySelector('.task-visual');
  visual.append(document.createElement('button'));
  heightObserver.observe(visual);
  renderText(row, task);
  return row;
}

/** Escribe el texto de la tarea; `**así**` se muestra en negritas. */
export function renderText(row, task) {
  const text = document.createElement('button');
  text.type = 'button';
  text.className = 'tasktext';
  text.setAttribute('aria-label', `Editar: ${task.text}`);
  for (const part of task.text.split(/(\*\*[^*]+\*\*)/g)) {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = part.slice(2, -2);
      text.append(strong);
    } else {
      text.append(part);
    }
  }
  row.querySelector('.task-visual').lastElementChild.replaceWith(text);
  row.querySelector('.check').setAttribute('aria-label', `Completar: ${task.text}`);
}

// --- Sincronización con el estado -------------------------------------------

/**
 * Deja el DOM igual que `state.tasks`: crea filas nuevas, reordena las
 * existentes y despide las que ya no están. Con `animate`, las nuevas crecen
 * desde cero y las que salen se cierran.
 */
export function sync({ animate = true } = {}) {
  // Primero se despiden las filas que ya no existen: así conservan su lugar
  // mientras se cierran y las demás no se reordenan a su alrededor.
  const alive = new Set(state.tasks.map(task => task.id));
  for (const [id, row] of rows) {
    if (!alive.has(id)) {
      rows.delete(id);
      dismiss(row, animate);
    }
  }

  const added = [];
  let moved = false;
  let cursor = listEl.firstElementChild;

  for (const task of state.tasks) {
    while (cursor?.classList.contains('leaving')) cursor = cursor.nextElementSibling;
    let row = rows.get(task.id);
    if (!row) {
      row = createRow(task);
      rows.set(task.id, row);
      added.push(row);
    }
    if (row === cursor) {
      cursor = cursor.nextElementSibling;
    } else {
      listEl.insertBefore(row, cursor);
      moved = true;
    }
  }

  if (animate) {
    added.forEach(collapse);
    // Una fila recién insertada o movida no anima desde su valor anterior
    // hasta que el navegador lo ha calculado al menos una vez.
    if (moved) void listEl.offsetHeight;
  }
  refreshMetrics();
}

function collapse(row) {
  row.style.setProperty('--scale', 0);
  row.style.setProperty('--o', 0);
}

function dismiss(row, animate) {
  heightObserver.unobserve(row.querySelector('.task-visual'));
  if (!animate) return row.remove();
  row.classList.add('leaving');
  row.setAttribute('aria-hidden', 'true');
  collapse(row);
  setTimeout(() => row.remove(), LEAVE_MS);
}

/** Recalcula tamaño y opacidad de cada fila según su posición y el zoom. */
export function refreshMetrics() {
  const lastIndex = state.tasks.length - 1;
  state.tasks.forEach((task, index) => {
    const row = rows.get(task.id);
    if (!row) return;
    applyMetrics(row, metricsAt(index));
    row.querySelector('[data-dir="-1"]').disabled = index === 0;
    row.querySelector('[data-dir="1"]').disabled = index === lastIndex;
  });
}

function applyMetrics(row, metrics) {
  const scale = metrics.size / FULL_SIZE;
  // Una fila levantada conserva su aspecto; solo cambia el hueco que ocupa.
  if (row.classList.contains('lifted')) {
    row.style.setProperty('--slot', scale);
    return;
  }
  row.style.setProperty('--scale', scale);
  row.style.setProperty('--o', metrics.opacity);
  row.style.setProperty('--distance-softness', `${metrics.softness}px`);
  row.style.setProperty('--ring-weight', metrics.ring);
  row.classList.toggle('tiny', metrics.size < TINY_SIZE);
  row.setAttribute('aria-hidden', String(metrics.size === 0));
  const tabIndex = metrics.size < 9 ? -1 : 0;
  for (const control of row.querySelectorAll('.check, .tasktext')) control.tabIndex = tabIndex;
}

// --- Animación de cambios de orden ------------------------------------------

/**
 * Ejecuta `mutate` (un cambio de orden) y anima cada fila desde donde estaba
 * hasta donde quedó, en lugar de dejarla saltar.
 */
export function flip(mutate) {
  if (reducedMotion.matches) return mutate();
  const moving = [...listEl.children].filter(row => !row.matches('.lifted, .leaving'));
  const before = new Map(moving.map(row => [row, row.getBoundingClientRect().top]));
  mutate();
  for (const row of moving) {
    const offset = before.get(row) - row.getBoundingClientRect().top;
    if (Math.abs(offset) < 1) continue;
    row.animate(
      [{ transform: `translateY(${offset}px)` }, { transform: 'none' }],
      { duration: FLIP_MS, easing: 'cubic-bezier(.2,.8,.2,1)' },
    );
  }
}
