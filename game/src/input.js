// Keyboard and pointer input. Held keys give a movement direction, sprint and shoot (hold to
// charge); one-shot presses (start, pause, pass) are queued as bit flags, so a press between two
// frames is never lost and never counted twice. Pointer clicks are converted to logical field
// coordinates by the mapper the renderer supplies.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const PASS = new Set(['KeyX', 'KeyK']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(target, toLogical) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let sprint = false;
  let shoot = false;
  let actions = 0;
  let pointer = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (CONFIRM.has(event.code)) {
      shoot = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (SPRINT.has(event.code)) sprint = false;
    else if (CONFIRM.has(event.code)) shoot = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    sprint = false;
    shoot = false;
  });

  target.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    pointer = toLogical(event.clientX, event.clientY);
  });

  return {
    /** The held movement direction, x and y each -1, 0 or 1. */
    direction() {
      return {
        dx: (right ? 1 : 0) - (left ? 1 : 0),
        dy: (down ? 1 : 0) - (up ? 1 : 0),
      };
    },
    isSprinting() {
      return sprint;
    },
    isShooting() {
      return shoot;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest click in logical field coordinates, once per click. */
    takePointer() {
      const taken = pointer;
      pointer = null;
      return taken;
    },
  };
}
