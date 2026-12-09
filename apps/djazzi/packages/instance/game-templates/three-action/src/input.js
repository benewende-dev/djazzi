// Les commandes : clavier AZERTY et QWERTY (ZQSD, WASD et flèches par le code
// physique de la touche), souris verrouillée, et sur téléphone un joystick, un
// glisser pour viser et trois boutons. Le jeu ne lit que l'état ci-dessous.

export function createInput(canvas, settings) {
  const state = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, fire: false, jump: false, sprint: false, reload: false, view: false, pause: false, aim: false };
  const keys = new Set();
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('touch');

  const pressedOnce = { jump: false, reload: false, view: false, pause: false };
  addEventListener('keydown', (e) => {
    if (e.repeat) return; keys.add(e.code);
    if (e.code === 'Space') pressedOnce.jump = true;
    if (e.code === 'KeyR') pressedOnce.reload = true;
    if (e.code === 'KeyV') pressedOnce.view = true;
    if (e.code === 'Escape' || e.code === 'KeyP') pressedOnce.pause = true;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // KeyW est la touche physique « Z » d'un clavier AZERTY : un seul jeu de codes suffit.
  const axis = (neg, pos) => (pos.some((k) => keys.has(k)) ? 1 : 0) - (neg.some((k) => keys.has(k)) ? 1 : 0);

  let mouseDown = false, rightDown = false;
  canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouseDown = true; if (e.button === 2) rightDown = true; if (!isTouch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) rightDown = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { state.look.x += e.movementX; state.look.y += e.movementY; } });

  // Tactile : la moitié gauche porte le joystick, la droite vise en glissant.
  const touch = { stickId: null, stickX: 0, stickY: 0, lookId: null, lx: 0, ly: 0, fire: false };
  const stick = document.getElementById('stick'), knob = stick?.querySelector('i');
  const stickR = 50;
  function stickMove(t) {
    const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = t.clientX - cx, dy = t.clientY - cy; const d = Math.hypot(dx, dy); if (d > stickR) { dx *= stickR / d; dy *= stickR / d; }
    touch.stickX = dx / stickR; touch.stickY = dy / stickR; knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  stick?.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; touch.stickId = t.identifier; stickMove(t); }, { passive: false });
  canvas.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) if (touch.lookId === null && t.clientX > innerWidth * 0.4) { touch.lookId = t.identifier; touch.lx = t.clientX; touch.ly = t.clientY; } }, { passive: true });
  addEventListener('touchmove', (e) => { for (const t of e.changedTouches) {
    if (t.identifier === touch.stickId) stickMove(t);
    if (t.identifier === touch.lookId) { state.look.x += (t.clientX - touch.lx) * 2.2; state.look.y += (t.clientY - touch.ly) * 2.2; touch.lx = t.clientX; touch.ly = t.clientY; } } }, { passive: true });
  const end = (e) => { for (const t of e.changedTouches) {
    if (t.identifier === touch.stickId) { touch.stickId = null; touch.stickX = touch.stickY = 0; if (knob) knob.style.transform = ''; }
    if (t.identifier === touch.lookId) touch.lookId = null; } };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  const hold = (id, on, off) => { const b = document.getElementById(id); if (!b) return; b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); }, { passive: false }); b.addEventListener('touchend', (e) => { e.preventDefault(); off?.(); }); };
  hold('t-fire', () => { touch.fire = true; }, () => { touch.fire = false; });
  hold('t-jump', () => { pressedOnce.jump = true; });
  hold('t-reload', () => { pressedOnce.reload = true; });
  document.getElementById('pause-btn')?.addEventListener('click', () => { pressedOnce.pause = true; });

  // Une manette branchée marche aussi (disposition standard).
  function pad() {
    const gp = navigator.getGamepads?.().find((g) => g && g.mapping === 'standard'); if (!gp) return null;
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    return { mx: dz(gp.axes[0]), my: dz(gp.axes[1]), lx: dz(gp.axes[2]), ly: dz(gp.axes[3]), fire: gp.buttons[7]?.pressed, aim: gp.buttons[6]?.pressed, jump: gp.buttons[0]?.pressed, reload: gp.buttons[2]?.pressed, sprint: gp.buttons[10]?.pressed, pause: gp.buttons[9]?.pressed };
  }
  let padPrev = {};

  /** Lu une fois par image : renvoie l'état et remet à zéro les appuis uniques. */
  function poll(dt) {
    const p = pad();
    state.move.x = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + touch.stickX + (p?.mx ?? 0);
    state.move.y = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) - touch.stickY - (p?.my ?? 0);
    const len = Math.hypot(state.move.x, state.move.y); if (len > 1) { state.move.x /= len; state.move.y /= len; }
    if (p) { state.look.x += p.lx * 900 * dt; state.look.y += p.ly * 600 * dt; }
    const sens = settings.sensitivity * 0.0022;
    const look = { x: state.look.x * sens, y: state.look.y * sens * (settings.invert ? -1 : 1) };
    state.look.x = state.look.y = 0;
    const out = {
      move: { ...state.move }, look,
      fire: mouseDown || touch.fire || !!p?.fire,
      aim: rightDown || !!p?.aim,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || !!p?.sprint || Math.hypot(touch.stickX, touch.stickY) > 0.95,
      jump: pressedOnce.jump || (!!p?.jump && !padPrev.jump),
      reload: pressedOnce.reload || (!!p?.reload && !padPrev.reload),
      view: pressedOnce.view,
      pause: pressedOnce.pause || (!!p?.pause && !padPrev.pause),
    };
    pressedOnce.jump = pressedOnce.reload = pressedOnce.view = pressedOnce.pause = false; padPrev = p ?? {};
    return out;
  }
  return { poll, isTouch, release: () => { mouseDown = rightDown = false; touch.fire = false; keys.clear(); document.exitPointerLock?.(); } };
}
