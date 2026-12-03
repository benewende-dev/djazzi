import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { canvasTex, gradientMap, part, toon } from './toon.js';

// La rue : une chaussée mouillée qui reflète (un miroir dessous, l'asphalte
// par-dessus, percé là où il y a des flaques), deux trottoirs, un talus
// d'herbe, deux rangées d'immeubles aux fenêtres allumées, enseignes,
// distributeurs, garde-corps, poteaux et fils. La rue suit l'axe x ; la
// chaussée va de z = -4,5 à 4,5. Tout est dessiné par le code, rien n'est
// téléchargé. `spots` donne les cachettes possibles des chatons (cats.js).

export const BOUNDS = { x0: -62, x1: 24, z0: -8.7, z1: 7.2 };
const SIGNS = [['喫茶', '#ff78a6'], ['書店', '#4fcfff'], ['薬局', '#6fdc86'], ['ラーメン', '#ffaa3c'], ['花屋', '#ff8bd0'], ['雑貨', '#9c88ff']];

/** Hauteur du sol : chaussée, trottoir (bordure de 15 cm) ou talus. */
export function groundY(x, z) {
  if (z <= -7.4) return 0.2;
  if (z > 4.5 || z < -4.5) return 0.15;
  return 0;
}

export function buildWorld({ scene, rand, look, maxGrass }) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const add = (geo, mat, opts = {}) => part(geo, mat, { parent: scene, ...opts });
  const spots = [];
  const boxes = [], circles = [];
  const glows = [];

  // Le sol.
  const puddles = new THREE.CanvasTexture((() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, 512, 512);
    g.filter = 'blur(9px)';
    for (let i = 0; i < 28; i++) {
      g.fillStyle = `rgba(0,0,0,${0.55 + rand() * 0.4})`;
      g.beginPath(); g.ellipse(rand() * 512, rand() * 512, 18 + rand() * 70, 10 + rand() * 34, rand() * Math.PI, 0, Math.PI * 2); g.fill();
    }
    return c;
  })());
  puddles.wrapS = puddles.wrapT = THREE.RepeatWrapping;
  puddles.repeat.set(10, 1);

  const reflector = new Reflector(new THREE.PlaneGeometry(120, 30), { clipBias: 0.003, color: 0x8a90b4, textureWidth: 512, textureHeight: 512 });
  reflector.rotation.x = -Math.PI / 2; reflector.position.set(-15, 0, 0);
  scene.add(reflector);
  const asphalt = toon('#464b6c', { transparent: true, alphaMap: puddles });
  const zebra = toon('#eeebf4', { transparent: true, alphaMap: puddles });
  add(new THREE.PlaneGeometry(120, 9), asphalt, { x: -15, y: 0.006, rx: -Math.PI / 2, cast: false });
  const paint = toon('#eeebf4');
  for (let x = -72; x < 44; x += 5) if (x < 2 || x > 10) add(new THREE.BoxGeometry(2.4, 0.01, 0.12), paint, { x, y: 0.012, cast: false });
  for (const z of [-4.25, 4.25]) add(new THREE.BoxGeometry(120, 0.01, 0.12), paint, { x: -15, y: 0.012, z, cast: false });
  for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(3, 0.004, 0.45), zebra, { x: 6, y: 0.013, z: -3.6 + i * 0.9, cast: false });

  const walk = toon('#9b97b6');
  add(new THREE.BoxGeometry(120, 0.15, 3), walk, { x: -15, y: 0.075, z: 6, outline: 'edges' });
  add(new THREE.BoxGeometry(120, 0.15, 2.9), walk, { x: -15, y: 0.075, z: -5.95, outline: 'edges' });
  add(new THREE.BoxGeometry(120, 0.2, 1.6), toon('#3e6a4c'), { x: -15, y: 0.1, z: -8.2 });

  // Les façades.
  let lightsLeft = 6;
  function facade(w, h, wall) {
    const ppm = 28, W = Math.max(64, Math.round(w * ppm)), H = Math.round(h * ppm);
    const lit = rand() < 0.75;
    const glowCanvas = document.createElement('canvas'); glowCanvas.width = W; glowCanvas.height = H;
    const e = glowCanvas.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
    const map = canvasTex(W, H, (g) => {
      g.fillStyle = wall; g.fillRect(0, 0, W, H);
      const shopTop = H - 3 * ppm;
      g.fillStyle = '#2b2f4a'; g.fillRect(0, shopTop, W, 3 * ppm);
      g.fillStyle = lit ? '#ffe2b0' : '#3a4266'; g.fillRect(0.3 * ppm, shopTop + 0.5 * ppm, W - 0.6 * ppm, 2.2 * ppm);
      // Vitrine moins forte que les fenêtres : vue de près, elle éblouissait tout le trottoir.
      if (lit) { e.fillStyle = '#9c7650'; e.fillRect(0.3 * ppm, shopTop + 0.5 * ppm, W - 0.6 * ppm, 2.2 * ppm); }
      g.fillStyle = '#2b2f4a'; for (let x = 0.3 * ppm; x < W; x += 1.6 * ppm) g.fillRect(x, shopTop + 0.5 * ppm, 3, 2.2 * ppm);
      const floors = Math.floor((h - 3.4) / 3), cols = Math.max(1, Math.floor(w / 2.4));
      for (let f = 0; f < floors; f++) {
        const yb = H - (3.4 + f * 3) * ppm;
        g.fillStyle = 'rgba(30,30,60,0.12)'; g.fillRect(0, yb - 2, W, 3);
        for (let c = 0; c < cols; c++) {
          const ww = 1.3 * ppm, wh = 1.4 * ppm, x0 = (c + 0.5) * W / cols - ww / 2, y0 = yb - 0.8 * ppm - wh;
          g.fillStyle = '#f3efe6'; g.fillRect(x0 - 3, y0 - 3, ww + 6, wh + 6);
          const on = rand() < 0.4;
          g.fillStyle = on ? '#ffd48f' : '#3b4570'; g.fillRect(x0, y0, ww, wh);
          if (on) { e.fillStyle = '#ffc978'; e.fillRect(x0, y0, ww, wh); g.fillStyle = 'rgba(150,90,50,0.35)'; g.fillRect(x0, y0, ww, wh * 0.3); }
          else { g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.moveTo(x0, y0 + wh * 0.7); g.lineTo(x0 + ww * 0.5, y0); g.lineTo(x0 + ww * 0.72, y0); g.lineTo(x0, y0 + wh); g.fill(); }
        }
      }
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, W, 0.4 * ppm);
    });
    const glow = new THREE.CanvasTexture(glowCanvas); glow.colorSpace = THREE.SRGBColorSpace;
    return { map, glow, lit };
  }

  function sign(x, front, side, h) {
    const [txt, col] = pick(SIGNS);
    const chars = [...txt];
    const tex = canvasTex(96, 84 * chars.length + 36, (g, w, hh) => {
      g.fillStyle = col; g.fillRect(0, 0, w, hh);
      g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, hh - 16);
      g.fillStyle = '#ffffff'; g.font = '700 62px "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      chars.forEach((ch, i) => g.fillText(ch, w / 2, 18 + 84 * i + 42));
    });
    const sh = 0.62 * chars.length + 0.3;
    const m = toon('#ffffff', { map: tex, emissive: '#ffffff', emissiveMap: tex, ei: 0.75 });
    add(new THREE.BoxGeometry(0.14, sh, 0.62), m, { x, y: Math.min(h - sh / 2 - 0.4, 3.7 + sh / 2), z: front + (side < 0 ? 0.42 : -0.42), outline: 'edges' });
  }

  function building(cx, front, side, w, h, d) {
    const wall = pick(look.walls ?? ['#ddd3c3']);
    const { map, glow, lit } = facade(w, h, wall);
    const face = toon('#ffffff', { map, emissive: '#ffffff', emissiveMap: glow, ei: 1.2 });
    glows.push(face);
    const plain = toon(wall);
    const streetFace = side < 0 ? 4 : 5;
    const mats = [0, 1, 2, 3, 4, 5].map((i) => (i === streetFace ? face : plain));
    add(new THREE.BoxGeometry(w, h, d), mats, { x: cx, y: h / 2, z: front + (side < 0 ? -d / 2 : d / 2), outline: 'edges' });
    if (rand() < 0.6) {
      add(new THREE.BoxGeometry(w * 0.8, 0.08, 1.3), toon(pick(['#d9465b', '#3f7fbf', '#e0a43a', '#5a9a6a'])),
        { x: cx, y: 3.05, z: front + (side < 0 ? 0.6 : -0.6), rx: side < 0 ? 0.22 : -0.22, outline: 'edges' });
      // Sous un auvent, un chaton reste au sec.
      if (cx > BOUNDS.x0 + 2 && cx < BOUNDS.x1 - 2) spots.push(new THREE.Vector3(cx + (rand() - 0.5) * w * 0.5, 0, side < 0 ? -7.0 : 6.95));
    }
    if (lit && lightsLeft > 0 && cx > -32 && rand() < 0.7) {
      const l = new THREE.PointLight('#ffc27a', 7, 9, 2);
      l.position.set(cx, 2.8, front + (side < 0 ? 2.2 : -2.2)); scene.add(l); lightsLeft--;
    }
    if (rand() < 0.5) sign(cx - w / 2 + 0.6, front, side, h);
  }
  for (const side of [-1, 1]) {
    const front = side < 0 ? -9 : 7.5;
    let x = -66;
    while (x < 28) { const w = 6 + rand() * 5, h = 6.5 + rand() * 10; building(x + w / 2, front, side, w, h, 8); x += w + 0.4 + rand() * 0.6; }
  }
  // Les objets de la rue.
  const poleM = toon('#8e899c');
  function vending(x, color) {
    const front = canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      g.fillStyle = '#eef4ff'; g.fillRect(10, 12, w - 20, 130);
      const cans = ['#e8484f', '#3d7fe0', '#f2b33d', '#4cbf7a', '#9b6bdf', '#ffffff'];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { g.fillStyle = cans[(r * 2 + c) % cans.length]; g.fillRect(16 + c * 17, 20 + r * 31, 11, 22); }
      g.fillStyle = '#20223a'; g.fillRect(18, 190, w - 36, 34);
    });
    const body = toon(color), faceM = toon('#ffffff', { map: front, emissive: '#ffffff', emissiveMap: front, ei: 0.55 });
    add(new THREE.BoxGeometry(0.95, 1.85, 0.75), [body, body, body, body, body, faceM], { x, y: 0.15 + 0.925, z: 7.08, outline: 'edges' });
  }
  vending(9.3, '#d8434f'); vending(10.35, '#2f6fd0');
  boxes.push({ x0: 8.8, x1: 10.85, z0: 6.68, z1: 7.5 });
  spots.push(new THREE.Vector3(11.3, 0, 6.9));
  { const l = new THREE.PointLight('#d6e8ff', 6, 6, 2); l.position.set(9.8, 1.4, 6.2); scene.add(l); }

  const railM = toon('#f1f2f8');
  for (const [a, b] of [[-44, 3.6], [8.4, 26]]) {
    for (const y of [0.55, 0.82]) add(new THREE.BoxGeometry(b - a, 0.06, 0.06), railM, { x: (a + b) / 2, y: 0.15 + y, z: -4.68, outline: 'edges' });
    for (let x = a; x <= b; x += 2) add(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 8), railM, { x, y: 0.15 + 0.43, z: -4.68 });
    boxes.push({ x0: a, x1: b, z0: -4.74, z1: -4.62 });
  }

  const wireMat = new THREE.LineBasicMaterial({ color: '#29273f' });
  const poles = [-38, -24, -10, 16, 30];
  for (const x of poles) {
    add(new THREE.CylinderGeometry(0.11, 0.15, 9.6, 10), poleM, { x, y: 4.95, z: 4.95, outline: 'edges' });
    add(new THREE.BoxGeometry(0.08, 0.08, 1.5), poleM, { x, y: 8.6, z: 4.95 });
    if (x === -10) add(new THREE.CylinderGeometry(0.28, 0.28, 0.8, 12), poleM, { x: x + 0.35, y: 7.3, z: 4.95, outline: 'edges' });
    circles.push({ x, z: 4.95, r: 0.18 });
    if (x > BOUNDS.x0 && x < BOUNDS.x1) spots.push(new THREE.Vector3(x + 0.6, 0, 5.4));
  }
  const wire = (a, b, sag) => {
    const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(24)), wireMat));
  };
  const span = [-72, ...poles, 44];
  for (let i = 0; i < span.length - 1; i++) for (const dz of [-0.6, 0, 0.6]) {
    wire(new THREE.Vector3(span[i], 8.62, 4.95 + dz), new THREE.Vector3(span[i + 1], 8.62, 4.95 + dz), 0.55 + (span[i + 1] - span[i]) * 0.012);
  }
  for (const x of [-24, 16]) wire(new THREE.Vector3(x, 8.3, 4.95), new THREE.Vector3(x - 3, 7.6, -9), 0.7);

  // Le panneau du passage piéton et le lampadaire.
  const signTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#2f6fd6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w / 2, 14); g.lineTo(w - 14, h - 18); g.lineTo(14, h - 18); g.closePath(); g.fill();
    g.fillStyle = '#20223a'; g.beginPath(); g.arc(w / 2, 52, 8, 0, Math.PI * 2); g.fill();
    g.lineWidth = 7; g.strokeStyle = '#20223a'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w / 2, 62); g.lineTo(w / 2 - 2, 86); g.lineTo(w / 2 - 12, 102); g.moveTo(w / 2 - 2, 86); g.lineTo(w / 2 + 12, 100); g.moveTo(w / 2 - 12, 72); g.lineTo(w / 2 + 12, 74); g.stroke();
  });
  add(new THREE.CylinderGeometry(0.04, 0.04, 2.9, 8), poleM, { x: 4.6, y: 0.15 + 1.45, z: 4.85 });
  add(new THREE.BoxGeometry(0.66, 0.66, 0.05), toon('#ffffff', { map: signTex }), { x: 4.6, y: 2.75, z: 4.85, ry: Math.PI / 2, outline: 'edges' });
  circles.push({ x: 4.6, z: 4.85, r: 0.08 });
  add(new THREE.CylinderGeometry(0.06, 0.07, 5.2, 10), poleM, { x: 3.2, y: 0.15 + 2.6, z: -5.2, outline: 'edges' });
  add(new THREE.BoxGeometry(0.08, 0.08, 1.3), poleM, { x: 3.2, y: 5.2, z: -4.6 });
  const bulb = toon('#fff4dc', { emissive: '#ffe2a8', ei: 1.3 });
  add(new THREE.SphereGeometry(0.2, 16, 12), bulb, { x: 3.2, y: 5.05, z: -4.0, cast: false, outline: 'hull' });
  const lamp = new THREE.PointLight('#ffd9a0', 34, 15, 2); lamp.position.set(3.2, 4.8, -4.0); scene.add(lamp);
  circles.push({ x: 3.2, z: -5.2, r: 0.1 });
  spots.push(new THREE.Vector3(2.4, 0, -5.6));

  // L'herbe du talus : des milliers de brins instanciés que le vent couche.
  const grassTime = { value: 0 };
  const blade = new THREE.PlaneGeometry(0.07, 0.55, 1, 4); blade.translate(0, 0.275, 0);
  { const p = blade.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - (p.getY(i) / 0.55) * 0.9)); blade.computeVertexNormals(); }
  const grassMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = grassTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hh = position.y / 0.55;
      vec2 ip = vec2(0.0);
      #ifdef USE_INSTANCING
        ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      #endif
      transformed.x += sin(uTime * 1.8 + ip.x * 0.6 + ip.y * 0.9) * 0.13 * hh * hh;
      transformed.z += cos(uTime * 1.3 + ip.x * 0.4) * 0.05 * hh * hh;`);
  };
  const grass = new THREE.InstancedMesh(blade, grassMat, maxGrass);
  grass.receiveShadow = true;
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    const a = new THREE.Color('#4f8a56'), b = new THREE.Color('#a8cf6c'), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < maxGrass; i++) {
      p.set(-74 + rand() * 104, 0.2, -8.95 + rand() * 1.5);
      q.setFromAxisAngle(up, rand() * Math.PI);
      const k = 0.7 + rand() * 0.65; s.set(k, k, k);
      grass.setMatrixAt(i, m.compose(p, q, s));
      grass.setColorAt(i, c.copy(a).lerp(b, rand()));
    }
  }
  scene.add(grass);
  for (let i = 0; i < 4; i++) spots.push(new THREE.Vector3(-50 + rand() * 66, 0, -8.2));

  /** Garde l'héroïne (ou un chaton) dans la rue et hors des poteaux, distributeurs et garde-corps. */
  function collide(p, r) {
    p.x = Math.min(BOUNDS.x1, Math.max(BOUNDS.x0, p.x));
    p.z = Math.min(BOUNDS.z1, Math.max(BOUNDS.z0, p.z));
    for (const c of circles) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + r;
      if (d < min && d > 1e-6) { p.x += (dx / d) * (min - d); p.z += (dz / d) * (min - d); }
    }
    for (const b of boxes) {
      const cx = Math.min(b.x1, Math.max(b.x0, p.x)), cz = Math.min(b.z1, Math.max(b.z0, p.z));
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d); continue; }
      // Le centre est dans la boîte : sortie par le côté le plus proche.
      const out = [[b.x0 - r - p.x, 'x'], [b.x1 + r - p.x, 'x'], [b.z0 - r - p.z, 'z'], [b.z1 + r - p.z, 'z']].sort((u, v) => Math.abs(u[0]) - Math.abs(v[0]))[0];
      p[out[1]] += out[0];
    }
    return p;
  }

  function setQuality(q, width, height, ratio) {
    const wet = q.reflect > 0;
    reflector.visible = wet;
    if (wet) reflector.getRenderTarget().setSize(Math.round(width * ratio * q.reflect), Math.round(height * ratio * q.reflect));
    for (const m of [asphalt, zebra]) { m.transparent = wet; m.alphaMap = wet ? puddles : null; m.needsUpdate = true; }
    grass.count = Math.max(1, Math.floor(maxGrass * q.grass));
  }
  function setDusk(k) {
    for (const m of glows) m.emissiveIntensity = 1.2 + 0.8 * k;
    bulb.emissiveIntensity = 1.3 + k;
  }
  return { spots, collide, setQuality, setDusk, update: (t) => { grassTime.value = t; } };
}
