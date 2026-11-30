import { LEVELS } from './levels.js';
import { makeTextures } from './art.js';
import { createSound } from './sound.js';

// Un jeu d'aventure en 2D : course, saut précis (temps de grâce au bord,
// saut mémorisé, hauteur selon l'appui), élan, ennemis, gemmes, reprises,
// parallaxe et particules. Phaser est chargé par vendor/phaser/phaser.min.js.
// `?autoplay=1` lance la partie sans clic (essai automatique) ; `window.__game`
// donne l'état et les images par seconde à ce même essai.

const Phaser = window.Phaser;
const W = 400, H = 225, T = 16; // 25 × 14 cases à l'écran : le héros reste lisible sur téléphone
const cfg = await fetch('./game.json').then((r) => r.json()).catch(() => ({}));
const look = cfg.look ?? {};
const params = new URLSearchParams(location.search);
const autoplay = params.get('autoplay') === '1';
const game = { state: 'loading', fps: 0, frames: 0, gems: 0, version: cfg.version ?? null };
window.__game = game;
const sound = createSound(cfg.sounds);
const TUNE = { run: 150, accel: 1400, airAccel: 900, friction: 1600, jump: 330, gravity: 900, coyote: 0.1, buffer: 0.12, dash: 360, dashTime: 0.14, maxFall: 420 };

function readControls(scene) {
  const k = scene.input.keyboard, touch = scene.registry.get('touch') ?? {};
  const pad = scene.input.gamepad?.pad1;
  const any = (...keys) => keys.some((c) => c?.isDown);
  return {
    left: any(k.addKey('LEFT'), k.addKey('A'), k.addKey('Q')) || touch.left || (pad && pad.leftStick.x < -0.3),
    right: any(k.addKey('RIGHT'), k.addKey('D')) || touch.right || (pad && pad.leftStick.x > 0.3),
    jump: any(k.addKey('SPACE'), k.addKey('UP'), k.addKey('W'), k.addKey('Z')) || touch.jump || (pad && pad.A),
    dash: any(k.addKey('SHIFT'), k.addKey('X')) || touch.dash || (pad && pad.X),
  };
}

class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  preload() {
    // game.json « images » : { "hero": { "file": "assets/hero.png", "frame": [16, 16] } }
    for (const [key, img] of Object.entries(cfg.images ?? {})) img.frame ? this.load.spritesheet(key, img.file, { frameWidth: img.frame[0], frameHeight: img.frame[1] }) : this.load.image(key, img.file);
  }
  create() { makeTextures(this, look); this.scene.start(autoplay ? 'play' : 'menu'); }
}

