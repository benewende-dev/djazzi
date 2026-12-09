// Les images du jeu, dessinées au pixel par code : le jeu tourne sans aucun
// fichier image. Une image déclarée dans game.json (« images ») est chargée
// avant et garde sa clé : le dessin de cette clé est alors sauté. On peut donc
// tout redessiner, une clé à la fois (DESIGN.md).
// Couleurs : celles de game.json (« look »), avec ombre et lumière calculées.

const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const shade = (h, k) => { const [r, g, b] = hex(h); const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(r)},${f(g)},${f(b)})`; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function canvas(scene, key, w, h, frames = 1) {
  if (scene.textures.exists(key)) return { ctx: new OffscreenCanvas(w * frames, h).getContext('2d'), done() {} };
  const tex = scene.textures.createCanvas(key, w * frames, h);
  const ctx = tex.getContext(); ctx.imageSmoothingEnabled = false;
  return { tex, ctx, done() { for (let i = 0; i < frames; i++) tex.add(i, 0, i * w, 0, w, h); tex.refresh(); } };
}
/** Dessine une grille de caractères ; chaque lettre est une couleur de `pal`. */
function sprite(ctx, rows, pal, ox = 0, oy = 0) { rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { ctx.fillStyle = pal[ch]; ctx.fillRect(ox + x, oy + y, 1, 1); } })); }

export function makeTextures(scene, look) {
  const sky = look.sky ?? ['#1b1530', '#57305a', '#d0685a', '#f2b06b'];
  // Ciel : dégradé à quatre teintes, tramé pour garder le grain pixel.
  // Dessiné à la taille de l'écran (480 × 270) : une texture plus petite, étirée, grossit la trame.
  { const SW = 480, SH = 270, { ctx, done } = canvas(scene, 'sky', SW, SH), stops = sky.map(hex), img = ctx.createImageData(SW, SH);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const t = (y / (SH - 1)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(t)), f = t - i, th = BAYER[(y % 4) * 4 + (x % 4)] / 16, c = f > th ? stops[i + 1] : stops[i], k = (y * SW + x) * 4; img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255; }
    ctx.putImageData(img, 0, 0); done(); }
  { const { ctx, done } = canvas(scene, 'sun', 40, 40); for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { const d = Math.hypot(x - 19.5, y - 19.5); if (d < 11) { ctx.fillStyle = '#ffe9b8'; ctx.fillRect(x, y, 1, 1); } else if (d < 19 && BAYER[(y % 4) * 4 + (x % 4)] / 16 < (19 - d) / 10) { ctx.fillStyle = 'rgba(255,214,150,.5)'; ctx.fillRect(x, y, 1, 1); } } done(); }
  // Collines : trois silhouettes qui se répètent sans couture (périodes entières sur 480 px).
  (look.hills ?? ['#2a2140', '#3d2b4f', '#5a3a5c']).forEach((col, i) => {
    const { ctx, done } = canvas(scene, `hills${i}`, 480, 160);
    for (let x = 0; x < 480; x++) {
      const a = (x / 480) * Math.PI * 2, top = 60 + i * 12 - Math.sin(a * (2 + i)) * (22 - i * 4) - Math.sin(a * (5 + i * 2) + i) * (8 - i * 2) - Math.sin(a * 11) * 2;
      for (let y = Math.max(0, Math.floor(top)); y < 160; y++) { const rim = y - top < 2 && i === 2; ctx.fillStyle = rim ? shade(col, 0.25) : (y - top) > 30 && BAYER[(y % 4) * 4 + (x % 4)] / 16 < 0.3 ? shade(col, -0.15) : col; ctx.fillRect(x, y, 1, 1); }
      if (i === 2 && x % 37 === 0) { const ty = top - 10; ctx.fillStyle = shade(col, -0.25); ctx.fillRect(x, ty, 1, 10); ctx.beginPath(); ctx.moveTo(x - 4, ty + 4); ctx.lineTo(x + 0.5, ty - 6); ctx.lineTo(x + 5, ty + 4); ctx.fill(); }
    }
    done();
  });
  // Tuiles : terre tramée, herbe avec franges, planche, pics.
  const ground = look.ground ?? '#6b4a3a', grass = look.grass ?? '#7d9a4a';
  const dirt = (ctx, ox, seed) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const n = ((x * 7 + y * 13 + seed) * 2654435761) >>> 0; ctx.fillStyle = n % 11 === 0 ? shade(ground, -0.3) : n % 7 === 0 ? shade(ground, 0.12) : ground; ctx.fillRect(ox + x, y, 1, 1); } };
  { const { ctx, done } = canvas(scene, 'dirt', 16, 16); dirt(ctx, 0, 3); done(); }
  { const { ctx, done } = canvas(scene, 'grass', 16, 16); dirt(ctx, 0, 5); for (let x = 0; x < 16; x++) { const h = 3 + ((x * 5) % 3); ctx.fillStyle = grass; ctx.fillRect(x, 0, 1, h); ctx.fillStyle = shade(grass, 0.3); ctx.fillRect(x, 0, 1, 1); ctx.fillStyle = shade(grass, -0.3); ctx.fillRect(x, h, 1, 1); } done(); }
  { const { ctx, done } = canvas(scene, 'plank', 16, 6); ctx.fillStyle = '#8a5a36'; ctx.fillRect(0, 0, 16, 6); ctx.fillStyle = '#b07a48'; ctx.fillRect(0, 0, 16, 1); ctx.fillStyle = '#5a3820'; ctx.fillRect(0, 5, 16, 1); ctx.fillRect(7, 1, 1, 4); ctx.fillStyle = '#3a2414'; ctx.fillRect(2, 2, 1, 1); ctx.fillRect(12, 2, 1, 1); done(); }
  { const { ctx, done } = canvas(scene, 'spike', 16, 16); for (let s = 0; s < 3; s++) for (let y = 0; y < 9; y++) { const w = Math.floor((y + 1) / 2); ctx.fillStyle = '#d8d4cc'; ctx.fillRect(s * 5 + 3 - w, 7 + y, w, 1); ctx.fillStyle = '#8c8880'; ctx.fillRect(s * 5 + 3, 7 + y, w, 1); } done(); }

  const gem = look.gem ?? '#7fe0d0';
  { const { ctx, done } = canvas(scene, 'gem', 12, 12); sprite(ctx, ['....aa....', '...abba...', '..abbbcc..', '.abbbbccc.', 'abbbbcccdd', '.bbbccccd.', '..bcccdd..', '...ccdd...', '....dd....'], { a: '#ffffff', b: shade(gem, 0.35), c: gem, d: shade(gem, -0.35) }, 1, 1); done(); }
  { const { ctx, done } = canvas(scene, 'heart', 14, 12); sprite(ctx, ['.aa...aa.', 'abbb.bbbc', 'abbbbbbbc', 'bbbbbbbbc', '.bbbbbbc.', '..bbbbc..', '...bbc...', '....c....'], { a: '#ffb0a8', b: '#e8483c', c: '#9c2a22' }, 2, 2); done(); }
  { const { ctx, done } = canvas(scene, 'heart-empty', 14, 12); sprite(ctx, ['.aa...aa.', 'a..a.a..a', 'a...a...a', 'a.......a', '.a.....a.', '..a...a..', '...a.a...', '....a....'], { a: '#F4F1EA88' }, 2, 2); done(); }
  { const { ctx, done } = canvas(scene, 'spark', 4, 4); sprite(ctx, ['.a.', 'aba', '.a.'], { a: '#ffd48a', b: '#ffffff' }); done(); }
  { const { ctx, done } = canvas(scene, 'puff', 5, 5); sprite(ctx, ['.aa.', 'abba', 'abba', '.aa.'], { a: '#e8dccb99', b: '#ffffffcc' }); done(); }

  // Le héros : 4 images (repos, course ×2, saut), contour sombre et reflet.
  const hero = look.hero ?? '#F2B544';
  { const pal = { o: '#1a1220', h: hero, l: shade(hero, 0.4), d: shade(hero, -0.35), s: '#f0c9a0', e: '#1a1220', b: '#3a3550', w: '#ffffff' };
    const { ctx, done } = canvas(scene, 'hero', 16, 16, 4);
    const head = ['.....oooooo.....', '....ohhhhhho....', '...ohlhhhhhdo...', '...ohsssssedo...', '...osssssesso...', '....osssssso....'];
    const bodies = [
      ['...oddhhhhddo...', '..ohdhhhhhhdho..', '..oshhhhhhhhso..', '...obbbbbbbbo...', '...obbo..obbo...', '...obbo..obbo...', '...oooo..oooo...', '................', '................', '................'],
      ['...oddhhhhddo...', '..ohdhhhhhhdhso.', '..oshhhhhhhho...', '...obbbbbbbbo...', '..obbo...obbo...', '.obbo.....obo...', '.ooo......ooo...', '................', '................', '................'],
      ['...oddhhhhddo...', '.oshdhhhhhhdho..', '...ohhhhhhhhso..', '...obbbbbbbbo...', '....obbo.obbo...', '....obbo.obo....', '....oooo.ooo....', '................', '................', '................'],
      ['.o.oddhhhhddo.o.', '.osdhhhhhhhhdso.', '..ohhhhhhhhhho..', '...obbbbbbbbo...', '..obbo...obbo...', '..ooo.....ooo...', '................', '................', '................', '................'],
    ];
    bodies.forEach((b, i) => sprite(ctx, [...head, ...b], pal, i * 16, i === 3 ? -1 : 0)); done(); }
  const enemy = look.enemy ?? '#c2453a';
  { const pal = { o: '#1a1220', r: enemy, l: shade(enemy, 0.35), d: shade(enemy, -0.35), w: '#ffffff', e: '#1a1220', f: '#2a2030' };
    const { ctx, done } = canvas(scene, 'walker', 16, 16, 2);
    const top = ['................', '................', '.....oooooo.....', '....orrlllro....', '...orrrrlllro...', '..orwwerrwwedo..', '..orweerrweedo..', '..orrrrrrrrrdo..', '..odrrrrrrrddo..', '...oddddddddo...'];
    sprite(ctx, [...top, '...ofo....ofo...', '..offo....offo..', '..ooo......ooo..'], pal, 0); sprite(ctx, [...top, '....ofo..ofo....', '....offooffo....', '....ooo..ooo....'], pal, 16); done(); }
  { const pal = { o: '#1a1220', r: shade(enemy, 0.1), d: shade(enemy, -0.35), w: '#ffffff', e: '#1a1220', g: '#e8dccb' };
    const { ctx, done } = canvas(scene, 'flyer', 16, 16, 2);
    const bodyRows = ['......oooo......', '.....orrrro.....', '....orwerweo....', '....orrrrrro....', '.....oddddo.....', '......oooo......'];
    sprite(ctx, ['ggo..........ogg', 'gggo........oggg', '.ggoo......oogg.', ...bodyRows], pal, 0, 2); sprite(ctx, ['................', '................', '...ooo....ooo...', ...bodyRows, '..ggo......ogg..', '.gggo......oggg.'], pal, 16, 2); done(); }
  { const { ctx, done } = canvas(scene, 'flag', 16, 16, 2);
    ['#8c8880', '#8c8880'].forEach((pole, i) => { ctx.fillStyle = pole; ctx.fillRect(i * 16 + 3, 1, 1, 15); ctx.fillStyle = i ? (look.hero ?? '#F2B544') : '#5a5560'; ctx.fillRect(i * 16 + 4, 2, 8, 5); ctx.fillRect(i * 16 + 4, 7, 5, 1); ctx.fillStyle = '#3a3550'; ctx.fillRect(i * 16 + 1, 15, 5, 1); });
    done(); }
  { const { ctx, done } = canvas(scene, 'door', 16, 32);
    ctx.fillStyle = '#3a2a30'; ctx.fillRect(1, 2, 14, 30); ctx.fillStyle = '#5a4048'; ctx.fillRect(2, 3, 12, 29); ctx.fillStyle = '#ffd98a'; ctx.fillRect(4, 6, 8, 24); ctx.fillStyle = '#fff3d0'; ctx.fillRect(5, 8, 6, 20); ctx.fillStyle = '#2a1e24'; ctx.fillRect(0, 0, 16, 3); done(); }
}
