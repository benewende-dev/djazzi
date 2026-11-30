import * as THREE from 'three';
import { makeSoldier } from './characters.js';

// Le joueur : un corps cinématique Rapier mené par le contrôleur de personnage
// (marches, pentes, collage au sol), une caméra à l'épaule qui ne traverse pas
// les murs, et la vue à la première personne (touche V).

const WALK = 4.6, SPRINT = 7.4, AIM = 2.6, JUMP = 6.2, GRAVITY = -20, HEIGHT = 1.8, RADIUS = 0.35;
const SHOULDER = new THREE.Vector3(0.95, 1.7, -3.3) // assez à droite pour que le personnage ne cache pas le réticule, FIRST = new THREE.Vector3(0, 1.62, 0.1);

export function createPlayer({ scene, camera, RAPIER, physics, spawn, look, kit = null }) {
  const world = physics.world;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + HEIGHT / 2 + 0.2, spawn.z));
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(HEIGHT / 2 - RADIUS, RADIUS), body);
  const controller = world.createCharacterController(0.02);
  controller.enableAutostep(0.45, 0.25, true); controller.enableSnapToGround(0.4);
  controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(48)); controller.setApplyImpulsesToDynamicBodies(true);

  const model = makeSoldier({ uniform: look.playerUniform ?? '#4f5a3c', accent: look.accent ?? '#F2B544' }, kit);
  scene.add(model.root);

  const state = { yaw: Math.PI, pitch: -0.05, vy: 0, grounded: false, first: false, health: 100, lastHurt: -99, aimBlend: 0, speed: 0, stepT: 0, alive: true };
  const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), desired = new THREE.Vector3(), tmp = new THREE.Vector3();
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

  function position() { const t = body.translation(); return tmp.set(t.x, t.y - HEIGHT / 2, t.z); }

  function update(dt, input, time, audio) {
    if (!state.alive) { model.animate(dt, { dying: true }); placeCamera(dt); return; }
    state.yaw -= input.look.x; state.pitch = THREE.MathUtils.clamp(state.pitch - input.look.y, -1.25, 1.2);
    if (input.view) state.first = !state.first;
    state.aimBlend = THREE.MathUtils.damp(state.aimBlend, input.aim ? 1 : 0, 14, dt);

    fwd.set(Math.sin(state.yaw), 0, Math.cos(state.yaw)); right.set(-fwd.z, 0, fwd.x);
    const speed = input.aim ? AIM : input.sprint && input.move.y > 0.2 ? SPRINT : WALK;
    desired.set(0, 0, 0).addScaledVector(fwd, input.move.y * speed).addScaledVector(right, input.move.x * speed);
    if (state.grounded && input.jump) state.vy = JUMP;
    state.vy = state.grounded && state.vy < 0 ? -1 : state.vy + GRAVITY * dt;
    desired.y = state.vy; desired.multiplyScalar(dt);

    controller.computeColliderMovement(collider, desired);
    const mv = controller.computedMovement(), t = body.translation();
    body.setNextKinematicTranslation({ x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z });
    state.grounded = controller.computedGrounded();
    if (state.grounded && state.vy > 0 && mv.y < desired.y * 0.5) state.vy = 0;
    state.speed = Math.hypot(mv.x, mv.z) / Math.max(dt, 1e-4);
    if (state.grounded && state.speed > 1) { state.stepT -= dt * state.speed; if (state.stepT <= 0) { state.stepT = 2.4; audio.play('step', { volume: 0.5 }); } }
    if (t.y < -30) hurt(999, time);

    // Santé : elle remonte après 4 s sans blessure.
    if (time - state.lastHurt > 4 && state.health < 100) state.health = Math.min(100, state.health + 18 * dt);

    model.root.position.set(t.x + mv.x, t.y + mv.y - HEIGHT / 2, t.z + mv.z);
    model.root.rotation.y = state.yaw;
    model.root.visible = !state.first;
    model.animate(dt, { speed: state.speed, aimPitch: state.pitch, airborne: !state.grounded });
    placeCamera(dt);
  }

  function placeCamera(dt) {
    const p = model.root.position, offs = state.first ? FIRST : SHOULDER;
    const zoom = state.first ? 0 : state.aimBlend * 1.3;
    const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw);
    camTarget.set(p.x, p.y + offs.y, p.z);
    // Le pivot est à l'épaule ; la caméra recule le long de la visée.
    const back = offs.z + zoom, side = offs.x;
    const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
    camPos.set(camTarget.x + sy * back * cp - cy * side, camTarget.y + sp * back, camTarget.z + cy * back * cp + sy * side);
    if (!state.first) {
      // Un mur entre l'épaule et la caméra la rapproche.
      tmp.copy(camPos).sub(camTarget); const dist = tmp.length(); tmp.normalize();
      ray.origin = { x: camTarget.x, y: camTarget.y, z: camTarget.z }; ray.dir = { x: tmp.x, y: tmp.y, z: tmp.z };
      const hit = world.castRay(ray, dist, true, undefined, undefined, collider);
      if (hit) { const toi = hit.timeOfImpact ?? hit.toi; camPos.copy(camTarget).addScaledVector(tmp, Math.max(0.3, toi - 0.25)); }
    }
    camera.position.copy(camPos);
    camera.lookAt(tmp.set(camTarget.x + sy * 50 * Math.cos(state.pitch) - cy * side, camTarget.y + Math.sin(state.pitch) * 50, camTarget.z + cy * 50 * Math.cos(state.pitch) + sy * side));
    camera.fov = THREE.MathUtils.lerp(look.fov ?? 70, (look.fov ?? 70) * 0.72, state.aimBlend); camera.updateProjectionMatrix();
  }

  function hurt(amount, time) { if (!state.alive) return; state.health -= amount; state.lastHurt = time; model.hit(); if (state.health <= 0) { state.health = 0; state.alive = false; } }

  function reset(at) { body.setTranslation({ x: at.x, y: at.y + HEIGHT / 2 + 0.2, z: at.z }, true); state.health = 100; state.alive = true; state.vy = 0; state.yaw = Math.PI; state.pitch = -0.05; model.reset(); }

  return { state, model, body, collider, update, hurt, reset, position, chest: () => new THREE.Vector3(model.root.position.x, model.root.position.y + 1.35, model.root.position.z) };
}
