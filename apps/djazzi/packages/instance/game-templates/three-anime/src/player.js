import * as THREE from 'three';
import { createGirl } from './girl.js';

// L'héroïne et la caméra qui la suit, à l'épaule. On avance par rapport à
// la caméra ; elle se tourne doucement vers où elle va. Maj (ou le joystick
// poussé à fond) fait courir. La caméra tourne à la souris, au doigt ou à la
// manette, sans passer sous le sol.

const WALK = 2.4, RUN = 4.2, RADIUS = 0.25, DIST = 4.6;

export function createPlayer({ scene, camera, world, groundY, spawn, colors }) {
  const girl = createGirl(scene, colors);
  const state = { position: new THREE.Vector3(), heading: 0, yaw: 0, pitch: 0.22, speed: 0 };
  const target = new THREE.Vector3(), head = new THREE.Vector3();
  let stepT = 0;

  function reset() {
    state.position.copy(spawn.position); state.heading = spawn.heading; state.yaw = spawn.heading + Math.PI; state.pitch = 0.22; state.speed = 0;
    place(0);
  }
  function place(bob) {
    girl.root.position.set(state.position.x, state.position.y + bob, state.position.z);
    girl.root.rotation.y = state.heading;
  }

  function update(dt, input, audio) {
    state.yaw -= input.look.x; state.pitch = Math.min(0.9, Math.max(0.02, state.pitch + input.look.y));
    const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
    const mx = fx * input.move.y + -fz * input.move.x, mz = fz * input.move.y + fx * input.move.x;
    const amount = Math.min(1, Math.hypot(input.move.x, input.move.y));
    const want = amount * (input.sprint ? RUN : WALK);
    state.speed += (want - state.speed) * Math.min(1, dt * 10);
    if (amount > 0.05) {
      const len = Math.hypot(mx, mz);
      state.position.x += (mx / len) * state.speed * dt; state.position.z += (mz / len) * state.speed * dt;
      let turn = Math.atan2(mx, mz) - state.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      state.heading += turn * Math.min(1, dt * 10);
    }
    world.collide(state.position, RADIUS);
    // Monter une bordure de trottoir sans saut : la hauteur suit vite le sol.
    const floor = groundY(state.position.x, state.position.z);
    state.position.y += (floor - state.position.y) * Math.min(1, dt * 18);
    const bob = girl.pose(dt, state.speed);
    place(bob);

    stepT -= dt * state.speed;
    if (state.speed > 0.4 && stepT <= 0) { stepT = 0.72; audio.play('step', { volume: 0.6 }); }
  }

  /** La caméra derrière l'épaule ; la pluie, les ombres et le flou se règlent sur elle. */
  function frame(dt) {
    target.set(state.position.x, state.position.y + 1.35, state.position.z);
    const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
    const want = new THREE.Vector3(target.x + Math.sin(state.yaw) * DIST * cp, target.y + DIST * sp, target.z + Math.cos(state.yaw) * DIST * cp);
    want.y = Math.max(want.y, 0.4);
    camera.position.lerp(want, dt > 0 ? Math.min(1, dt * 8) : 1);
    camera.lookAt(target);
    head.copy(target);
    return head;
  }

  reset();
  return { state, update, frame, reset, get position() { return state.position; }, get heading() { return state.heading; } };
}
