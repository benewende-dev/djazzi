// Les commandes : clavier AZERTY et QWERTY (ZQSD, WASD et flèches par le code
// physique de la touche), souris verrouillée pour tourner la caméra, et sur
// téléphone un joystick à gauche et un glisser à droite. Une manette standard
// marche aussi. Le jeu ne lit que l'état renvoyé par `poll`.

export function createInput(canvas, settings) {
  const keys = new Set();
  const look = { x: 0, y: 0 };
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('touch');
  let pauseOnce = false;

  addEventListener('keydown', (e) => { if (e.repeat) return; keys.add(e.code); if (e.code === 'Escape' || e.code === 'KeyP') pauseOnce = true; });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  // KeyW est la touche physique « Z » d'un clavier AZERTY : un seul jeu de codes suffit.
  const axis = (neg, pos) => (pos.some((k) => keys.has(k)) ? 1 : 0) - (neg.some((k) => keys.has(k)) ? 1 : 0);

  canvas.addEventListener('mousedown', () => { if (!isTouch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { look.x += e.movementX; look.y += e.movementY; } });

  const touch = { stickId: null, sx: 0, sy: 0, lookId: null, lx: 0, ly: 0 };
  const stick = document.getElementById('stick'), knob = stick?.querySelector('i');
  const R = 50;
  function stickMove(t) {
    const r = stick.getBoundingClientRect();
    let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    touch.sx = dx / R; touch.sy = dy / R; knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  stick?.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; touch.stickId = t.identifier; stickMove(t); }, { passive: false });
  canvas.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) if (touch.lookId === null && t.clientX > innerWidth * 0.4) { touch.lookId = t.identifier; touch.lx = t.clientX; touch.ly = t.clientY; } }, { passive: true });
  addEventListener('touchmove', (e) => { for (const t of e.changedTouches) {
    if (t.identifier === touch.stickId) stickMove(t);
    if (t.identifier === touch.lookId) { look.x += (t.clientX - touch.lx) * 2.2; look.y += (t.clientY - touch.ly) * 2.2; touch.lx = t.clientX; touch.ly = t.clientY; } } }, { passive: true });
  const end = (e) => { for (const t of e.changedTouches) {
    if (t.identifier === touch.stickId) { touch.stickId = null; touch.sx = touch.sy = 0; if (knob) knob.style.transform = ''; }
    if (t.identifier === touch.lookId) touch.lookId = null; } };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  document.getElementById('pause-btn')?.addEventListener('click', () => { pauseOnce = true; });

  let padPause = false;
  function pad() {
    const gp = navigator.getGamepads?.().find((g) => g && g.mapping === 'standard'); if (!gp) return null;
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    return { mx: dz(gp.axes[0]), my: dz(gp.axes[1]), lx: dz(gp.axes[2]), ly: dz(gp.axes[3]), run: gp.buttons[10]?.pressed || gp.buttons[7]?.pressed, pause: gp.buttons[9]?.pressed };
  }

  /** Lu une fois par image. */
  function poll(dt) {
    const p = pad();
    let mx = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + touch.sx + (p?.mx ?? 0);
    let my = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) - touch.sy - (p?.my ?? 0);
    const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
    if (p) { look.x += p.lx * 900 * dt; look.y += p.ly * 600 * dt; }
    const sens = settings.sensitivity * 0.0022;
    const out = {
      move: { x: mx, y: my },
      look: { x: look.x * sens, y: look.y * sens * (settings.invert ? -1 : 1) },
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || !!p?.run || Math.hypot(touch.sx, touch.sy) > 0.95,
      pause: pauseOnce || (!!p?.pause && !padPause),
    };
    look.x = look.y = 0; pauseOnce = false; padPause = !!p?.pause;
    return out;
  }
  return { poll, isTouch, release: () => { keys.clear(); document.exitPointerLock?.(); } };
}
