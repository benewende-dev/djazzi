import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Les soldats. Depuis le 30/11/2026 (étape 1 « jeux haut de gamme ») ils sont
// le mannequin articulé de la Universal Animation Library de Quaternius (CC0,
// vendor/characters/), animé par de vraies captures : marche, course, sprint,
// visée en haut, en face et en bas, rechargement, touché, mort, saut. Le haut
// du corps vise pendant que les jambes courent. Sans ce fichier (un jeu fait
// avant, ou un test sans image), le soldat en formes simples ci-dessous prend
// le relais avec la même interface. Aimpitch : positif quand on vise en haut.

/** Charge le mannequin et ses animations ; null si le jeu ne l'a pas. */
export async function loadCharacterKit(url = './vendor/characters/soldier.glb') {
  try { return await new GLTFLoader().loadAsync(url); } catch { return null; }
}

export function makeSoldier(opts = {}, kit = null) {
  return kit ? riggedSoldier(opts, kit) : blockSoldier(opts);
}

// Os des jambes : la course s'y joue, la visée prend le reste du corps.
const LEGS = new Set(['root', 'DEF-hips', 'DEF-thighL', 'DEF-shinL', 'DEF-footL', 'DEF-toeL', 'DEF-thighR', 'DEF-shinR', 'DEF-footR', 'DEF-toeR']);
// Vitesse au sol (m/s) à laquelle chaque allure a été capturée.
const GAITS = [['Idle_Loop', 0], ['Walk_Loop', 1.4], ['Jog_Fwd_Loop', 3.6], ['Sprint_Loop', 6.2]];
const clipCache = new WeakMap();

function clipsOf(kit) {
  if (clipCache.has(kit)) return clipCache.get(kit);
  const by = (n) => THREE.AnimationClip.findByName(kit.animations, n);
  const part = (clip, legs) => new THREE.AnimationClip(`${clip.name}_${legs ? 'legs' : 'top'}`, clip.duration,
    clip.tracks.filter((t) => LEGS.has(t.name.split('.')[0]) === legs));
  const c = {
    legs: GAITS.map(([n]) => part(by(n), true)), jump: part(by('Jump_Loop'), true),
    aim: ['Pistol_Aim_Down', 'Pistol_Aim_Neutral', 'Pistol_Aim_Up'].map((n) => part(by(n), false)),
    lowered: part(by('Pistol_Idle_Loop'), false), reload: part(by('Pistol_Reload'), false),
    hit: part(by('Hit_Chest'), false), death: by('Death01'),
  };
  clipCache.set(kit, c); return c;
}

