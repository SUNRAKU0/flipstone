// Keyboard and mouse. Movement keys are held state, while the one-shot presses (flip,
// restart, hotbar picks) are queued so a frame never loses a tap. Mouse look only turns the
// camera while the pointer is locked to the canvas; left click mines and right click places.

export const SENSITIVITY = 0.0022;

export function createInput(canvas) {
  const down = new Set();
  const actions = [];
  const buttons = { left: false, right: false };
  let lookX = 0;
  let lookY = 0;

  const push = (action) => actions.push(action);

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (event.code === 'Space') event.preventDefault();
      return;
    }
    const code = event.code;
    if (code === 'Space' || code.startsWith('Arrow')) event.preventDefault();
    if (/^Digit[1-6]$/.test(code)) push({ type: 'slot', index: Number(code.slice(5)) - 1 });
    else if (code === 'KeyG') push({ type: 'flip' });
    else if (code === 'KeyR') push({ type: 'restart' });
    else if (code === 'KeyF') push({ type: 'flip' });
    down.add(code);
  });

  window.addEventListener('keyup', (event) => down.delete(event.code));
  window.addEventListener('blur', () => {
    down.clear();
    buttons.left = false;
    buttons.right = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 0) {
      buttons.left = true;
      push({ type: 'mine' });
    } else if (event.button === 2) {
      buttons.right = true;
      push({ type: 'place' });
    } else {
      return;
    }
    event.preventDefault();
    if (document.pointerLockElement !== canvas) {
      const request = canvas.requestPointerLock();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    }
  });

  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) buttons.left = false;
    if (event.button === 2) buttons.right = false;
  });

  window.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== canvas) return;
    lookX += event.movementX || 0;
    lookY += event.movementY || 0;
  });

  window.addEventListener('wheel', (event) => {
    if (document.pointerLockElement !== canvas) return;
    push({ type: 'slotStep', direction: Math.sign(event.deltaY) });
  }, { passive: true });

  window.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas) buttons.left = false;
  });

  return {
    buttons,
    isLocked() {
      return document.pointerLockElement === canvas;
    },
    requestLock() {
      if (document.pointerLockElement === canvas) return;
      const request = canvas.requestPointerLock();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    },
    /** Walk intent from the held keys, as forward/right in -1..1. */
    movement() {
      const forward = (down.has('KeyW') || down.has('ArrowUp') ? 1 : 0) - (down.has('KeyS') || down.has('ArrowDown') ? 1 : 0);
      const right = (down.has('KeyD') || down.has('ArrowRight') ? 1 : 0) - (down.has('KeyA') || down.has('ArrowLeft') ? 1 : 0);
      return { forward, right, jump: down.has('Space') };
    },
    /** Whole-key press state, for the verification harness and shake-off checks. */
    isDown(code) {
      return down.has(code);
    },
    takeActions() {
      return actions.splice(0, actions.length);
    },
    takeLook() {
      const look = { x: lookX, y: lookY };
      lookX = 0;
      lookY = 0;
      return look;
    },
  };
}
