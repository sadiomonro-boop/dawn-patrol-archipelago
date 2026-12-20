// Pilot input: keyboard stick and throttle, mouse steering, one-shot keys.
// Mouse position relative to screen centre acts as a gentle stick, so the
// game flies with keyboard alone, mouse alone, or both hands at once.

export function freshInput() {
  return {
    keys: new Set(),
    mouseX: 0,            // -1..1 from centre
    mouseY: 0,
    mouseActive: false,
    pressed: new Set()    // one-shot actions consumed by main.js each frame
  };
}

const ONE_SHOT = {
  Space: 'drop', KeyB: 'drop',
  KeyC: 'camera', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute',
  Enter: 'confirm'
};

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat && ONE_SHOT[e.code]) input.pressed.add(ONE_SHOT[e.code]);
    input.keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
    input.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
    input.mouseActive = true;
  });
  canvas.addEventListener('mouseleave', () => { input.mouseActive = false; });
  canvas.addEventListener('mousedown', () => input.pressed.add('confirm'));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.pressed.add(e.deltaY < 0 ? 'throttle-up' : 'throttle-down');
  }, { passive: false });
}

// Merge devices into the -1..1 control triple the flight model consumes.
// Keyboard wins when touched; the mouse stick has a dead zone at centre so
// reaching for the throttle keys never wanders the nose.
export function readControls(input) {
  const k = input.keys;
  let pitch = 0, bank = 0, throttleDelta = 0;
  if (k.has('KeyW') || k.has('ArrowUp')) pitch -= 1;    // push: nose down
  if (k.has('KeyS') || k.has('ArrowDown')) pitch += 1;  // pull: nose up
  if (k.has('KeyA') || k.has('ArrowLeft')) bank -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) bank += 1;
  if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal')) throttleDelta += 1;
  if (k.has('ControlLeft') || k.has('ControlRight') || k.has('Minus')) throttleDelta -= 1;

  // Gamepad left stick flies, right trigger throttles, when one is present.
  const pad = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (pad && pitch === 0 && bank === 0) {
    const gx = pad.axes[0] || 0, gy = pad.axes[1] || 0;
    if (Math.abs(gx) > 0.14) bank = gx;
    if (Math.abs(gy) > 0.14) pitch = -gy;
    if (pad.buttons[7] && pad.buttons[7].pressed) throttleDelta += 1;
    if (pad.buttons[6] && pad.buttons[6].pressed) throttleDelta -= 1;
  }

  if (pitch === 0 && bank === 0 && input.mouseActive) {
    const dead = 0.09;
    const mx = Math.abs(input.mouseX) < dead ? 0 : input.mouseX;
    const my = Math.abs(input.mouseY) < dead ? 0 : input.mouseY;
    bank = Math.max(-1, Math.min(1, mx * 1.25));
    pitch = Math.max(-1, Math.min(1, -my * 1.15));
  }
  return { pitch, bank, throttleDelta };
}

export function takePressed(input, action) {
  if (!input.pressed.has(action)) return false;
  input.pressed.delete(action);
  return true;
}