function riggedSoldier({ uniform = '#55603f', skin = '#8d5a3b', gear = '#2f3326', helmet = '#4a5236', accent = null } = {}, kit) {
  const mat = (c, r = 0.85, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const root = new THREE.Group(), body = cloneSkinned(kit.scene); root.add(body);
  const U = mat(uniform, 0.9), G = mat(gear, 0.8), H = mat(helmet, 0.55, 0.15), W = mat('#1c1d1f', 0.4, 0.7);
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.name === 'M_Joints' ? G : U;
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false; // la boîte du maillage ne suit pas l'animation
  });
  const bone = (n) => body.getObjectByName(n);
  const head = bone('DEF-head'), chest = bone('DEF-spine003'), hand = bone('DEF-handR');

  const mixer = new THREE.AnimationMixer(body), clips = clipsOf(kit);
  const act = (clip, w = 0) => { const a = mixer.clipAction(clip); a.play(); a.setEffectiveWeight(w); return a; };
  const legs = clips.legs.map((c, i) => act(c, i === 0 ? 1 : 0)), jump = act(clips.jump);
  const aim = clips.aim.map((c, i) => act(c, i === 1 ? 1 : 0)), lowered = act(clips.lowered);
  const once = (clip) => { const a = mixer.clipAction(clip); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; return a; };
  const reloadA = once(clips.reload), hitA = once(clips.hit), deathA = once(clips.death); deathA.clampWhenFinished = true;

  // L'équipement est posé une fois, sur la pose de visée, puis suit ses os.
  mixer.update(0); body.updateMatrixWorld(true);
  const wpos = (o, x, y, z) => o.localToWorld(new THREE.Vector3(x, y, z));
  // Ce que ce soldat a créé, libéré quand il quitte la partie ; le maillage du
  // mannequin est partagé entre tous les soldats et reste.
  const own = [];
  const put = (parent, geo, m, at, scale) => { const o = new THREE.Mesh(geo, m); own.push(o); o.position.copy(at); if (scale) o.scale.set(...scale); o.castShadow = true; body.add(o); o.updateMatrixWorld(); parent.attach(o); return o; };
  const h = wpos(head, 0, 0, 0);
  put(head, new THREE.SphereGeometry(0.16, 18, 10, 0, Math.PI * 2, 0, Math.PI / 1.85), H, h.clone().add(new THREE.Vector3(0, 0.13, 0)), [1, 0.85, 1.1]);
  const c = wpos(chest, 0, 0, 0);
  put(chest, new THREE.BoxGeometry(0.4, 0.36, 0.3), G, c.clone().add(new THREE.Vector3(0, -0.06, 0.03)));
  put(chest, new THREE.BoxGeometry(0.3, 0.4, 0.16), G, c.clone().add(new THREE.Vector3(0, -0.04, -0.22)));
  if (accent) put(chest, new THREE.BoxGeometry(0.1, 0.06, 0.02), mat(accent, 0.5), c.clone().add(new THREE.Vector3(0.11, 0.04, 0.19)));
  // L'arme suit la main droite, mais son canon suit la visée : les animations
  // penchent le buste (saut, course), le tir doit rester vers la cible.
  const gun = new THREE.Group(); body.add(gun);
  const gm = (geo, x, y, z) => { const o = new THREE.Mesh(geo, W); own.push(o); o.position.set(x, y, z); o.castShadow = true; gun.add(o); return o; };
  gm(new THREE.BoxGeometry(0.06, 0.1, 0.5), 0, 0, 0.05); gm(new THREE.BoxGeometry(0.05, 0.13, 0.06), 0, -0.1, -0.06);
  gm(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 8), 0, 0.02, 0.42).rotation.x = Math.PI / 2;
  gm(new THREE.BoxGeometry(0.05, 0.05, 0.12), 0, 0.08, 0.02);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, 0.56); gun.add(muzzle);
  const grip = new THREE.Vector3();

  let recoil = 0, dead = false;
  function placeGun(aiming, aimPitch, reloading = 0) {
    body.updateMatrixWorld(true); body.worldToLocal(hand.getWorldPosition(grip));
    // Pendant un rechargement l'arme bascule vers le bas : c'est ce qui se lit de loin.
    gun.rotation.set((aiming ? -THREE.MathUtils.clamp(aimPitch, -1, 1) : 0.7) + reloading * 0.6, 0, reloading * 0.3);
    gun.position.copy(grip);
    gun.translateY(0.03); gun.translateZ(0.1 - recoil * 0.05);
  }
  const weightsFor = (x, stops) => {
    const w = stops.map(() => 0); if (x <= stops[0]) { w[0] = 1; return w; }
    for (let i = 1; i < stops.length; i++) if (x <= stops[i]) { const t = (x - stops[i - 1]) / (stops[i] - stops[i - 1]); w[i - 1] = 1 - t; w[i] = t; return w; }
    w[stops.length - 1] = 1; return w;
  };
  return {
    root, head, muzzle, gun, mixer, // mixer : pour qu'un jeu ajoute ses propres animations
    kick() { recoil = 1; },
    /** seconds : la durée du rechargement de l'arme, que l'animation suit. */
    reload(seconds = 0) { if (dead) return; reloadA.timeScale = seconds > 0 ? clips.reload.duration / seconds : 1; reloadA.reset().setEffectiveWeight(1).fadeIn(0.15).play(); },
    hit() { if (!dead) hitA.reset().setEffectiveWeight(0.8).fadeIn(0.05).play(); },
    reset() { dead = false; deathA.stop(); mixer.update(0); },
    dispose() { mixer.stopAllAction(); mixer.uncacheRoot(body); for (const o of own) o.geometry.dispose(); for (const m of new Set(own.map((o) => o.material).concat(U, G))) m.dispose(); },
    animate(dt, { speed = 0, aimPitch = 0, dying = false, airborne = false, aiming = true } = {}) {
      if (dying) {
        if (!dead) { dead = true; deathA.reset().setEffectiveWeight(1).fadeIn(0.2).play(); [...legs, jump, ...aim, lowered].forEach((a) => a.fadeOut(0.2)); }
        mixer.update(dt); placeGun(false, 0); return;
      }
      if (deathA.isRunning() || dead) { dead = false; deathA.stop(); [...legs, jump, ...aim, lowered].forEach((a) => a.setEffectiveWeight(0)); }
      const lw = weightsFor(speed, GAITS.map(([, v]) => v)), air = airborne ? 1 : 0;
      legs.forEach((a, i) => { a.setEffectiveWeight(lw[i] * (1 - air)); a.timeScale = GAITS[i][1] ? THREE.MathUtils.clamp(speed / GAITS[i][1], 0.6, 1.4) : 1; });
      jump.setEffectiveWeight(air);
      const aw = weightsFor(THREE.MathUtils.clamp(aimPitch, -1, 1), [-1, 0, 1]), on = aiming ? 1 : 0;
      // Un rechargement ou un coup reçu prend le buste : la visée lui cède la place, sinon les deux poses se moyennent.
      const over = Math.max(reloadA.isRunning() ? reloadA.getEffectiveWeight() : 0, hitA.isRunning() ? hitA.getEffectiveWeight() : 0);
      aim.forEach((a, i) => a.setEffectiveWeight(aw[i] * on * (1 - over))); lowered.setEffectiveWeight((1 - on) * (1 - over));
      mixer.update(dt);
      recoil = Math.max(0, recoil - dt * 12); placeGun(aiming, aimPitch, reloadA.isRunning() ? reloadA.getEffectiveWeight() : 0);
    },
  };
}

function blockSoldier({ uniform = '#55603f', skin = '#8d5a3b', gear = '#2f3326', helmet = '#4a5236', accent = null } = {}) {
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
    reload() {}, hit() {},
    dispose() { root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
    reset() { dead = 0; root.rotation.x = 0; hips.position.y = 0.95; },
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
