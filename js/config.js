// Constantes de producto y de sensación. Todo lo que se ajusta "a mano" vive aquí.

export const LIMIT = 20;          // máximo de tareas
export const MAX_ZOOM = 3;        // zoom en el que las 20 tareas son legibles
export const FULL_SIZE = 24;      // px de la primera tarea
export const TINY_SIZE = 12;      // por debajo, una tarea no se acciona: tocarla hace zoom
export const REVEAL_SIZE = 14;    // tamaño al que se acerca una tarea para mostrarla

// La tarea crece a tamaño completo mientras se edita. `false` la edita en su tamaño.
export const GROW_WHILE_EDITING = true;

export const TOUCH = {
  slop: 8,              // px que el dedo puede moverse y seguir siendo un toque
  longPressMs: 350,     // pulsación larga que levanta una tarea
  suppressClickMs: 400, // tras un gesto, se ignora el click que el navegador sintetiza
};

export const ZOOM = {
  perPixel: 0.005,        // zoom por px de arrastre con el dedo
  perWheelPixel: 0.00145, // zoom por px de rueda
  wheelMaxStep: 90,       // tope por evento de rueda, en px
  easeMs: 84,             // constante de tiempo del suavizado (rueda y zoom automático)
  friction: 0.994,        // velocidad que se conserva por ms al soltar (inercia del zoom)
  scrollFriction: 0.998,  // ídem para el scroll de la página
  minVelocity: 0.02,      // px/ms; por debajo la inercia se detiene
  pinchGain: 1.25,
  wheelGestureGapMs: 180, // pausa que separa un gesto de rueda del siguiente
};

// Efecto liga al pasarse de un límite.
export const RUBBER = {
  gain: 0.55,       // fracción del exceso que se muestra
  range: 200,       // px; cuanto mayor, más tarda en endurecerse
  frequency: 0.014, // rad/ms del resorte de regreso (amortiguado crítico)
  maxImpact: 2,     // px/ms; tope de velocidad al chocar con el límite
};

export const REORDER = {
  edge: 64,       // px desde el borde de la pantalla donde empieza el auto-scroll
  edgeSpeed: 1/6, // px de scroll por px dentro de esa franja, por cuadro
  settleMs: 400,  // duración del asentado al soltar
};

export const COMPLETE_DELAY_MS = 140; // el círculo se rellena antes de cerrar la fila
