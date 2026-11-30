import * as THREE from 'three';

// Le niveau : un relief, un avant-poste en ruine, du couvert, des caisses qui
// bougent sous les balles, des rochers et des arbres. Tout est généré ici,
// avec des matières PBR à textures procédurales ; un modèle GLTF (assets/)
// remplace un élément quand le jeu en a un (voir DESIGN.md).

export const rand = (seed = 1) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function noise2(x, z) {
  return Math.sin(x * 0.045) * Math.cos(z * 0.05) * 3.2 + Math.sin(x * 0.11 + z * 0.07) * 1.1 + Math.cos(z * 0.13 - x * 0.04) * 0.9 + Math.sin(x * 0.31 + z * 0.27) * 0.25;
}
/** Hauteur du sol : plat au centre (le camp), des collines autour. */
export function groundHeight(x, z) {
  const d = Math.hypot(x, z), flat = THREE.MathUtils.smoothstep(d, 26, 60);
  return noise2(x, z) * flat + flat * flat * 4;
}

/** Une texture de bruit fin pour la rugosité et le grain des matières. */
function grainTexture(r, size = 256, base = 200, spread = 50, repeat = 8) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const v = base + (r() - 0.5) * spread * 2; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.08})`; g.beginPath(); g.arc(r() * size, r() * size, 2 + r() * 14, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8;
  return t;
}

// Surfaces photographiées (Poly Haven, CC0), déclarées dans game.json :
// « surfaces » donne pour chaque rôle (wall, ground) un dossier qui contient
// diffuse.jpg et normal.jpg, celui d'une texture de l'image (vendor/textures/…)
// ou d'une texture téléchargée par game_assets (assets/textures/…). Depuis le
// 30/11/2026 (étape 1 « jeux haut de gamme ») les murs et le sol en ont par
// défaut ; une surface absente garde la matière dessinée par code.
export async function loadSurfaces(cfg = {}) {
  const loader = new THREE.TextureLoader(), out = {};
  await Promise.all(Object.entries(cfg).map(async ([role, dir]) => {
    if (!/^(vendor|assets)\/textures\/[A-Za-z0-9_-]{1,80}$/.test(dir)) return;
    try {
      const [map, normal] = await Promise.all([loader.loadAsync(`./${dir}/diffuse.jpg`), loader.loadAsync(`./${dir}/normal.jpg`)]);
      map.colorSpace = THREE.SRGBColorSpace;
      for (const t of [map, normal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
      out[role] = { map, normal };
    } catch { /* la matière dessinée reste */ }
  }));
  return out;
}

// Une boîte texturée à l'échelle du monde : une tuile par `tile` mètres sur chaque face.
function boxUV(geo, w, h, d, tile) {
  const uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return geo;
}

export function buildWorld({ scene, RAPIER, physics, seed = 7, palette = {}, surfaces = {} }) {
  const r = rand(seed);
  const col = (k, d) => new THREE.Color(palette[k] ?? d);
  const grain = grainTexture(r);
  const mats = {
    ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, roughnessMap: grain, metalness: 0 }),
    concrete: new THREE.MeshStandardMaterial({ color: col('concrete', '#a59c90'), roughness: 0.88, roughnessMap: grainTexture(r, 256, 190, 60, 2), bumpMap: grain, bumpScale: 0.6 }),
    sand: new THREE.MeshStandardMaterial({ color: col('sandbag', '#b49a72'), roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ color: col('wood', '#7a5233'), roughness: 0.8, roughnessMap: grainTexture(r, 128, 180, 70, 1) }),
    metal: new THREE.MeshStandardMaterial({ color: col('metal', '#4b5a4a'), roughness: 0.45, metalness: 0.7 }),
    rock: new THREE.MeshStandardMaterial({ color: col('rock', '#8a7f73'), roughness: 0.92, flatShading: true }),
    leaf: new THREE.MeshStandardMaterial({ color: col('leaf', '#5c6b3a'), roughness: 0.9, flatShading: true }),
    bark: new THREE.MeshStandardMaterial({ color: col('bark', '#4a3a2c'), roughness: 1 }),
  };
  if (surfaces.wall) Object.assign(mats.concrete, { map: surfaces.wall.map, normalMap: surfaces.wall.normal, bumpMap: null, roughnessMap: null, roughness: 0.92 }).color.set(palette.concrete ?? '#ffffff');
  if (surfaces.ground) {
    for (const t of Object.values(surfaces.ground)) t.repeat.set(55, 55);
    Object.assign(mats.ground, { map: surfaces.ground.map, normalMap: surfaces.ground.normal, roughnessMap: null, roughness: 1 });
    mats.ground.normalScale.set(0.6, 0.6);
  }
  const solids = [];
  const addStatic = (mesh, desc) => { mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); const c = physics.world.createCollider(desc); solids.push(c); return mesh; };

  // Relief : un maillage de 220 m, couleurs selon la pente et la hauteur.
  const size = 220, seg = 160, geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  const sandC = col('sand', '#c8a47a'), grassC = col('grass', '#7d7a46'), dirtC = col('dirt', '#8c6446'), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), y = groundHeight(x, z); pos.setY(i, y);
    const slope = Math.abs(groundHeight(x + 1, z) - y) + Math.abs(groundHeight(x, z + 1) - y), n = r() * 0.08;
    tmp.copy(sandC).lerp(grassC, THREE.MathUtils.clamp(y / 6 + n, 0, 0.7)).lerp(dirtC, THREE.MathUtils.clamp(slope * 0.9, 0, 0.8));
    // Avec la photo de sable, la couleur ne fait plus que teinter : le sable reste tel quel, l'herbe et la terre le colorent.
    if (surfaces.ground) tmp.setRGB(Math.min(1.2, tmp.r / sandC.r), Math.min(1.2, tmp.g / sandC.g), Math.min(1.2, tmp.b / sandC.b));
    colors.set([tmp.r, tmp.g, tmp.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, mats.ground); ground.receiveShadow = true; scene.add(ground);
  physics.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(pos.array), new Uint32Array(geo.index.array)));

  const box = (w, h, d, x, z, mat, rotY = 0, lift = 0) => {
    const y = groundHeight(x, z) + h / 2 + lift, m = new THREE.Mesh(mat.map ? boxUV(new THREE.BoxGeometry(w, h, d), w, h, d, 2.5) : new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = rotY;
    const q = new THREE.Quaternion().setFromEuler(m.rotation);
    return addStatic(m, RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(q));
  };

  // L'avant-poste : murs en ruine (sommets cassés), sacs de sable, tours de guet.
  const ruins = [[0, -14, 18, 0], [-16, 2, 14, Math.PI / 2], [16, 4, 12, Math.PI / 2], [-6, 16, 10, 0], [9, 15, 8, 0]];
  ruins.forEach(([x, z, len, rot]) => { const n = Math.round(len / 2);
    for (let i = 0; i < n; i++) { const h = 1.6 + r() * 2.2 * (i % 4 === 1 ? 0.3 : 1), off = (i - n / 2) * 2 + 1; const px = x + Math.cos(rot) * off, pz = z - Math.sin(rot) * off; if (r() < 0.12) continue; box(2, h, 0.5, px, pz, mats.concrete, rot); } });
  const sandbags = (x, z, rot, count = 5) => { for (let row = 0; row < 2; row++) for (let i = 0; i < count - row; i++) { const off = (i - (count - row) / 2) * 0.85 + 0.42, m = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 8), mats.sand); m.rotation.z = Math.PI / 2; m.rotation.y = rot; const px = x + Math.cos(rot) * off, pz = z - Math.sin(rot) * off; m.position.set(px, groundHeight(px, pz) + 0.24 + row * 0.38, pz); m.scale.set(1, 1, 0.75); m.castShadow = m.receiveShadow = true; scene.add(m); }
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot); physics.world.createCollider(RAPIER.ColliderDesc.cuboid(count * 0.43, 0.45, 0.3).setTranslation(x, groundHeight(x, z) + 0.45, z).setRotation(q)); };
  [[-5, -4, 0.3], [6, -6, -0.4], [-9, 8, 1.2], [4, 7, 2.6], [12, -2, 1.6], [-12, -9, 0.9]].forEach(([x, z, rr]) => sandbags(x, z, rr));
  const tower = (x, z) => { const y0 = groundHeight(x, z); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.25, 6, 0.25, x + a * 1.3, z + b * 1.3, mats.wood)); box(3.2, 0.25, 3.2, x, z, mats.wood, 0, 5.6); box(3.2, 1, 0.12, x, z - 1.6, mats.wood, 0, 5.85); const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.4, 4), mats.metal); roof.position.set(x, y0 + 7.6, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; scene.add(roof); };
  tower(-20, -18); tower(22, 18);

  // Caisses dynamiques : elles bougent quand on tire dessus.
  const crates = [];
  for (let i = 0; i < 10; i++) { const s = 0.9 + r() * 0.4, x = -10 + r() * 20, z = -10 + r() * 20; if (Math.hypot(x, z) < 4) continue; const y = groundHeight(x, z) + s / 2 + 0.05;
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), r() > 0.5 ? mats.wood : mats.metal); m.castShadow = m.receiveShadow = true; scene.add(m);
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 3)));
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(s / 2, s / 2, s / 2).setDensity(0.6), body); crates.push({ mesh: m, body }); }

  // Rochers et arbres, instanciés.
  const rockGeo = new THREE.IcosahedronGeometry(1, 1); const rp = rockGeo.attributes.position; for (let i = 0; i < rp.count; i++) rp.setXYZ(i, rp.getX(i) * (0.8 + r() * 0.4), rp.getY(i) * (0.6 + r() * 0.3), rp.getZ(i) * (0.8 + r() * 0.4)); rockGeo.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rockGeo, mats.rock, 90), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3();
  for (let i = 0; i < 90; i++) { const a = r() * Math.PI * 2, d = 30 + r() * 75, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.5 + r() * 2.6; q4.setFromEuler(new THREE.Euler(r(), r() * 6, r())); s4.set(s, s, s); m4.compose(new THREE.Vector3(x, groundHeight(x, z) + s * 0.2, z), q4, s4); rocks.setMatrixAt(i, m4);
    if (s > 1.4) physics.world.createCollider(RAPIER.ColliderDesc.ball(s * 0.7).setTranslation(x, groundHeight(x, z) + s * 0.2, z)); }
  rocks.castShadow = rocks.receiveShadow = true; scene.add(rocks);
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 3, 6), crownGeo = new THREE.IcosahedronGeometry(1.8, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, mats.bark, 60), crowns = new THREE.InstancedMesh(crownGeo, mats.leaf, 60);
  for (let i = 0; i < 60; i++) { const a = r() * Math.PI * 2, d = 40 + r() * 70, x = Math.cos(a) * d, z = Math.sin(a) * d, y = groundHeight(x, z), s = 0.8 + r() * 0.8;
    m4.compose(new THREE.Vector3(x, y + 1.5 * s, z), q4.identity(), s4.set(s, s, s)); trunks.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x, y + 3.6 * s, z), q4.setFromEuler(new THREE.Euler(0, r() * 6, 0)), s4.set(s * 1.3, s * 0.9, s * 1.3)); crowns.setMatrixAt(i, m4);
    physics.world.createCollider(RAPIER.ColliderDesc.cylinder(1.5 * s, 0.3 * s).setTranslation(x, y + 1.5 * s, z)); }
  trunks.castShadow = crowns.castShadow = true; crowns.receiveShadow = true; scene.add(trunks, crowns);

  // Lumières chaudes du camp, pour la nuit qui tombe.
  [[-5, -3.4], [6, -5.2], [0, 14]].forEach(([x, z]) => { const l = new THREE.PointLight('#ffb36b', 14, 14, 2); l.position.set(x, groundHeight(x, z) + 2.2, z); scene.add(l);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffe2b0' })); bulb.position.copy(l.position); scene.add(bulb); });

  const spawns = [[-24, -22], [26, -16], [-30, 14], [24, 24], [2, -36], [-6, 34]].map(([x, z]) => new THREE.Vector3(x, groundHeight(x, z), z));
  return { crates, spawns, solids, update() { for (const c of crates) { const t = c.body.translation(), q = c.body.rotation(); c.mesh.position.set(t.x, t.y, t.z); c.mesh.quaternion.set(q.x, q.y, q.z, q.w); } } };
}
