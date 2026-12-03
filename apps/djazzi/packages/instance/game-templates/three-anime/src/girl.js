import * as THREE from 'three';
import { part, toon } from './toon.js';

// L'héroïne : une écolière en formes simples, cartable rouge et parapluie
// transparent. Elle regarde vers +z ; `pose(speed)` balance jambes et bras
// selon sa vitesse. Un jeu change ses couleurs dans COLORS ou remplace ce
// fichier par un modèle glTF (game_assets), avec la même interface.

export const COLORS = { skin: '#ffdcc8', hair: '#3b2a45', shirt: '#f6f4ff', skirt: '#2f3d73', sock: '#f2f0fb', shoe: '#5b3a35', bag: '#d8435a', umbrella: '#9fd6ff' };

export function createGirl(scene, colors = COLORS) {
  const root = new THREE.Group(); scene.add(root);
  const legs = [];
  for (const sx of [-0.075, 0.075]) {
    const hip = new THREE.Group(); hip.position.set(sx, 0.7, 0); root.add(hip);
    part(new THREE.CapsuleGeometry(0.052, 0.5, 4, 10), toon(colors.skin), { y: -0.33, parent: hip, outline: 'hull' });
    part(new THREE.CylinderGeometry(0.058, 0.055, 0.3, 10), toon(colors.sock), { y: -0.5, parent: hip });
    part(new THREE.BoxGeometry(0.1, 0.07, 0.2), toon(colors.shoe), { y: -0.66, z: 0.035, parent: hip, outline: 'hull' });
    legs.push(hip);
  }
  part(new THREE.CylinderGeometry(0.14, 0.27, 0.3, 16), toon(colors.skirt), { y: 0.8, parent: root, outline: 'hull' });
  part(new THREE.CapsuleGeometry(0.14, 0.24, 4, 12), toon(colors.shirt), { y: 1.1, parent: root, outline: 'hull' }).scale.set(1, 1, 0.8);
  part(new THREE.BoxGeometry(0.07, 0.1, 0.02), toon(colors.bag), { y: 1.22, z: 0.115, parent: root });
  part(new THREE.SphereGeometry(0.155, 24, 18), toon(colors.skin), { y: 1.47, parent: root, outline: 'hull' });
  for (const sx of [-0.055, 0.055]) part(new THREE.SphereGeometry(0.022, 10, 8), toon('#2a2340'), { x: sx, y: 1.46, z: 0.142, parent: root, cast: false }).scale.set(1, 1.35, 0.5);
  part(new THREE.SphereGeometry(0.172, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), toon(colors.hair, { side: THREE.DoubleSide }), { y: 1.49, z: -0.01, rx: -0.35, parent: root });
  part(new THREE.CapsuleGeometry(0.13, 0.32, 4, 10), toon(colors.hair), { y: 1.3, z: -0.075, parent: root, outline: 'hull' }).scale.set(1.05, 1, 0.6);
  part(new THREE.BoxGeometry(0.24, 0.28, 0.12), toon(colors.bag), { y: 1.08, z: -0.17, parent: root, outline: 'hull' });
  const armL = new THREE.Group(); armL.position.set(-0.17, 1.26, 0); root.add(armL);
  part(new THREE.CapsuleGeometry(0.042, 0.3, 4, 8), toon(colors.shirt), { y: -0.19, parent: armL, outline: 'hull' });
  const armR = new THREE.Group(); armR.position.set(0.17, 1.26, 0); armR.rotation.x = -0.7; root.add(armR);
  part(new THREE.CapsuleGeometry(0.042, 0.3, 4, 8), toon(colors.shirt), { y: -0.19, parent: armR, outline: 'hull' });
  const umbrella = new THREE.Group(); root.add(umbrella);
  part(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6), toon('#d9d6e6'), { x: 0.17, y: 1.38, z: 0.26, parent: umbrella });
  part(new THREE.SphereGeometry(0.62, 20, 6, 0, Math.PI * 2, 0, Math.PI * 0.32), toon(colors.umbrella, { transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    { x: 0.17, y: 1.33, z: 0.26, parent: umbrella, cast: false });

  let phase = 0;
  return {
    root,
    /** speed en m/s : 0 debout, ~2,4 marche, ~4,2 course. */
    pose(dt, speed) {
      const moving = speed > 0.1;
      phase += dt * (moving ? 3 + speed * 1.9 : 0);
      const swing = moving ? Math.min(0.75, 0.25 + speed * 0.12) : 0;
      legs[0].rotation.x = Math.sin(phase) * swing;
      legs[1].rotation.x = -Math.sin(phase) * swing;
      armL.rotation.x = -Math.sin(phase) * swing * 0.8;
      umbrella.rotation.z = moving ? Math.sin(phase) * 0.04 : 0;
      return moving ? Math.abs(Math.sin(phase)) * 0.025 : 0;
    },
    get stepPhase() { return phase; },
  };
}
