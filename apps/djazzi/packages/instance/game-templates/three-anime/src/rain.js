import * as THREE from 'three';

// La pluie : des traits qui tombent en biais autour de l'héroïne, et un
// ricochet qui s'élargit là où une goutte touche le sol. Les ricochets sont
// en mélange additif : un anneau noir est invisible, il suffit d'éteindre sa
// couleur pour le faire disparaître.

const WIND = 0.14, FALL = 15, TOP = 17, RIPPLES = 260;

export function createRain(scene, rand, max, groundY) {
  const pos = new Float32Array(max * 6);
  const center = new THREE.Vector3();
  function drop(i, y) {
    const x = center.x - 32 + rand() * 54, z = -9 + rand() * 17, len = 0.32 + rand() * 0.3;
    pos.set([x, y, z, x + WIND * len, y + len, z], i * 6);
  }
  for (let i = 0; i < max; i++) drop(i, rand() * TOP);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#d2dbff', transparent: true, opacity: 0.42, depthWrite: false }));
  lines.frustumCulled = false;
  scene.add(lines);

  const ring = new THREE.RingGeometry(0.05, 0.072, 20); ring.rotateX(-Math.PI / 2);
  const ripples = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), RIPPLES);
  ripples.frustumCulled = false;
  const life = new Float32Array(RIPPLES).fill(1), at = new Float32Array(RIPPLES * 3);
  const m = new THREE.Matrix4(), c = new THREE.Color(), v = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < RIPPLES; i++) { ripples.setMatrixAt(i, m.makeScale(0, 0, 0)); ripples.setColorAt(i, c.setRGB(0, 0, 0)); }
  scene.add(ripples);

  let count = max, next = 0;
  return {
    setCount(n) { count = Math.max(0, Math.min(max, Math.floor(n))); geo.setDrawRange(0, count * 2); },
    update(dt, follow) {
      center.copy(follow);
      for (let i = 0; i < count; i++) {
        const o = i * 6, fall = FALL * dt;
        pos[o + 1] -= fall; pos[o + 4] -= fall; pos[o] -= WIND * fall; pos[o + 3] -= WIND * fall;
        if (pos[o + 1] > 0) continue;
        // Une goutte sur deux laisse un ricochet : assez pour voir la pluie tomber dans les flaques.
        if (next++ % 2 === 0) {
          const r = (next >> 1) % RIPPLES, x = pos[o], z = pos[o + 2];
          life[r] = 0; at[r * 3] = x; at[r * 3 + 1] = groundY(x, z) + 0.02; at[r * 3 + 2] = z;
        }
        drop(i, TOP + rand() * 2);
      }
      geo.attributes.position.needsUpdate = true;
      for (let r = 0; r < RIPPLES; r++) {
        if (life[r] >= 1) continue;
        life[r] = Math.min(1, life[r] + dt / 0.55);
        const k = life[r] >= 1 ? 0 : 1 + life[r] * 4;
        ripples.setMatrixAt(r, m.compose(v.fromArray(at, r * 3), q, s.set(k, 1, k)));
        ripples.setColorAt(r, c.setScalar((1 - life[r]) * 0.55));
      }
      ripples.instanceMatrix.needsUpdate = true; ripples.instanceColor.needsUpdate = true;
    },
  };
}
