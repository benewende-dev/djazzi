// Le son : un fichier déclaré dans game.json (« sounds » : { "jump":
// "assets/sounds/jump.wav" }, fait par game_sound ou fourni) remplace le son
// synthétisé du même nom ; sans fichier, un petit son procédural tient la
// place. Noms : jump, land, gem, stomp, hurt, dash, flag, win, lose.
const NOTES = {
  jump: [[520, 0.08, 'square', 880]], land: [[120, 0.05, 'triangle', 80]], gem: [[988, 0.06, 'square'], [1319, 0.12, 'square']],
  stomp: [[200, 0.1, 'square', 60]], hurt: [[300, 0.2, 'sawtooth', 90]], dash: [[700, 0.12, 'triangle', 200]],
  flag: [[659, 0.08, 'triangle'], [784, 0.08, 'triangle'], [1046, 0.2, 'triangle']],
  win: [[523, 0.12, 'square'], [659, 0.12, 'square'], [784, 0.12, 'square'], [1046, 0.4, 'square']],
  lose: [[392, 0.2, 'triangle'], [330, 0.2, 'triangle'], [262, 0.5, 'triangle']],
};

export function createSound(files = {}) {
  let ctx = null, master = null; const buffers = new Map();
  return {
    unlock() {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination);
        for (const [n, file] of Object.entries(files)) fetch(file).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => b && ctx.decodeAudioData(b)).then((buf) => buf && buffers.set(n, buf)).catch(() => {});
      }
      if (ctx.state === 'suspended') ctx.resume();
    },
    play(name) {
      if (!ctx || ctx.state !== 'running') return;
      let t = ctx.currentTime;
      const buf = buffers.get(name);
      if (buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(master); s.start(t); return; }
      for (const [f, d, type, to] of NOTES[name] ?? []) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02); t += d * 0.9;
      }
    },
  };
}
