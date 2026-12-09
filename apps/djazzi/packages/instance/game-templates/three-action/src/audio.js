// Le son : un fichier déclaré dans game.json (« sounds » : { "shot":
// "assets/sounds/shot.wav" }, fait par game_sound ou fourni) remplace le son
// synthétisé du même nom. Sans fichier, un son procédural tient la place,
// pour que le jeu ne soit jamais muet. Noms : shot, reload, hit, kill, hurt,
// step, empty, win, lose.

export function createAudio(settings, files = {}) {
  let ctx = null, master = null; const buffers = new Map();
  function ensure() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = settings.volume; master.connect(ctx.destination);
    for (const [name, file] of Object.entries(files)) fetch(file).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => b && ctx.decodeAudioData(b)).then((buf) => buf && buffers.set(name, buf)).catch(() => {});
    return ctx;
  }
  const noise = (len) => { const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  function env(node, t, a, peak, dec) { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); node.connect(g); return g; }
  function out(node, pan = 0) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); p.connect(master); }

  const synth = {
    shot(t) { const n = ctx.createBufferSource(); n.buffer = noise(0.4); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.25); n.connect(f); out(env(f, t, 0.002, 0.9, 0.28)); n.start(t);
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); out(env(o, t, 0.002, 0.7, 0.14)); o.start(t); o.stop(t + 0.2); },
    reload(t) { [0, 0.35, 0.9].forEach((d, i) => { const n = ctx.createBufferSource(); n.buffer = noise(0.06); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + i * 600; f.Q.value = 4; n.connect(f); out(env(f, t + d, 0.001, 0.5, 0.05)); n.start(t + d); }); },
    hit(t) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1800; out(env(o, t, 0.001, 0.12, 0.05)); o.start(t); o.stop(t + 0.08); },
    kill(t) { [1400, 2100].forEach((fr, i) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = fr; out(env(o, t + i * 0.06, 0.002, 0.2, 0.12)); o.start(t + i * 0.06); o.stop(t + 0.3); }); },
    hurt(t) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.25); const f = ctx.createBiquadFilter(); f.frequency.value = 900; o.connect(f); out(env(f, t, 0.005, 0.35, 0.25)); o.start(t); o.stop(t + 0.35); },
    step(t) { const n = ctx.createBufferSource(); n.buffer = noise(0.08); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + Math.random() * 300; n.connect(f); out(env(f, t, 0.003, 0.18, 0.07), Math.random() * 0.2 - 0.1); n.start(t); },
    empty(t) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 3200; out(env(o, t, 0.001, 0.08, 0.02)); o.start(t); o.stop(t + 0.04); },
    win(t) { [523, 659, 784, 1046].forEach((fr, i) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = fr; out(env(o, t + i * 0.14, 0.01, 0.25, 0.6)); o.start(t + i * 0.14); o.stop(t + i * 0.14 + 0.8); }); },
    lose(t) { [392, 330, 262].forEach((fr, i) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr; out(env(o, t + i * 0.22, 0.01, 0.25, 0.7)); o.start(t + i * 0.22); o.stop(t + i * 0.22 + 0.9); }); },
  };

  return {
    unlock() { ensure(); if (ctx.state === 'suspended') ctx.resume(); },
    setVolume(v) { settings.volume = v; if (master) master.gain.value = v; },
    play(name, { pan = 0, volume = 1, distance = 0 } = {}) {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime, far = 1 / (1 + distance * 0.06);
      const buf = buffers.get(name);
      if (buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = 0.96 + Math.random() * 0.08; const g = ctx.createGain(); g.gain.value = volume * far; s.connect(g); out(g, pan); s.start(t); return; }
      const save = master; const g = ctx.createGain(); g.gain.value = volume * far; g.connect(save); master = g; try { synth[name]?.(t); } finally { master = save; }
    },
  };
}
