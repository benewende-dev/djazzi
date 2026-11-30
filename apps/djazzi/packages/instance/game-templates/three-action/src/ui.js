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
  if (document.body.classList.contains('touch')) $('keys-help').textContent = 'Joystick à gauche pour avancer · Glisser à droite pour viser · Tir, Saut et R à droite';

  let hitT = 0, toastT = 0, dmg = 0;
  return {
    show,
    progress(p, text) { $('load-bar').style.width = `${Math.round(p * 100)}%`; if (text) $('load-text').textContent = text; },
    end(win, text) { $('end-title').textContent = win ? 'Mission accomplie' : 'Mission échouée'; $('end-text').textContent = text; show('end'); },
    objective(text) { $('objective').textContent = text; },
    toast(text, seconds = 2) { $('toast').textContent = text; $('toast').classList.add('on'); toastT = seconds; },
    health(h) { $('health-bar').style.width = `${h}%`; },
    ammo(mag, total, reloading) { $('ammo-mag').textContent = reloading ? '…' : mag; $('ammo-total').textContent = `/ ${total}`; },
    hit(kill, head) { const m = $('hitmarker'); m.classList.add('on'); m.classList.toggle('kill', kill); hitT = kill ? 0.3 : 0.12; if (kill) this.toast(head ? 'Tir à la tête' : 'Ennemi neutralisé', 1.2); },
    damage() { dmg = Math.min(1, dmg + 0.35); },
    kills(n, total) { this.objective(n >= total ? 'Zone sécurisée' : `Neutralisez les ennemis · ${n} / ${total}`); },
    update(dt) {
      if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hitmarker').classList.remove('on'); }
      if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
      dmg = Math.max(0, dmg - dt * 0.8); $('damage').style.boxShadow = `inset 0 0 160px rgba(200,0,0,${(dmg * 0.4).toFixed(3)})`;
    },
  };
}
