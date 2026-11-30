import * as THREE from 'three';

// Un personnage articulé fait de formes simples (casque, buste, sac, bras,
// jambes, arme), animé par code : marche, course, visée, recul, chute.
// Un modèle GLTF animé le remplace quand le jeu en a un (DESIGN.md, « Assets »).

export function makeSoldier({ uniform = '#55603f', skin = '#8d5a3b', gear = '#2f3326', helmet = '#4a5236', accent = null } = {}) {
  const mat = (c, r = 0.85, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const U = mat(uniform), S = mat(skin, 0.7), G = mat(gear, 0.9), H = mat(helmet, 0.6, 0.1), W = mat('#1c1d1f', 0.4, 0.7);
  const root = new THREE.Group(), hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const mesh = (geo, m, x = 0, y = 0, z = 0, parent = hips) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const torso = new THREE.Group(); torso.position.y = 0.05; hips.add(torso);
  mesh(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), U, 0, 0.3, 0, torso).scale.set(1.15, 1, 0.8);
  mesh(new THREE.BoxGeometry(0.44, 0.34, 0.3), G, 0, 0.32, 0.02, torso); // gilet
  mesh(new THREE.BoxGeometry(0.32, 0.38, 0.16), G, 0, 0.34, -0.22, torso); // sac
  if (accent) mesh(new THREE.BoxGeometry(0.1, 0.06, 0.02), mat(accent, 0.5), 0.12, 0.42, 0.17, torso);
  const head = new THREE.Group(); head.position.y = 0.68; torso.add(head);
  mesh(new THREE.SphereGeometry(0.12, 14, 12), S, 0, 0.02, 0, head);
  const hel = mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.9), H, 0, 0.05, -0.01, head); hel.scale.set(1, 0.85, 1.08);
  const limb = (len, r, m) => { const g = new THREE.Group(); const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), m); o.position.y = -len / 2 - r; o.castShadow = true; g.add(o); return g; };
  const armL = limb(0.42, 0.065, U), armR = limb(0.42, 0.065, U); armL.position.set(-0.28, 0.52, 0); armR.position.set(0.28, 0.52, 0); torso.add(armL, armR);
  const legL = limb(0.62, 0.08, U), legR = limb(0.62, 0.08, U); legL.position.set(-0.12, 0, 0); legR.position.set(0.12, 0, 0); hips.add(legL, legR);
  [legL, legR].forEach((l) => { const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.26), G); boot.position.set(0, -0.82, 0.05); boot.castShadow = true; l.add(boot); });
  // L'arme, tenue à deux mains devant le buste.
  const gun = new THREE.Group(); gun.position.set(0.12, 0.36, 0.3); torso.add(gun);
  mesh(new THREE.BoxGeometry(0.06, 0.1, 0.62), W, 0, 0, 0.05, gun); mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), W, 0, -0.1, -0.05, gun);
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8), W, 0, 0.02, 0.48, gun).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.05, 0.05, 0.14), W, 0, 0.08, 0.04, gun);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, 0.66); gun.add(muzzle);

  let phase = 0, recoil = 0, dead = 0;
  return {
    root, head, muzzle, gun,
    kick() { recoil = 1; },
    /** speed : m/s au sol ; aimPitch : radians ; dying : vrai une fois mort. */
    animate(dt, { speed = 0, aimPitch = 0, dying = false, airborne = false } = {}) {
      if (dying) { dead = Math.min(1, dead + dt * 2.2); root.rotation.x = -dead * Math.PI / 2 * 0.96; hips.position.y = 0.95 - dead * 0.7; return; }
      phase += dt * (2 + speed * 1.6);
      const amp = Math.min(1, speed / 5) * 0.7, s = Math.sin(phase);
      legL.rotation.x = airborne ? -0.5 : s * amp; legR.rotation.x = airborne ? 0.3 : -s * amp;
      armL.rotation.x = -1.2 - aimPitch * 0.8; armR.rotation.x = -1.35 - aimPitch * 0.8; armL.rotation.z = 0.5; armR.rotation.z = -0.15;
      hips.position.y = 0.95 + Math.abs(Math.cos(phase)) * amp * 0.06;
      torso.rotation.x = aimPitch * 0.35 + amp * 0.12; head.rotation.x = aimPitch * 0.4;
      recoil = Math.max(0, recoil - dt * 12); gun.position.z = 0.3 - recoil * 0.05; gun.rotation.x = -aimPitch * 0.5 - recoil * 0.08;
    },
  };
}
