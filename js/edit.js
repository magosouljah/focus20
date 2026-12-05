// Edición en línea: el texto de la tarea se convierte en un campo.
// Un toque entra con el cursor al final; un segundo toque rápido (doble
// toque o doble click) selecciona todo.

const DOUBLE_TAP_MS = 400;

let editing = false;

export const isEditing = () => editing;

/**
 * Edita la tarea de `row`. Al terminar llama `onDone(texto)` con el texto
 * nuevo, o con `null` si se canceló o quedó vacío.
 */
export function startEdit(task, row, onDone) {
  if (editing) return;
  editing = true;

  const input = document.createElement('input');
  input.className = 'edit';
  input.value = task.text;
  input.maxLength = 500;
  input.enterKeyHint = 'done';
  input.setAttribute('aria-label', 'Editar tarea');

  row.classList.add('editing');
  row.querySelector('.tasktext').replaceWith(input);

  const startedAt = performance.now();
  const selectAll = () => input.setSelectionRange(0, input.value.length);

  function finish(commit) {
    if (!editing) return;
    editing = false;
    row.classList.remove('editing');
    const text = input.value.trim();
    onDone(commit && text ? text : null);
  }

  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    finish(event.key === 'Enter');
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', event => {
    if (event.detail >= 2 || performance.now() - startedAt < DOUBLE_TAP_MS) selectAll();
  });

  // Debe ocurrir dentro del mismo toque para que iOS abra el teclado.
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}
