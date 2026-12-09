import * as THREE from 'three';
import RAPIER from 'rapier';
import { createRenderer } from './render.js';
import { buildWorld, groundHeight, loadSurfaces } from './world.js';
import { createPlayer } from './player.js';
import { loadCharacterKit } from './characters.js';
import { createCombat } from './combat.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createUi, loadSettings } from './ui.js';

// Le lancement et la boucle. La physique avance par pas fixes de 1/60 s,
// le rendu suit l'écran. `?autoplay=1` lance la partie sans clic : c'est ce
// que fait l'essai automatique (game_playtest). `window.__game` donne l'état
// et les images par seconde à ce même essai.

const params = new URLSearchParams(location.search);
const autoplay = params.get('autoplay') === '1';
const settings = loadSettings();
const game = { state: 'loading', fps: 0, frames: 0, kills: 0, version: null };
window.__game = game;

async function boot() {
  const ui = createUi(settings, { play: start, resume, restart: () => { restart(); start(); }, quality: (q) => gfx.setQuality(q), volume: (v) => audio.setVolume(v) });
  ui.show('loading'); ui.progress(0.1, 'Chargement du moteur physique…');
  const cfg = await fetch('./game.json').then((r) => r.json()).catch(() => ({}));
  game.version = cfg.version ?? null;
  const look = cfg.look ?? {};
  await RAPIER.init();
  ui.progress(0.35, 'Construction du terrain…');
  const physics = { world: new RAPIER.World({ x: 0, y: -9.81, z: 0 }) };
  const canvas = document.getElementById('game');
  var gfx = createRenderer(canvas, look);
  gfx.setQuality(settings.quality);
  const surfaces = await loadSurfaces(cfg.surfaces);
  const world = buildWorld({ scene: gfx.scene, RAPIER, physics, seed: cfg.seed ?? 7, palette: look.palette, surfaces });
  ui.progress(0.6, 'Chargement des soldats…');
  const kit = await loadCharacterKit();
  ui.progress(0.75, 'Mise en place…');
  const fx = createFx(gfx.scene);
  var audio = createAudio(settings, cfg.sounds);
  const input = createInput(canvas, settings);
  const start0 = new THREE.Vector3(0, groundHeight(0, 0), 0);
  const player = createPlayer({ scene: gfx.scene, camera: gfx.camera, RAPIER, physics, spawn: start0, look, kit });
  const hud = { damage: () => ui.damage(), hit: (k, h) => ui.hit(k, h), ammo: (m, t, r) => ui.ammo(m, t, r), kills: (n, t) => ui.kills(n, t) };
  const combat = createCombat({ scene: gfx.scene, camera: gfx.camera, RAPIER, physics, player, world, fx, audio, hud, settings, kit });
  combat.reset();
  physics.world.step();
  ui.progress(1, 'Prêt');

  // Première image rendue avant d'afficher le menu : pas d'écran noir.
  player.update(0, { look: { x: 0, y: 0 }, move: { x: 0, y: 0 } }, 0, audio);
  gfx.follow(player.model.root.position); gfx.render(0);
  ui.show('menu'); game.state = 'menu';

  // L'essai automatique appelle `__game.drill()` en pleine partie (game_playtest).
  game.drill = () => (game.state === 'playing' ? combat.drill() : { skipped: game.state });
  function start() { audio.unlock(); ui.show(null); game.state = 'playing'; canvas.focus(); if (!input.isTouch) canvas.requestPointerLock?.()?.catch?.(() => {}); }
  function pause() { if (game.state !== 'playing') return; game.state = 'paused'; input.release(); ui.show('pause'); }
  function resume() { start(); }
  function restart() { player.reset(start0); combat.reset(); game.kills = 0; }
  // Perdre le verrou de la souris (Échap) met en pause.
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game.state === 'playing' && !input.isTouch && !autoplay) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !autoplay) pause(); });

  const STEP = 1 / 60; let acc = 0, last = performance.now(), time = 0, fpsT = 0, fpsN = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now;
    fpsT += raw; fpsN++; if (fpsT >= 0.5) { game.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }
    game.frames++;
    if (game.state === 'playing') {
      const inp = input.poll(dt);
      if (inp.pause) { pause(); return; }
      time += dt; acc += dt;
      player.update(dt, inp, time, audio);
      combat.update(dt, inp, time);
      while (acc >= STEP) { physics.world.step(); acc -= STEP; }
      world.update();
      ui.health(player.state.health); ui.update(dt);
      game.kills = combat.enemies.length - combat.remaining();
      if (!player.state.alive) { game.state = 'lose'; input.release(); audio.play('lose'); setTimeout(() => ui.end(false, `${game.kills} ennemi(s) neutralisé(s) sur ${combat.enemies.length}.`), 1400); }
      else if (combat.remaining() === 0) { game.state = 'win'; input.release(); audio.play('win'); setTimeout(() => ui.end(true, `Zone sécurisée en ${Math.round(time)} s.`), 900); }
    } else if (game.state === 'lose' || game.state === 'win') {
      const still = { look: { x: 0, y: 0 }, move: { x: 0, y: 0 } };
      player.update(dt, still, time, audio); combat.update(dt, still, time); physics.world.step(); world.update();
    }
    fx.update(dt);
    gfx.follow(player.model.root.position);
    gfx.render(dt);
  }
  requestAnimationFrame(frame);
  if (autoplay) start();
}

boot().catch((err) => {
  console.error(err);
  const t = document.getElementById('load-text'); if (t) t.textContent = `Le jeu n'a pas pu démarrer : ${err?.message ?? err}`;
  game.state = 'error'; game.error = String(err?.message ?? err);
});
