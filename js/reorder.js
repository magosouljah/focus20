// Reordenar arrastrando. La tarea levantada conserva su tamaño y sigue al
// puntero; las demás se abren y cambian de tamaño en vivo para mostrar dónde
// va a caer. Cae en la posición más cercana al puntero, y debajo de la última
// tarea visible va al final.
//
// Lo inicia una pulsación larga (js/gestures.js) o la agarradera con el mouse.

import { REORDER } from './config.js';
import { state, save, indexOfTask, moveTask } from './store.js';
import { listEl, orderedRows, sync, refreshMetrics, flip } from './list.js';

const page = document.scrollingElement;

let session = null;  // { row, id, grabOffset, pointerY, frame }
let settling = null; // función que termina el asentado de la última fila soltada

export const isReordering = () => session !== null;

/** Levanta `row`; `pointerY` es la posición vertical del puntero en pantalla. */
export function beginReorder(row, pointerY) {
  settling?.();
  const top = row.getBoundingClientRect().top;
  row.style.setProperty('--slot', row.style.getPropertyValue('--scale'));
  row.classList.add('lifted');
  document.body.classList.add('reordering');
  session = { row, id: row.dataset.id, grabOffset: pointerY - top, pointerY, frame: 0 };
  session.frame = requestAnimationFrame(follow);
}

export function moveReorder(pointerY) {
  if (!session) return;
  session.pointerY = pointerY;
  retarget();
}

/** Suelta la tarea: se asienta con el tamaño de su nueva posición. */
export function endReorder() {
  if (!session) return;
  const { row, frame } = session;
  cancelAnimationFrame(frame);
  session = null;
  document.body.classList.remove('reordering');
  save();

  const optics = row.firstElementChild;
  optics.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1)';
  optics.style.transform = '';
  row.classList.replace('lifted', 'settling');
  refreshMetrics();

  const timer = setTimeout(() => settling?.(), REORDER.settleMs);
  settling = () => {
    clearTimeout(timer);
    settling = null;
    row.classList.remove('settling');
    row.style.removeProperty('--slot');
    optics.style.transition = '';
  };
}

/** Mueve la tarea levantada a la posición que corresponde al puntero. */
function retarget() {
  const { row, id, pointerY } = session;
  const others = orderedRows().filter(other => other !== row);
  const target = others.filter(other => {
    const box = other.getBoundingClientRect();
    return box.top + box.height / 2 < pointerY;
  }).length;
  const from = indexOfTask(id);
  if (target === from) return;

  flip(() => {
    moveTask(from, target);
    listEl.insertBefore(row, others[target] ?? null);
    sync();
  });
}

/** En cada cuadro: mantiene la fila bajo el puntero y hace scroll en los bordes. */
function follow() {
  autoScroll();
  const { row, pointerY, grabOffset } = session;
  const offset = pointerY - grabOffset - row.getBoundingClientRect().top;
  row.firstElementChild.style.transform = `translate3d(0,${offset}px,0)`;
  session.frame = requestAnimationFrame(follow);
}

function autoScroll() {
  const y = session.pointerY;
  const bottomEdge = innerHeight - REORDER.edge;
  const depth = y < REORDER.edge ? y - REORDER.edge : y > bottomEdge ? y - bottomEdge : 0;
  if (!depth) return;
  const before = page.scrollTop;
  page.scrollTop += depth * REORDER.edgeSpeed;
  if (page.scrollTop !== before) retarget();
}

/** Arrastre con mouse desde la agarradera de la fila. */
export function initHandleDrag() {
  listEl.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    const row = event.target.closest('.handle')?.closest('.task');
    if (!row) return;
    event.preventDefault();
    beginReorder(row, event.clientY);

    const onMove = moveEvent => moveReorder(moveEvent.clientY);
    const onEnd = () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onEnd);
      removeEventListener('pointercancel', onEnd);
      endReorder();
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onEnd);
    addEventListener('pointercancel', onEnd);
  });
}
