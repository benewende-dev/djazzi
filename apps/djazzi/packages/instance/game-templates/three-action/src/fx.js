import * as THREE from 'three';

// Les effets : éclair de bouche, traçantes, étincelles et poussière à
// l'impact, traces sur les murs. Tout vient de réserves fixes : aucune
// allocation pendant un combat, donc pas d'à-coups du ramasse-miettes.

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,220,150,.9)'); grd.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

export function createFx(scene) {
  const glow = glowTexture();
  // Éclair : une lumière brève et deux sprites croisés.
  const flashLight = new THREE.PointLight('#ffb36b', 0, 9, 2); scene.add(flashLight);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffd49a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flash.scale.setScalar(0.6); flash.visible = false; scene.add(flash);
  let flashT = 0;

  // Traçantes : des segments étirés, additifs.
  const tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1, true); tracerGeo.translate(0, 0.5, 0); tracerGeo.rotateX(Math.PI / 2);
  const tracers = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: '#ffe0a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); return { m, life: 0 }; });
  let tracerI = 0;

  // Particules : un seul nuage de points, réutilisé.
  const N = 400, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), size = new Float32Array(N);
  const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pgeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(pgeo, new THREE.PointsMaterial({ size: 0.09, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  points.frustumCulled = false; scene.add(points);
  const dustGeo = new THREE.BufferGeometry(), dpos = new Float32Array(N * 3), dvel = new Float32Array(N * 3), dlife = new Float32Array(N);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.35, map: glow, color: '#b8a58a', transparent: true, opacity: 0.35, depthWrite: false }));
  dust.frustumCulled = false; scene.add(dust);
  let pi = 0, di = 0;
  for (let i = 0; i < N; i++) { pos[i * 3 + 1] = -999; dpos[i * 3 + 1] = -999; }

  // Traces d'impact sur les surfaces.
  const decalGeo = new THREE.CircleGeometry(0.07, 8), decalMat = new THREE.MeshBasicMaterial({ color: '#1a1410', transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const decals = new THREE.InstancedMesh(decalGeo, decalMat, 120); decals.count = 0; scene.add(decals);
  let decalI = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1), tmp = new THREE.Vector3();

  return {
    muzzle(at) { flash.position.copy(at); flash.material.rotation = Math.random() * 6; flash.scale.setScalar(0.45 + Math.random() * 0.35); flash.visible = true; flashLight.position.copy(at); flashLight.intensity = 30; flashT = 0.05; },
    tracer(from, to) { const t = tracers[tracerI++ % tracers.length], d = from.distanceTo(to); t.m.position.copy(from); t.m.lookAt(to); t.m.scale.set(1, 1, d); t.m.material.opacity = 0.9; t.m.visible = true; t.life = 0.06; },
    sparks(at, normal, { count = 10, color = '#ffc070', speed = 6 } = {}) {
      const c = new THREE.Color(color);
      for (let k = 0; k < count; k++) { const i = pi++ % N; tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.9).add(normal).normalize().multiplyScalar(speed * (0.4 + Math.random()));
        pos.set([at.x, at.y, at.z], i * 3); vel.set([tmp.x, tmp.y, tmp.z], i * 3); col.set([c.r, c.g, c.b], i * 3); life[i] = 0.25 + Math.random() * 0.3; size[i] = 1; }
      for (let k = 0; k < 4; k++) { const i = di++ % N; dpos.set([at.x, at.y, at.z], i * 3); dvel.set([normal.x * 0.8 + (Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.5, normal.z * 0.8 + (Math.random() - 0.5) * 0.6], i * 3); dlife[i] = 0.9 + Math.random() * 0.6; }
    },
    blood(at, dir) { this.sparks(at, dir, { count: 14, color: '#8a1a14', speed: 3 }); },
    decal(at, normal) { q.setFromUnitVectors(Z, normal); m4.compose(tmp.copy(at).addScaledVector(normal, 0.01), q, one); decals.setMatrixAt(decalI++ % 120, m4); decals.count = Math.min(120, decalI); decals.instanceMatrix.needsUpdate = true; },
    update(dt) {
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) { flash.visible = false; flashLight.intensity = 0; } }
      for (const t of tracers) if (t.life > 0) { t.life -= dt; t.m.material.opacity = Math.max(0, t.life / 0.06); if (t.life <= 0) t.m.visible = false; }
      for (let i = 0; i < N; i++) {
        if (life[i] > 0) { life[i] -= dt; vel[i * 3 + 1] -= 14 * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; const f = Math.max(0, life[i] * 3); col[i * 3] *= 0.97; col[i * 3 + 1] *= 0.93; col[i * 3 + 2] *= 0.9; if (life[i] <= 0 || f <= 0) pos[i * 3 + 1] = -999; }
        if (dlife[i] > 0) { dlife[i] -= dt; dpos[i * 3] += dvel[i * 3] * dt; dpos[i * 3 + 1] += dvel[i * 3 + 1] * dt; dpos[i * 3 + 2] += dvel[i * 3 + 2] * dt; dvel[i * 3 + 1] *= 0.96; if (dlife[i] <= 0) dpos[i * 3 + 1] = -999; }
      }
      pgeo.attributes.position.needsUpdate = pgeo.attributes.color.needsUpdate = true; dustGeo.attributes.position.needsUpdate = true;
    },
  };
}
