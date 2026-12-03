// L'interface : écrans (chargement, menu, pause, réglages, fin), HUD, et les
// réglages gardés sur cet appareil. Le stockage peut être refusé (navigation
// privée, page intégrée) : le jeu marche alors avec les valeurs par défaut.

const KEY = 'game-settings-v1';
export const DEFAULTS = { quality: 'high', sensitivity: 1, volume: 0.8, invert: false };

export function loadSettings() {
  const isPhone = matchMedia('(pointer: coarse)').matches;
  const base = { ...DEFAULTS, quality: isPhone ? 'medium' : 'high' };
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return base; }
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* stockage refusé : rien à faire */ } }

const $ = (id) => document.getElementById(id);
const SCREENS = ['loading', 'menu', 'pause', 'settings', 'end'];

export function createUi(settings, handlers) {
  let back = 'menu';
  function show(name) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name); $('hud').classList.toggle('hidden', name !== null); $('touch').classList.toggle('hidden', name !== null); }
  $('play').onclick = handlers.play; $('resume').onclick = handlers.resume; $('restart').onclick = handlers.restart; $('again').onclick = handlers.restart;
  document.querySelectorAll('[data-open="settings"]').forEach((b) => (b.onclick = () => { back = $('pause').classList.contains('hidden') ? 'menu' : 'pause'; show('settings'); }));
  $('settings-back').onclick = () => show(back);
  $('quality').value = settings.quality; $('sensitivity').value = settings.sensitivity; $('volume').value = settings.volume; $('invert').checked = settings.invert;
  $('quality').onchange = (e) => { settings.quality = e.target.value; saveSettings(settings); handlers.quality(settings.quality); };
  $('sensitivity').oninput = (e) => { settings.sensitivity = +e.target.value; saveSettings(settings); };
  $('volume').oninput = (e) => { settings.volume = +e.target.value; saveSettings(settings); handlers.volume(settings.volume); };
  $('invert').onchange = (e) => { settings.invert = e.target.checked; saveSettings(settings); };
  if (document.body.classList.contains('touch')) $('keys-help').textContent = 'Joystick à gauche pour marcher, poussé à fond pour courir · Glisser à droite pour tourner la caméra';

  let toastT = 0;
  return {
    show,
    progress(p, text) { $('load-bar').style.width = `${Math.round(p * 100)}%`; if (text) $('load-text').textContent = text; },
    end(win, text) { $('end-title').textContent = win ? 'Tous à l’abri' : 'La nuit est tombée'; $('end-text').textContent = text; show('end'); },
    found(n, total) { $('found').textContent = `${n} / ${total}`; },
    clock(seconds) { const s = Math.max(0, Math.ceil(seconds)); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('clock').classList.toggle('late', s <= 20); },
    toast(text, seconds = 2) { $('toast').textContent = text; $('toast').classList.add('on'); toastT = seconds; },
    update(dt) { if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); } },
  };
}
