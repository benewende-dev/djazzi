// Le son : un fichier déclaré dans game.json (« sounds » : { "meow":
// "assets/sounds/meow.wav" }, fait par game_sound ou fourni) remplace le son
// synthétisé du même nom. Sans fichier, un son procédural tient la place,
// pour que le jeu ne soit jamais muet. Noms : rain (la pluie, en boucle),
// meow, found, step, win, lose.

export function createAudio(settings, files = {}) {
  let ctx = null, master = null, rain = null; const buffers = new Map();
  function ensure() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = settings.volume; master.connect(ctx.destination);
    for (const [name, file] of Object.entries(files)) fetch(file).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => b && ctx.decodeAudioData(b)).then((buf) => buf && buffers.set(name, buf)).catch(() => {});
    return ctx;
  }
  const noise = (len) => { const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  function env(node, t, a, peak, dec) { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); node.connect(g); return g; }
  function out(node, pan = 0) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); p.connect(master); }

  const synth = {
    meow(t, pan) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(880, t + 0.12); o.frequency.exponentialRampToValueAtTime(430, t + 0.45);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1600, t + 0.15); f.frequency.linearRampToValueAtTime(700, t + 0.45); f.Q.value = 3;
      o.connect(f); out(env(f, t, 0.04, 0.35, 0.42), pan); o.start(t); o.stop(t + 0.55);
    },
    found(t) { [880, 1175, 1568].forEach((fr, i) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = fr; out(env(o, t + i * 0.08, 0.005, 0.22, 0.35)); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.5); }); },
    step(t) { const n = ctx.createBufferSource(); n.buffer = noise(0.12); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 500; f.Q.value = 1.2; n.connect(f); out(env(f, t, 0.004, 0.12, 0.1), Math.random() * 0.2 - 0.1); n.start(t); },
    win(t) { [523, 659, 784, 1046, 1318].forEach((fr, i) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = fr; out(env(o, t + i * 0.12, 0.01, 0.22, 0.7)); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.9); }); },
    lose(t) { [440, 392, 330, 262].forEach((fr, i) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr; out(env(o, t + i * 0.24, 0.01, 0.22, 0.8)); o.start(t + i * 0.24); o.stop(t + i * 0.24 + 1); }); },
  };

  function startRain() {
    if (rain || !ctx) return;
    const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(master);
    const file = buffers.get('rain');
    const src = ctx.createBufferSource(); src.buffer = file ?? noise(4); src.loop = true;
    if (file) src.connect(g);
    else { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 400; src.connect(h); h.connect(f); f.connect(g); }
    src.start(); g.gain.exponentialRampToValueAtTime(file ? 0.6 : 0.12, ctx.currentTime + 1.5);
    rain = { src, g };
  }

  return {
    unlock() { ensure(); if (ctx.state === 'suspended') ctx.resume(); startRain(); },
    setVolume(v) { settings.volume = v; if (master) master.gain.value = v; },
    play(name, { pan = 0, volume = 1, distance = 0 } = {}) {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime, far = 1 / (1 + distance * 0.08);
      const buf = buffers.get(name);
      if (buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = 0.94 + Math.random() * 0.12; const g = ctx.createGain(); g.gain.value = volume * far; s.connect(g); out(g, pan); s.start(t); return; }
      const save = master; const g = ctx.createGain(); g.gain.value = volume * far; g.connect(save); master = g; try { synth[name]?.(t, pan); } finally { master = save; }
    },
  };
}
