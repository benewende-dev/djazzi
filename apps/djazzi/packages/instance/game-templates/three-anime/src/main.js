import * as THREE from 'three';
import { createRenderer } from './render.js';
import { buildWorld, groundY } from './world.js';
import { createRain } from './rain.js';
import { createPlayer } from './player.js';
import { createCats } from './cats.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createUi, loadSettings } from './ui.js';
import { rng, setOutlines } from './toon.js';

// Le lancement et la boucle. La partie : retrouver les chatons perdus dans la
// rue avant la nuit (game.json → rules : combien, en combien de secondes). Le
// ciel s'assombrit avec le temps qui passe. `?autoplay=1` lance la partie sans
// clic : c'est ce que fait l'essai automatique (game_playtest). `window.__game`
// donne l'état et les images par seconde à ce même essai.

const params = new URLSearchParams(location.search);
const autoplay = params.get('autoplay') === '1';
const settings = loadSettings();
const game = { state: 'loading', fps: 0, frames: 0, found: 0, total: 0, time: 0, version: null };
window.__game = game;

const MAX_RAIN = 4500, MAX_GRASS = 16000;

async function boot() {
  const ui = createUi(settings, { play: start, resume, restart: () => { restart(); start(); }, quality, volume: (v) => audio.setVolume(v) });
  ui.show('loading'); ui.progress(0.15, 'Lecture du jeu…');
  const cfg = await fetch('./game.json').then((r) => r.json()).catch(() => ({}));
  game.version = cfg.version ?? null;
  const look = cfg.look ?? {}, rules = { kittens: 5, seconds: 150, ...(cfg.rules ?? {}) };
  const rand = rng(cfg.seed ?? 11);

  ui.progress(0.35, 'Construction de la rue…');
  const canvas = document.getElementById('game');
  const gfx = createRenderer(canvas, look, rand);
  const world = buildWorld({ scene: gfx.scene, rand, look, maxGrass: MAX_GRASS });
  const rain = createRain(gfx.scene, rand, MAX_RAIN, groundY);
  var audio = createAudio(settings, cfg.sounds);
  const input = createInput(canvas, settings);

  ui.progress(0.7, 'Les chatons se cachent…');
  // Départ sur le trottoir, à côté des distributeurs, face au bout de la rue.
  const spawn = { position: new THREE.Vector3(13.5, groundY(13.5, 6), 6), heading: -Math.PI / 2 };
  const player = createPlayer({ scene: gfx.scene, camera: gfx.camera, world, groundY, spawn, colors: cfg.colors });
  const listen = new THREE.Vector3(), right = new THREE.Vector3();
  /** Un son placé dans la rue : à gauche ou à droite de la caméra, plus faible de loin. */
  const hear = (pos) => {
    listen.copy(pos).sub(gfx.camera.position);
    right.setFromMatrixColumn(gfx.camera.matrixWorld, 0);
    const distance = listen.length();
    return { pan: distance > 0 ? listen.dot(right) / distance : 0, distance };
  };
  const cats = createCats({ scene: gfx.scene, rand, spots: world.spots, count: rules.kittens, audio, hear, start: spawn.position });
  game.total = cats.total;

  function quality(name) {
    const q = gfx.setQuality(name);
    world.setQuality(q, innerWidth, innerHeight, gfx.renderer.getPixelRatio());
    rain.setCount(MAX_RAIN * q.rain);
  }
  // 03/12/2026 : l'essai automatique dessine en logiciel ; en qualité haute,
  // reflets + flou + halo redessinent la rue trois fois par image et l'essai
  // sur ordinateur a été coupé à 45 s après une seule capture. Lancé par
  // l'essai (`?autoplay=1`), le jeu prend la qualité basse ; `?quality=high`
  // la force pour regarder le rendu complet. Le réglage du joueur n'est pas touché.
  quality(params.get('quality') ?? (autoplay ? 'low' : settings.quality));
  setOutlines(look.outline !== false);

  let time = 0;
  function restart() {
    time = 0; player.reset(); cats.reset(groundY);
    game.found = 0; game.time = 0;
    ui.found(0, cats.total); ui.clock(rules.seconds); gfx.setDusk(0); world.setDusk(0);
  }
  restart();
  ui.progress(1, 'Prêt');

  // Première image rendue avant d'afficher le menu : pas d'écran noir.
  const head = player.frame(0); gfx.follow(player.position); gfx.focus(head); gfx.render(0);
  ui.show('menu'); game.state = 'menu';

  function start() {
    audio.unlock(); ui.show(null); game.state = 'playing'; canvas.focus();
    if (!input.isTouch && !autoplay) canvas.requestPointerLock?.()?.catch?.(() => {});
    if (time === 0) ui.toast(`Retrouve les ${cats.total} chatons perdus avant la nuit`, 3.5);
  }
  function pause() { if (game.state !== 'playing') return; game.state = 'paused'; input.release(); ui.show('pause'); }
  function resume() { start(); }
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game.state === 'playing' && !input.isTouch && !autoplay) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !autoplay) pause(); });

  const still = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, sprint: false };
  let last = performance.now(), clock = 0, fpsT = 0, fpsN = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    // Le premier horodatage peut précéder la fin du chargement : jamais de pas négatif.
    const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, raw); last = now;
    fpsT += raw; fpsN++; if (fpsT >= 0.5) { game.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }
    game.frames++; clock += dt;

    if (game.state === 'playing') {
      const inp = input.poll(dt);
      if (inp.pause) { pause(); return; }
      time += dt; game.time = Math.round(time);
      player.update(dt, inp, audio);
      const got = cats.update(dt, clock, player, groundY);
      if (got) { game.found = cats.found; ui.found(cats.found, cats.total); ui.toast(cats.found < cats.total ? `Un chaton retrouvé · encore ${cats.total - cats.found}` : 'Le dernier !', 1.8); }
      const k = Math.min(1, time / rules.seconds);
      gfx.setDusk(k); world.setDusk(k); ui.clock(rules.seconds - time);
      if (cats.found === cats.total) { game.state = 'win'; input.release(); audio.play('win'); setTimeout(() => ui.end(true, `${cats.total} chatons retrouvés en ${Math.round(time)} s.`), 900); }
      else if (time >= rules.seconds) { game.state = 'lose'; input.release(); audio.play('lose'); setTimeout(() => ui.end(false, `${cats.found} chaton(s) retrouvé(s) sur ${cats.total}.`), 900); }
    } else if (game.state === 'win' || game.state === 'lose') {
      player.update(dt, still, audio); cats.update(dt, clock, player, groundY);
    }
    ui.update(dt);
    world.update(clock);
    const head = player.frame(dt);
    rain.update(dt, player.position);
    gfx.follow(player.position); gfx.focus(head); gfx.update(dt);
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

