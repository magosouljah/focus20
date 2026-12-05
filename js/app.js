// Punto de entrada: acciones del usuario y conexión entre módulos.

import { LIMIT, GROW_WHILE_EDITING, COMPLETE_DELAY_MS } from './config.js';
import { state, load, save, persistent, newId, indexOfTask, moveTask } from './store.js';
import { zoomToReveal } from './metrics.js';
import { listEl, rowOf, sync, refreshMetrics, renderText, flip, setZooming } from './list.js';
import { startEdit, isEditing } from './edit.js';
import { easeZoomTo, zoomTarget, stopMotion, initWheelZoom } from './zoom.js';
import { initHandleDrag } from './reorder.js';
import { initGestures } from './gestures.js';
import { initKeyboard } from './keyboard.js';

const $ = id => document.getElementById(id);
const form = $('add');
const input = $('newTask');
const notice = $('notice');
const undoButton = $('undo');
const focusButton = $('focus');

/** Última tarea completada, para poder deshacer: { task, index }. */
let lastCompleted = null;

// --- Acciones ----------------------------------------------------------------

function addTask(text) {
  if (!text || state.tasks.length >= LIMIT) return;
  state.tasks.push({ id: newId(), text });
  commit(); // la tarea nueva queda al final, tan pequeña como le toque
}

function completeTask(id) {
  const row = rowOf(id);
  if (!row || row.classList.contains('done')) return;
  row.classList.add('done'); // el círculo se rellena y luego la fila se cierra
  setTimeout(() => {
    const index = indexOfTask(id);
    if (index < 0) return;
    lastCompleted = { task: state.tasks[index], index };
    state.tasks.splice(index, 1);
    commit();
  }, COMPLETE_DELAY_MS);
}

function undoComplete() {
  if (!lastCompleted) return;
  if (state.tasks.length >= LIMIT) return showNotice('Completa una tarea antes de recuperar otra.');
  const { task, index } = lastCompleted;
  lastCompleted = null;
  state.tasks.splice(Math.min(index, state.tasks.length), 0, task);
  commit();
}

function editTask(id) {
  const task = state.tasks[indexOfTask(id)];
  const row = rowOf(id);
  if (!task || !row) return;
  startEdit(task, row, text => {
    if (text) {
      task.text = text;
      persist();
    }
    renderText(row, task);
  });
}

/** Sube (-1) o baja (+1) una tarea con las flechas o con Alt + flechas. */
function shiftTask(id, direction, focusSelector) {
  const from = indexOfTask(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= state.tasks.length) return;
  flip(() => {
    moveTask(from, to);
    sync();
  });
  persist();
  // Mover un nodo en el DOM le quita el foco: se le devuelve.
  const row = rowOf(id);
  const control = row.querySelector(focusSelector);
  (control && !control.disabled ? control : row.querySelector('.tasktext')).focus();
}

/** Acerca el zoom lo justo para que la tarea en `index` se pueda leer y tocar. */
function revealTask(index) {
  if (state.focus) easeZoomTo(Math.max(zoomTarget(), zoomToReveal(index)));
}

function toggleFocusMode() {
  stopMotion();
  setZooming(false);
  state.focus = !state.focus;
  persist();
  refreshMetrics();
  renderChrome();
}

// --- Guardar y pintar --------------------------------------------------------

/** Tras cambiar la lista de tareas: guarda y actualiza la pantalla. */
function commit() {
  persist();
  sync();
  renderChrome();
}

function persist() {
  showNotice(save() ? '' : 'No se pudo guardar localmente. Las tareas se conservan mientras esta página siga abierta.');
}

function showNotice(text) {
  notice.textContent = text;
}

/** Todo lo que rodea a la lista: contador, límite, botones. */
function renderChrome() {
  const count = state.tasks.length;
  const full = count >= LIMIT;
  $('empty').hidden = count !== 0;
  $('count').textContent = `${count} ${count === 1 ? 'tarea pendiente' : 'tareas pendientes'}`;
  input.disabled = full;
  form.querySelector('button').disabled = full;
  input.placeholder = full ? `Límite de ${LIMIT} tareas` : 'Nueva tarea…';

  undoButton.hidden = !lastCompleted;
  const label = state.focus ? 'Desactivar modo de enfoque' : 'Activar modo de enfoque';
  focusButton.setAttribute('aria-pressed', String(state.focus));
  focusButton.setAttribute('aria-label', label);
  focusButton.title = label;
  document.body.classList.toggle('focus-mode', state.focus);
}

// --- Eventos -----------------------------------------------------------------

function addFromInput() {
  addTask(input.value.trim());
  input.value = '';
}

form.addEventListener('submit', event => {
  event.preventDefault();
  addFromInput();
  input.focus(); // el teclado sigue abierto para anotar varias seguidas
});
undoButton.addEventListener('click', undoComplete);
focusButton.addEventListener('click', toggleFocusMode);

listEl.addEventListener('click', event => {
  const row = event.target.closest('.task');
  if (!row || row.classList.contains('leaving')) return;
  const id = row.dataset.id;
  if (row.classList.contains('tiny')) return revealTask(indexOfTask(id));
  if (event.target.closest('.check')) return completeTask(id);
  if (event.target.closest('.tasktext')) return editTask(id);
  const arrow = event.target.closest('.move[data-dir]');
  if (arrow) shiftTask(id, Number(arrow.dataset.dir), `[data-dir="${arrow.dataset.dir}"]`);
});

listEl.addEventListener('keydown', event => {
  if (!event.altKey || isEditing()) return;
  const direction = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
  const row = event.target.closest('.task');
  if (!direction || !row) return;
  event.preventDefault();
  shiftTask(row.dataset.id, direction, '.tasktext');
});

// --- Arranque ----------------------------------------------------------------

load();
document.documentElement.classList.toggle('grow-on-edit', GROW_WHILE_EDITING);
$('date').textContent = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
sync({ animate: false });
renderChrome();
if (!persistent) showNotice('El almacenamiento local no está disponible.');
initWheelZoom();
initHandleDrag();
initGestures();
// La palomita sobre el teclado: agrega lo escrito (o guarda la edición) y lo cierra.
initKeyboard(field => { if (field === input) addFromInput(); });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.warn));
}
