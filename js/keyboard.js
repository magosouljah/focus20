// Teclado en pantalla. Dos formas de cerrarlo:
//  · La palomita, que aparece en la barra superior mientras se escribe.
//  · Un toque fuera del campo, salvo sobre otra tarea (eso pasa a editarla).

import { TOUCH } from './config.js';

const button = document.getElementById('keyboardDone');
const touchScreen = matchMedia('(hover: none)');

// Un toque aquí no cierra el teclado: sigue en el campo o lo maneja el botón.
const KEEPS_KEYBOARD = 'input, .tasktext, .add, #keyboardDone';

const activeField = () => (document.activeElement?.matches('input') ? document.activeElement : null);

/** `onDone(campo)` se llama al tocar la palomita, antes de cerrar el teclado. */
export function initKeyboard(onDone) {
  const update = () => { button.hidden = !(activeField() && touchScreen.matches); };
  // En captura: un campo de edición se retira del DOM en su propio `blur`,
  // y desde ahí el evento ya no llegaría hasta la ventana.
  addEventListener('focus', update, true);
  addEventListener('blur', () => setTimeout(update), true); // el foco puede pasar a otro campo

  // Pulsar la palomita no debe quitarle el foco al campo antes de su click.
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    const field = activeField();
    if (!field) return;
    onDone(field);
    field.blur();
  });

  closeOnTapOutside();
}

/** iOS no quita el foco al tocar una zona vacía; aquí se hace a mano. */
function closeOnTapOutside() {
  let start = null;
  addEventListener('pointerdown', event => {
    start = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  });
  addEventListener('pointerup', event => {
    const isTap = start
      && Math.hypot(event.clientX - start.x, event.clientY - start.y) < TOUCH.slop
      && event.timeStamp - start.time < TOUCH.longPressMs;
    start = null;
    if (isTap && !event.target.closest(KEEPS_KEYBOARD)) activeField()?.blur();
  });
}