class Menu extends Phaser.Scene {
  constructor() { super('menu'); }
  create() {
    game.state = 'menu';
    drawBackdrop(this, 0);
    this.add.text(W / 2, 66, (cfg.title ?? 'Aventure').toUpperCase(), { fontFamily: 'system-ui, sans-serif', fontSize: '34px', fontStyle: '800', color: '#F4F1EA', stroke: '#1b1530', strokeThickness: 6 }).setOrigin(0.5);
    if (cfg.tagline) this.add.text(W / 2, 98, cfg.tagline, { fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#F4F1EAcc' }).setOrigin(0.5);
    const btn = this.add.text(W / 2, 142, 'JOUER', { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: '700', color: '#111', backgroundColor: look.hero ?? '#F2B544', padding: { x: 26, y: 10 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: btn, scale: 1.05, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    const go = () => { sound.unlock(); this.scene.start('play', { level: 0 }); };
    btn.on('pointerdown', go); this.input.keyboard.once('keydown-ENTER', go); this.input.keyboard.once('keydown-SPACE', go);
    this.add.text(W / 2, H - 16, '← → ou Q D · Espace sauter · Maj élan · Échap pause', { fontFamily: 'system-ui, sans-serif', fontSize: '10px', color: '#F4F1EA99' }).setOrigin(0.5);
  }
}

function drawBackdrop(scene, worldW) {
  // Ciel en dégradé + trois rangées de collines en parallaxe.
  scene.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDisplaySize(W, H);
  scene.add.image(W * 0.78, 52, 'sun').setScrollFactor(0.02);
  ['hills0', 'hills1', 'hills2'].forEach((k, i) => scene.add.tileSprite(0, H - 150 + i * 28, Math.max(W, worldW) + W, 160, k).setOrigin(0, 0).setScrollFactor(0.15 + i * 0.2, 0.3));
}

class Play extends Phaser.Scene {
  constructor() { super('play'); }
  init(data) { this.levelIndex = data?.level ?? 0; this.checkpoint = null; this.hearts = 3; this.gems = 0; }
  create() {
    game.state = 'playing';
    const level = LEVELS[this.levelIndex], rows = level.map, cols = Math.max(...rows.map((r) => r.length));
    const worldW = cols * T, worldH = rows.length * T;
    this.physics.world.setBounds(0, 0, worldW, worldH + 200);
    this.physics.world.gravity.y = TUNE.gravity;
    drawBackdrop(this, worldW);

    this.solids = this.physics.add.staticGroup(); this.oneway = this.physics.add.staticGroup(); this.spikes = this.physics.add.staticGroup();
    this.gemsG = this.physics.add.group({ allowGravity: false }); this.enemies = this.physics.add.group(); this.flags = this.physics.add.staticGroup();
    let start = { x: 48, y: 100 };
    rows.forEach((row, y) => [...row.padEnd(cols, '.')].forEach((ch, x) => {
      const px = x * T + T / 2, py = y * T + T / 2;
      if (ch === '#') { const top = y === 0 || rows[y - 1][x] !== '#'; this.solids.create(px, py, top ? 'grass' : 'dirt'); }
      else if (ch === '=') { const p = this.oneway.create(px, py - 5, 'plank'); p.body.setSize(T, 6).setOffset(0, 0); p.body.checkCollision.down = p.body.checkCollision.left = p.body.checkCollision.right = false; }
      else if (ch === '^') { const s = this.spikes.create(px, py + 3, 'spike'); s.body.setSize(12, 8).setOffset(2, 8); }
      else if (ch === 'o') { const g = this.gemsG.create(px, py, 'gem'); this.tweens.add({ targets: g, y: py - 3, yoyo: true, repeat: -1, duration: 600 + Math.random() * 300, ease: 'Sine.inOut' }); }
      else if (ch === 'e') { const e = this.enemies.create(px, py, 'walker'); e.setData('kind', 'walk'); e.setVelocityX(-40); e.body.setSize(12, 12).setOffset(2, 4); }
      else if (ch === 'f') { const e = this.enemies.create(px, py, 'flyer'); e.setData('kind', 'fly'); e.body.allowGravity = false; e.setData('y0', py); e.setData('x0', px); e.body.setSize(12, 10).setOffset(2, 3); }
      else if (ch === 'C') { const f = this.flags.create(px, py, 'flag', 0); f.setData('on', false); }
      else if (ch === 'D') { this.door = this.physics.add.staticImage(px, py - 8, 'door'); }
      else if (ch === 'P') start = { x: px, y: py };
    }));
    this.solids.refresh(); this.oneway.refresh(); this.spikes.refresh(); this.flags.refresh();
    this.start = start;

    this.player = this.physics.add.sprite(start.x, start.y, 'hero', 0).setDepth(5);
    this.player.body.setSize(10, 14).setOffset(3, 2).setMaxVelocityY(TUNE.maxFall);
    this.pl = { coyote: 0, buffer: 0, wasJump: false, dashT: 0, dashReady: true, inv: 0, face: 1, landed: true };

    this.physics.add.collider(this.player, this.solids);
    this.physics.add.collider(this.player, this.oneway);
    this.physics.add.collider(this.enemies, this.solids);
    this.physics.add.collider(this.enemies, this.oneway);
    this.physics.add.overlap(this.player, this.gemsG, (p, g) => { g.destroy(); this.gems++; game.gems = this.gems; sound.play('gem'); this.burst(g.x, g.y, 'spark', 10); this.events.emit('hud'); });
    this.physics.add.overlap(this.player, this.spikes, () => this.hurt(true));
    this.physics.add.overlap(this.player, this.enemies, (p, e) => {
      if (!e.active || e.getData('dead')) return;
      if (p.body.velocity.y > 40 && p.body.bottom <= e.body.top + 8) { this.kill(e); p.setVelocityY(-TUNE.jump * 0.75); this.pl.dashReady = true; }
      else if (this.pl.dashT > 0) this.kill(e);
      else this.hurt(false, e.x);
    });
    this.physics.add.overlap(this.player, this.flags, (p, f) => { if (f.getData('on')) return; f.setData('on', true); f.setFrame(1); this.checkpoint = { x: f.x, y: f.y - 8 }; sound.play('flag'); this.burst(f.x, f.y - 10, 'spark', 14); this.toast('Reprise enregistrée'); });
    if (this.door) this.physics.add.overlap(this.player, this.door, () => this.finish());

    const cam = this.cameras.main; cam.setBounds(0, 0, worldW, worldH); cam.startFollow(this.player, true, 0.12, 0.12); cam.setDeadzone(40, 30); cam.setRoundPixels(true);
    this.scene.launch('hud', { play: this, hint: level.hint });
    this.input.keyboard.on('keydown-ESC', () => this.pause()); this.input.keyboard.on('keydown-P', () => this.pause());
    this.time0 = this.time.now;
  }
  burst(x, y, key, n) {
    const em = this.add.particles(x, y, key, { speed: { min: 30, max: 110 }, angle: { min: 0, max: 360 }, lifespan: { min: 250, max: 500 }, scale: { start: 1, end: 0 }, gravityY: 300, emitting: false });
    em.explode(n); this.time.delayedCall(700, () => em.destroy());
  }
  toast(text) { this.events.emit('toast', text); }
  kill(e) { e.setData('dead', true); e.body.enable = false; sound.play('stomp'); this.burst(e.x, e.y, 'puff', 12); this.cameras.main.shake(80, 0.004); this.tweens.add({ targets: e, scaleY: 0.2, alpha: 0, duration: 220, onComplete: () => e.destroy() }); }
  hurt(spike, fromX) {
    if (this.pl.inv > 0 || game.state !== 'playing') return;
    this.hearts--; this.events.emit('hud'); sound.play('hurt'); this.cameras.main.shake(140, 0.01); this.cameras.main.flash(90, 180, 40, 40);
    if (this.hearts <= 0) { this.lose(); return; }
    this.pl.inv = 1.2;
    if (spike) { const at = this.checkpoint ?? this.start; this.player.setPosition(at.x, at.y).setVelocity(0, 0); }
    else this.player.setVelocity((this.player.x < fromX ? -1 : 1) * 180, -200);
  }
  lose() { game.state = 'lose'; this.player.setTint(0x777777); this.player.body.enable = false; sound.play('lose'); this.time.delayedCall(900, () => { this.scene.stop('hud'); this.scene.start('end', { win: false, gems: this.gems, level: this.levelIndex }); }); }
  finish() {
    if (game.state !== 'playing') return; game.state = 'win'; sound.play('win'); this.player.body.enable = false;
    const next = this.levelIndex + 1;
    this.time.delayedCall(800, () => { this.scene.stop('hud'); if (next < LEVELS.length) this.scene.start('play', { level: next }); else this.scene.start('end', { win: true, gems: this.gems, seconds: Math.round((this.time.now - this.time0) / 1000) }); });
  }
  pause() { if (game.state !== 'playing') return; game.state = 'paused'; this.scene.pause(); this.scene.launch('pause'); }
  update(_, ms) {
    const dt = Math.min(ms, 50) / 1000, p = this.player, b = p.body, s = this.pl;
    if (game.state !== 'playing') return;
    const c = readControls(this);
    const onGround = b.blocked.down || b.touching.down;
    s.coyote = onGround ? TUNE.coyote : s.coyote - dt;
    if (c.jump && !s.wasJump) s.buffer = TUNE.buffer; else s.buffer -= dt;
    if (onGround) s.dashReady = true;
    if (onGround && !s.landed) { this.burst(p.x, p.y + 8, 'puff', 5); sound.play('land'); }
    s.landed = onGround;

    const dir = (c.right ? 1 : 0) - (c.left ? 1 : 0);
    if (dir) s.face = dir;
    if (s.dashT > 0) { s.dashT -= dt; b.setVelocity(s.face * TUNE.dash, 0); if (Math.random() < 0.6) this.burst(p.x, p.y, 'spark', 1); }
    else {
      const accel = onGround ? TUNE.accel : TUNE.airAccel;
      if (dir) b.setVelocityX(Phaser.Math.Clamp(b.velocity.x + dir * accel * dt, -TUNE.run, TUNE.run));
      else { const f = TUNE.friction * dt; b.setVelocityX(Math.abs(b.velocity.x) <= f ? 0 : b.velocity.x - Math.sign(b.velocity.x) * f); }
      if (s.buffer > 0 && s.coyote > 0) { b.setVelocityY(-TUNE.jump); s.buffer = 0; s.coyote = 0; sound.play('jump'); this.burst(p.x, p.y + 8, 'puff', 4); }
      if (!c.jump && b.velocity.y < -120) b.setVelocityY(b.velocity.y * 0.6); // saut court si on relâche
      if (c.dash && s.dashReady && !s.wasDash) { s.dashT = TUNE.dashTime; s.dashReady = false; sound.play('dash'); this.cameras.main.shake(60, 0.003); }
    }
    s.wasJump = c.jump; s.wasDash = c.dash;
    p.setFlipX(s.face < 0);
    p.setFrame(!onGround ? 3 : Math.abs(b.velocity.x) > 20 ? 1 + (Math.floor(this.time.now / 90) % 2) : 0);
    if (s.inv > 0) { s.inv -= dt; p.setAlpha(Math.floor(s.inv * 12) % 2 ? 0.35 : 1); } else p.setAlpha(1);
    if (p.y > this.physics.world.bounds.height - 180) this.hurt(true);

    this.enemies.getChildren().forEach((e) => {
      if (!e.active || e.getData('dead')) return;
      if (e.getData('kind') === 'walk') {
        // Fait demi-tour au mur ou au bord du vide.
        const ahead = e.x + Math.sign(e.body.velocity.x || -1) * 9, below = e.y + 12;
        const ground = this.solids.getChildren().some((t) => Math.abs(t.x - ahead) < 8 && Math.abs(t.y - below) < 8) || this.oneway.getChildren().some((t) => Math.abs(t.x - ahead) < 8 && Math.abs(t.y - below) < 10);
        if (e.body.blocked.left || e.body.blocked.right || (e.body.blocked.down && !ground)) e.setVelocityX(-(e.body.velocity.x || -40));
        if (e.body.velocity.x === 0) e.setVelocityX(-40);
        e.setFlipX(e.body.velocity.x > 0); e.setFrame(Math.floor(this.time.now / 160) % 2);
      } else {
        const t = this.time.now / 1000; e.y = e.getData('y0') + Math.sin(t * 2 + e.getData('x0')) * 14; e.x = e.getData('x0') + Math.sin(t * 0.7) * 40; e.body.updateFromGameObject?.(); e.setFrame(Math.floor(this.time.now / 100) % 2); e.setFlipX(Math.cos(t * 0.7) > 0);
      }
    });
  }
}

class Hud extends Phaser.Scene {
  constructor() { super('hud'); }
  init(d) { this.play = d.play; this.hint = d.hint; }
  create() {
    const txt = (x, y, s, size = 12, o = 0) => this.add.text(x, y, s, { fontFamily: 'system-ui, sans-serif', fontSize: `${size}px`, fontStyle: '700', color: '#F4F1EA', stroke: '#0d0b14', strokeThickness: 4 }).setOrigin(o, 0);
    this.heartIcons = [0, 1, 2].map((i) => this.add.image(14 + i * 16, 14, 'heart').setOrigin(0));
    this.gemIcon = this.add.image(W - 58, 14, 'gem').setOrigin(0); this.gemText = txt(W - 40, 13, '0');
    const hint = txt(W / 2, 40, this.hint ?? '', 11, 0.5); this.tweens.add({ targets: hint, alpha: 0, delay: 3500, duration: 800 });
    this.toastText = txt(W / 2, 70, '', 13, 0.5).setAlpha(0);
    const refresh = () => { this.heartIcons.forEach((h, i) => h.setTexture(i < this.play.hearts ? 'heart' : 'heart-empty')); this.gemText.setText(String(this.play.gems)); };
    this.play.events.on('hud', refresh); this.play.events.on('toast', (t) => { this.toastText.setText(t).setAlpha(1); this.tweens.add({ targets: this.toastText, alpha: 0, delay: 1200, duration: 400 }); });
    refresh();
    // Commandes tactiles : présentes seulement sur un écran tactile.
    if (this.sys.game.device.input.touch) {
      const touch = {}; this.registry.set('touch', touch);
      const pad = (x, y, label, key, r = 22) => { const c = this.add.circle(x, y, r, 0xffffff, 0.14).setStrokeStyle(1, 0xffffff, 0.4).setInteractive(); this.add.text(x, y, label, { fontFamily: 'system-ui', fontSize: '11px', fontStyle: '700', color: '#fff' }).setOrigin(0.5);
        c.on('pointerdown', () => { touch[key] = true; }); c.on('pointerup', () => { touch[key] = false; }); c.on('pointerout', () => { touch[key] = false; }); };
      this.input.addPointer(3);
      pad(34, H - 34, '◀', 'left'); pad(84, H - 34, '▶', 'right'); pad(W - 34, H - 40, 'Saut', 'jump', 26); pad(W - 92, H - 30, 'Élan', 'dash', 20);
      const pb = this.add.text(W - 14, 34, 'II', { fontFamily: 'system-ui', fontSize: '14px', fontStyle: '800', color: '#fff' }).setOrigin(1, 0).setInteractive(); pb.on('pointerdown', () => this.play.pause());
    }
  }
}

class Pause extends Phaser.Scene {
  constructor() { super('pause'); }
  create() {
    this.add.rectangle(0, 0, W, H, 0x0d0b14, 0.7).setOrigin(0);
    this.add.text(W / 2, 90, 'PAUSE', { fontFamily: 'system-ui', fontSize: '28px', fontStyle: '800', color: '#F4F1EA' }).setOrigin(0.5);
    const button = (y, label, fn) => this.add.text(W / 2, y, label, { fontFamily: 'system-ui', fontSize: '14px', fontStyle: '700', color: '#111', backgroundColor: look.hero ?? '#F2B544', padding: { x: 20, y: 8 } }).setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', fn);
    const resume = () => { game.state = 'playing'; this.scene.stop(); this.scene.resume('play'); };
    button(140, 'REPRENDRE', resume); button(180, 'MENU', () => { this.scene.stop('hud'); this.scene.stop('play'); this.scene.stop(); this.scene.start('menu'); });
    this.input.keyboard.once('keydown-ESC', resume); this.input.keyboard.once('keydown-P', resume);
  }
}

class End extends Phaser.Scene {
  constructor() { super('end'); }
  create(d) {
    game.state = d.win ? 'win' : 'lose';
    drawBackdrop(this, 0); this.add.rectangle(0, 0, W, H, 0x0d0b14, 0.55).setOrigin(0);
    this.add.text(W / 2, 90, d.win ? 'BRAVO' : 'PERDU', { fontFamily: 'system-ui', fontSize: '34px', fontStyle: '800', color: '#F4F1EA' }).setOrigin(0.5);
    this.add.text(W / 2, 128, d.win ? `${d.gems} gemmes · ${d.seconds} s` : `${d.gems} gemmes`, { fontFamily: 'system-ui', fontSize: '13px', color: '#F4F1EAcc' }).setOrigin(0.5);
    const b = this.add.text(W / 2, 176, 'REJOUER', { fontFamily: 'system-ui', fontSize: '15px', fontStyle: '700', color: '#111', backgroundColor: look.hero ?? '#F2B544', padding: { x: 24, y: 9 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const again = () => this.scene.start('play', { level: d.win ? 0 : d.level ?? 0 });
    b.on('pointerdown', again); this.input.keyboard.once('keydown-ENTER', again); this.input.keyboard.once('keydown-SPACE', again);
  }
}

const g = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: W, height: H, pixelArt: true, backgroundColor: '#0d0b14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { y: TUNE.gravity }, debug: params.has('debug') } },
  input: { gamepad: true, activePointers: 4 },
  scene: [Boot, Menu, Play, Hud, Pause, End],
});
let last = performance.now(), n = 0;
(function tick(now) { n++; game.frames++; if (now - last >= 500) { game.fps = Math.round((n * 1000) / (now - last)); n = 0; last = now; } requestAnimationFrame(tick); })(last);
