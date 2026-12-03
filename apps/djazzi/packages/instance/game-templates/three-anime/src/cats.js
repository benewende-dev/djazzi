import * as THREE from 'three';
import { part, toon } from './toon.js';

// Les chatons perdus : chacun se cache à un endroit de la rue (world.spots),
// miaule de temps en temps pour qu'on l'entende de loin, et un halo rose bat
// sous lui. En passant tout près, l'héroïne le retrouve : il la suit ensuite
// en file derrière elle.

const COATS = [['#f2a65a'], ['#2b2838'], ['#f4f1ea'], ['#9aa0b4'], ['#f4f1ea', '#e0884a'], ['#7a5a48']];
const FIND_RADIUS = 1.3;

function kitten(scene, [coat, patch]) {
  const root = new THREE.Group(); scene.add(root);
  const fur = toon(coat);
  part(new THREE.SphereGeometry(0.16, 16, 12), fur, { y: 0.17, parent: root, outline: 'hull' }).scale.set(1, 0.8, 1.5);
  if (patch) part(new THREE.SphereGeometry(0.1, 12, 10), toon(patch), { y: 0.24, z: -0.08, parent: root }).scale.set(1.2, 0.6, 1.3);
  part(new THREE.SphereGeometry(0.12, 16, 12), fur, { y: 0.33, z: 0.2, parent: root, outline: 'hull' });
  for (const sx of [-0.06, 0.06]) {
    part(new THREE.ConeGeometry(0.045, 0.09, 4), fur, { x: sx, y: 0.44, z: 0.2, parent: root, outline: 'hull' });
    part(new THREE.SphereGeometry(0.018, 8, 6), toon('#2a2340'), { x: sx * 0.75, y: 0.35, z: 0.31, parent: root, cast: false });
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.22, -0.22); root.add(tail);
  part(new THREE.CylinderGeometry(0.02, 0.025, 0.3, 6), fur, { y: 0.15, parent: tail, outline: 'hull' });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ff8fb8', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.y = 0.03; root.add(halo);
  return { root, tail, halo };
}

export function createCats({ scene, rand, spots, count, audio, hear, start }) {
  // Des cachettes éloignées les unes des autres, et pas à côté du point de départ.
  const pool = spots.filter((s) => s.distanceTo(start) > 10).map((s) => [rand(), s]).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
  const chosen = [];
  for (const s of pool) { if (chosen.length >= count) break; if (chosen.every((c) => c.distanceTo(s) > 8)) chosen.push(s); }
  for (const s of pool) { if (chosen.length >= count) break; if (!chosen.includes(s)) chosen.push(s); }

  const cats = chosen.map((spot, i) => ({ ...kitten(scene, COATS[i % COATS.length]), spot, found: false, meowIn: 1 + rand() * 4, wag: rand() * 6 }));
  let found = 0;
  function reset(groundY) {
    found = 0;
    for (const c of cats) { c.found = false; c.halo.visible = true; c.root.position.set(c.spot.x, groundY(c.spot.x, c.spot.z), c.spot.z); c.root.rotation.y = rand() * Math.PI * 2; c.meowIn = 1 + rand() * 4; }
  }
  const behind = new THREE.Vector3();
  return {
    total: cats.length,
    get found() { return found; },
    reset,
    /** Renvoie le chaton qu'on vient de retrouver, s'il y en a un. */
    update(dt, t, player, groundY) {
      let justFound = null, line = 0;
      for (const c of cats) {
        c.tail.rotation.z = Math.sin(t * 3 + c.wag) * 0.5;
        if (!c.found) {
          c.halo.material.opacity = 0.3 + Math.sin(t * 3 + c.wag) * 0.2;
          c.meowIn -= dt;
          if (c.meowIn <= 0) { c.meowIn = 3 + rand() * 4; audio.play('meow', hear(c.root.position)); }
          if (c.root.position.distanceTo(player.position) < FIND_RADIUS) { c.found = true; c.halo.visible = false; found++; justFound = c; audio.play('found'); }
          continue;
        }
        // Retrouvé : il suit l'héroïne, en file, sans la doubler.
        line++;
        behind.set(-Math.sin(player.heading), 0, -Math.cos(player.heading)).multiplyScalar(0.7 + line * 0.55).add(player.position);
        const p = c.root.position, dx = behind.x - p.x, dz = behind.z - p.z, d = Math.hypot(dx, dz);
        const step = Math.min(d, (d > 0.2 ? 3.2 + d : 0) * dt);
        if (d > 1e-3) { p.x += (dx / d) * step; p.z += (dz / d) * step; c.root.rotation.y = Math.atan2(dx, dz); }
        p.y = groundY(p.x, p.z) + (step > 0.002 ? Math.abs(Math.sin(t * 14 + line)) * 0.06 : 0);
      }
      return justFound;
    },
  };
}
