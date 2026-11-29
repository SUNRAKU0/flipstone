// Keyboard and mouse. Movement keys stay held; one-shot presses (flip, restart, help, hotbar
// picks) go through a queue so a frame can never swallow a tap. Mouse look turns the camera only
// while the pointer is locked to the canvas; left click mines and right click places.

export const SENSITIVITY = 0.0022;

export function createInput(canvas) {
  const held = new Set();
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
    else if (code === 'KeyG' || code === 'KeyF') push({ type: 'flip' });
    else if (code === 'KeyR') push({ type: 'restart' });
    else if (code === 'KeyH') push({ type: 'help' });
    else if (code === 'Escape') push({ type: 'closeHelp' });
    held.add(code);
  });

  window.addEventListener('keyup', (event) => held.delete(event.code));

  window.addEventListener('blur', () => {
    held.clear();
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

  window.addEventListener(
    'wheel',
    (event) => {
      if (document.pointerLockElement !== canvas) return;
      push({ type: 'slotStep', direction: Math.sign(event.deltaY) });
    },
    { passive: true },
  );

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
    /** Walk intent from the held keys, as forward/right in -1..1, plus jump. */
    movement() {
      const forward =
        (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const right =
        (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      return { forward, right, jump: held.has('Space') };
    },
    /** Whole-key press state, for the verification harness and windows losing focus. */
    isDown(code) {
      return held.has(code);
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
