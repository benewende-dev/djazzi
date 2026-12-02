import * as THREE from 'three';
import { makeSoldier } from './characters.js';
import { groundHeight } from './world.js';

// Le combat : l'arme du joueur (tir instantané le long du réticule, recul,
// chargeur, rechargement) et les adversaires, qui patrouillent, entendent les
// tirs, voient le joueur par un rayon, le poursuivent à couvert et tirent
// avec une précision qui baisse avec la distance et le mouvement.

export const WEAPON = { mag: 30, reserve: 90, rpm: 620, damage: 26, headshot: 2.4, range: 160, reload: 1.8, spread: 0.012, recoil: 0.018 };
// Réglé à l'essai (30/11/2026) : avec 260 coups/min et 0,55 s de réaction, un joueur immobile tombait en 5 s.
export const ENEMY = { health: 100, speed: 3.1, sight: 45, fov: Math.cos(THREE.MathUtils.degToRad(65)), rpm: 150, damage: 6, reaction: 0.9, keepDistance: 14, grace: 4, miss: 0.045 };

export function createCombat({ scene, camera, RAPIER, physics, player, world, fx, audio, hud, settings, kit = null }) {
  const pw = physics.world;
  const weapon = { ammo: WEAPON.mag, reserve: WEAPON.reserve, cooldown: 0, reloading: 0, kick: 0 };
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), dir = new THREE.Vector3(), muzzle = new THREE.Vector3();
  const enemies = [], byCollider = new Map();

  function cast(from, d, max, exclude) {
    ray.origin = { x: from.x, y: from.y, z: from.z }; ray.dir = { x: d.x, y: d.y, z: d.z };
    const hit = pw.castRayAndGetNormal(ray, max, true, undefined, undefined, exclude);
    if (!hit) return null;
    const toi = hit.timeOfImpact ?? hit.toi;
    return { toi, point: v3.copy(from).addScaledVector(d, toi).clone(), normal: new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z), collider: hit.collider };
  }

  // ——— Adversaires ———
  function spawnEnemy(at, i) {
    const body = pw.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + 0.95, at.z));
    const collider = pw.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.35), body);
    const ctl = pw.createCharacterController(0.02); ctl.enableAutostep(0.4, 0.25, false); ctl.enableSnapToGround(0.5);
    const model = makeSoldier({ uniform: '#6b5a48', gear: '#3a2f27', helmet: '#5b4e3f' }, kit); scene.add(model.root);
    const e = { body, collider, ctl, model, health: ENEMY.health, state: 'patrol', alive: true, home: at.clone(), target: at.clone(), yaw: Math.random() * 6, cooldown: 0, seen: 0, lostT: 0, lastKnown: new THREE.Vector3(), vy: 0, deadT: 0, strafe: Math.random() > 0.5 ? 1 : -1, id: i };
    newPatrolPoint(e); enemies.push(e); byCollider.set(collider.handle, e); return e;
  }
  function newPatrolPoint(e) { const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 10; e.target.set(e.home.x + Math.cos(a) * d, 0, e.home.z + Math.sin(a) * d); e.target.y = groundHeight(e.target.x, e.target.z); }
  function canSee(e, eye, to) {
    dir.copy(to).sub(eye); const dist = dir.length(); dir.normalize();
    const hit = cast(eye, dir, dist, e.collider);
    return !hit || hit.collider.handle === player.collider.handle || hit.toi > dist - 0.4;
  }
  function alertAll(at, radius) { for (const e of enemies) if (e.alive && e.state === 'patrol') { const p = e.body.translation(); if (Math.hypot(p.x - at.x, p.z - at.z) < radius) { e.state = 'search'; e.lastKnown.copy(at); } } }

  function updateEnemy(e, dt, time) {
    const p = e.body.translation();
    if (!e.alive) { e.deadT += dt; e.model.animate(dt, { dying: true }); return; }
    const eye = v1.set(p.x, p.y + 0.65, p.z), target = player.chest();
    const toP = target.clone().sub(eye), dist = toP.length();
    const facing = v3.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
    const inCone = facing.dot(toP.clone().setY(0).normalize()) > ENEMY.fov || dist < 6;
    const sees = player.state.alive && time > ENEMY.grace && dist < ENEMY.sight && inCone && canSee(e, eye, target);
    if (sees) { e.seen = Math.min(1, e.seen + dt / ENEMY.reaction); e.lastKnown.copy(target); e.lostT = 0; if (e.seen >= 1 && e.state !== 'attack') { e.state = 'attack'; alertAll(target, 22); } }
    else { e.seen = Math.max(0, e.seen - dt * 0.4); if (e.state === 'attack') { e.lostT += dt; if (e.lostT > 1.2) e.state = 'search'; } }

    let goal = null, speed = 0;
    if (e.state === 'patrol') { goal = e.target; speed = ENEMY.speed * 0.45; if (Math.hypot(e.target.x - p.x, e.target.z - p.z) < 1) newPatrolPoint(e); }
    if (e.state === 'search') { goal = e.lastKnown; speed = ENEMY.speed; if (Math.hypot(goal.x - p.x, goal.z - p.z) < 1.5) { e.state = 'patrol'; e.home.set(p.x, p.y, p.z); newPatrolPoint(e); } }
    const move = new THREE.Vector3();
    if (e.state === 'attack') {
      // À distance de combat : se décaler de côté plutôt que foncer.
      const flat = toP.clone().setY(0).normalize();
      if (dist > ENEMY.keepDistance) move.copy(flat).multiplyScalar(ENEMY.speed);
      else move.set(-flat.z * e.strafe, 0, flat.x * e.strafe).multiplyScalar(ENEMY.speed * 0.6);
      if (Math.random() < dt * 0.4) e.strafe *= -1;
      e.yaw = Math.atan2(flat.x, flat.z);
      e.cooldown -= dt;
      if (e.cooldown <= 0 && sees) { e.cooldown = 60 / ENEMY.rpm * (1 + Math.random() * 1.5); enemyShoot(e, dist, time); }
    } else if (goal) {
      const d = v2.set(goal.x - p.x, 0, goal.z - p.z); if (d.lengthSq() > 0.01) { d.normalize(); move.copy(d).multiplyScalar(speed); e.yaw = THREE.MathUtils.damp(e.yaw, Math.atan2(d.x, d.z), 6, dt); }
    }
    e.vy = e.ctl.computedGrounded?.() ? -1 : e.vy - 20 * dt;
    move.y = e.vy; move.multiplyScalar(dt);
    e.ctl.computeColliderMovement(e.collider, move); const mv = e.ctl.computedMovement();
    e.body.setNextKinematicTranslation({ x: p.x + mv.x, y: p.y + mv.y, z: p.z + mv.z });
    e.model.root.position.set(p.x + mv.x, p.y + mv.y - 0.95, p.z + mv.z); e.model.root.rotation.y = e.yaw;
    e.model.animate(dt, { speed: Math.hypot(mv.x, mv.z) / Math.max(dt, 1e-4), aimPitch: e.state === 'attack' ? Math.asin(THREE.MathUtils.clamp(toP.y / Math.max(dist, 0.01), -1, 1)) : 0, aiming: e.state !== 'patrol' });
  }

  function enemyShoot(e, dist, time) {
    e.model.kick(); e.model.muzzle.getWorldPosition(muzzle); fx.muzzle(muzzle);
    const p = e.body.translation();
    audio.play('shot', { volume: 0.5, distance: dist, pan: THREE.MathUtils.clamp(v1.set(p.x, 0, p.z).sub(camera.position).normalize().dot(v2.set(1, 0, 0).applyQuaternion(camera.quaternion)), -1, 1) });
    // Plus le joueur est loin et bouge vite, plus le tir s'écarte.
    const miss = ENEMY.miss + dist * 0.0016 + player.state.speed * 0.006;
    dir.copy(player.chest()).sub(muzzle).normalize().add(v2.set((Math.random() - 0.5) * miss * 2, (Math.random() - 0.5) * miss * 2, (Math.random() - 0.5) * miss * 2)).normalize();
    const hit = cast(muzzle, dir, ENEMY.sight + 5, e.collider);
    const end = hit ? hit.point : muzzle.clone().addScaledVector(dir, 60);
    fx.tracer(muzzle.clone(), end);
    if (hit && hit.collider.handle === player.collider.handle) { player.hurt(ENEMY.damage, time); hud.damage(e.model.root.position); audio.play('hurt'); }
    else if (hit) { fx.sparks(hit.point, hit.normal, { count: 5 }); }
  }

  // ——— L'arme du joueur ———
  function update(dt, input, time) {
    weapon.cooldown -= dt; weapon.kick = Math.max(0, weapon.kick - dt * 6);
    if (weapon.reloading > 0) { weapon.reloading -= dt; if (weapon.reloading <= 0) { const n = Math.min(WEAPON.mag - weapon.ammo, weapon.reserve); weapon.ammo += n; weapon.reserve -= n; } }
    if (player.state.alive) {
      if (input.reload && weapon.reloading <= 0 && weapon.ammo < WEAPON.mag && weapon.reserve > 0) { weapon.reloading = WEAPON.reload; audio.play('reload'); player.model.reload(WEAPON.reload); }
      if (input.fire && weapon.cooldown <= 0 && weapon.reloading <= 0) {
        if (weapon.ammo > 0) shoot(time); else { weapon.cooldown = 0.25; audio.play('empty'); if (weapon.reserve > 0) { weapon.reloading = WEAPON.reload; audio.play('reload'); player.model.reload(WEAPON.reload); } }
      }
    }
    for (const e of enemies) updateEnemy(e, dt, time);
    hud.ammo(weapon.ammo, weapon.reserve, weapon.reloading > 0);
  }

  function shoot(time) {
    weapon.cooldown = 60 / WEAPON.rpm; weapon.ammo--; weapon.kick = Math.min(1, weapon.kick + 0.35);
    player.model.kick(); audio.play('shot', { volume: 0.9 });
    // Le recul fait monter la visée ; la dispersion grandit en courant, baisse en visant.
    player.state.pitch += WEAPON.recoil * (0.6 + Math.random() * 0.6); player.state.yaw += (Math.random() - 0.5) * WEAPON.recoil * 0.6;
    const spread = WEAPON.spread * (1 + player.state.speed * 0.25 + weapon.kick) * (1 - player.state.aimBlend * 0.75);
    camera.getWorldDirection(dir); dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread; dir.normalize();
    const from = camera.position.clone();
    const hit = cast(from, dir, WEAPON.range, player.collider);
    if (player.state.first) muzzle.copy(from).addScaledVector(dir, 0.6).add(v1.set(0, -0.12, 0)); else player.model.muzzle.getWorldPosition(muzzle);
    fx.muzzle(muzzle);
    const end = hit ? hit.point : from.clone().addScaledVector(dir, WEAPON.range);
    fx.tracer(muzzle.clone(), end);
    alertAll(player.position(), 35);
    if (!hit) return;
    const e = byCollider.get(hit.collider.handle);
    if (e && e.alive) { hurtEnemy(e, hit.point, dir); return; }
    fx.sparks(hit.point, hit.normal); fx.decal(hit.point, hit.normal);
    const parent = hit.collider.parent();
    if (parent && parent.isDynamic()) parent.applyImpulseAtPoint({ x: dir.x * 3, y: dir.y * 3 + 0.6, z: dir.z * 3 }, hit.point, true);
  }

  // Une balle qui touche un ennemi. Toute réaction au coup (repli, cri,
  // riposte) se met ici : l'essai automatique passe par cette même fonction
  // (drill, ci-dessous), comme une vraie balle.
  function hurtEnemy(e, point, dir) {
    const head = point.y > e.body.translation().y + 0.55;
    e.health -= WEAPON.damage * (head ? WEAPON.headshot : 1); e.model.hit();
    fx.blood(point, dir.clone().negate());
    if (e.state !== 'attack') { e.state = 'attack'; e.seen = 1; e.lastKnown.copy(player.chest()); }
    if (e.health <= 0) { e.alive = false; pw.removeCollider(e.collider, false); byCollider.delete(e.collider.handle); hud.hit(true, head); audio.play('kill'); hud.kills(enemies.filter((x) => !x.alive).length, enemies.length); }
    else { hud.hit(false, head); audio.play('hit'); }
  }

  // L'exercice de l'essai automatique (02/12/2026) : un essai qui ne fait
  // qu'appuyer sur des touches ne touche jamais personne, et un bug dans la
  // réaction au coup passait. Chaque ennemi prend une balle au torse, puis le
  // premier est abattu ; la partie continue, et l'essai lit les erreurs.
  function drill() {
    const alive = enemies.filter((e) => e.alive);
    for (const e of alive) {
      const t = e.body.translation(), from = player.chest();
      const point = new THREE.Vector3(t.x, t.y + 0.3, t.z);
      hurtEnemy(e, point, point.clone().sub(from).normalize());
    }
    const first = alive.find((e) => e.alive);
    for (let i = 0; first && first.alive && i < 50; i++) { const t = first.body.translation(); hurtEnemy(first, new THREE.Vector3(t.x, t.y + 0.3, t.z), new THREE.Vector3(0, 0, 1)); }
    return { hit: alive.length, killed: alive.filter((e) => !e.alive).length };
  }

  function reset() {
    for (const e of enemies) { scene.remove(e.model.root); e.model.dispose(); if (e.alive) pw.removeCollider(e.collider, false); pw.removeRigidBody(e.body); pw.removeCharacterController(e.ctl); }
    enemies.length = 0; byCollider.clear();
    weapon.ammo = WEAPON.mag; weapon.reserve = WEAPON.reserve; weapon.reloading = 0;
    world.spawns.forEach((s, i) => spawnEnemy(s, i));
    hud.kills(0, enemies.length);
  }

  return { update, reset, drill, enemies, weapon, remaining: () => enemies.filter((e) => e.alive).length };
}
