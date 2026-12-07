// Keyboard state. The game reads `held` every sim step and drains `pressed` for menus.
const MAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'drift', ShiftLeft: 'boost', ShiftRight: 'boost',
  Enter: 'ok', NumpadEnter: 'ok', KeyR: 'restart', Escape: 'pause', KeyP: 'pause', KeyM: 'mute',
};
export const held = { up: false, down: false, left: false, right: false, drift: false, boost: false };
export const pressed = [];
let anyKeyCb = null;
export function onFirstInput(cb) { anyKeyCb = cb; }

window.addEventListener('keydown', (e) => {
  const k = MAP[e.code];
  if (anyKeyCb) { const cb = anyKeyCb; anyKeyCb = null; cb(); }
  if (!k) return;
  e.preventDefault();
  if (k in held) held[k] = true;
  if (!e.repeat) pressed.push(k);
});
window.addEventListener('keyup', (e) => {
  const k = MAP[e.code];
  if (k && k in held) held[k] = false;
});
window.addEventListener('blur', () => { for (const k in held) held[k] = false; });
window.addEventListener('pointerdown', () => { if (anyKeyCb) { const cb = anyKeyCb; anyKeyCb = null; cb(); } });

// Digital keys eased into an analogue steering value, once per sim step.
let steer = 0;
export function readPlayer(input, dt) {
  const target = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  const rate = target === 0 ? 7 : (Math.sign(target) !== Math.sign(steer) && steer !== 0 ? 11 : 5.5);
  steer += Math.max(-rate * dt, Math.min(rate * dt, target - steer));
  input.steer = steer;
  input.throttle = held.up ? 1 : 0;
  input.brake = held.down ? 1 : 0;
  input.drift = held.drift;
  input.boost = held.boost;
}
export function resetSteer() { steer = 0; }
