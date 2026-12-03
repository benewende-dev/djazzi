import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { canvasTex } from './toon.js';

// Le rendu : ciel peint en trois tons, nuages en deux tons, lumière froide de
// fin de journée, puis halo des lumières, flou de profondeur réglé sur
// l'héroïne et une tonalité neutre qui garde les couleurs franches. Le ciel
// passe à la nuit pendant la partie (`setDusk`). Chaque niveau de qualité garde
// le même cadrage ; les reflets du sol, la pluie et l'herbe suivent aussi
// (world.js, rain.js).

export const QUALITY = {
  low: { ratio: 0.75, shadow: 1024, reflect: 0, bloom: false, dof: false, rain: 0.4, grass: 0.35 },
  medium: { ratio: 1, shadow: 1024, reflect: 0.35, bloom: true, dof: false, rain: 0.7, grass: 0.6 },
  high: { ratio: 1.5, shadow: 2048, reflect: 0.5, bloom: true, dof: true, rain: 1, grass: 1 },
  ultra: { ratio: 2, shadow: 2048, reflect: 0.75, bloom: true, dof: true, rain: 1, grass: 1 },
};

export function createRenderer(canvas, look, rand) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const fogDay = new THREE.Color(look.fog ?? '#857fa6'), fogNight = new THREE.Color('#2a2747');
  scene.fog = new THREE.Fog(fogDay.clone(), look.fogNear ?? 30, look.fogFar ?? 115);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 420);

  const DAY = (look.sky ?? ['#2e3970', '#7b76a8', '#eaa9a2']).map((c) => new THREE.Color(c));
  const NIGHT = ['#10132e', '#2a2b58', '#5a4776'].map((c) => new THREE.Color(c));
  const skyU = { top: { value: DAY[0].clone() }, mid: { value: DAY[1].clone() }, low: { value: DAY[2].clone() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.1 ? mix(mid, top, smoothstep(0.1, 0.65, h)) : mix(low, mid, smoothstep(-0.04, 0.1, h)); gl_FragColor = vec4(c, 1.0); }',
  }));
  sky.frustumCulled = false;
  scene.add(sky);

  // Nuages peints : des disques en deux tons, comme un décor de dessin animé. Ils font le tour de la rue.
  const clouds = new THREE.Group(); scene.add(clouds);
  for (let i = 0; i < 14; i++) {
    const tex = canvasTex(512, 256, (g, w, h) => {
      const puffs = [];
      for (let k = 0; k < 13; k++) { const r = 34 + rand() * 58; puffs.push([60 + rand() * (w - 120), h - 40 - rand() * 70 - r * 0.4, r]); }
      g.fillStyle = '#b4abd3'; for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#f1dfe6'; for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x - r * 0.12, y - r * 0.2, r * 0.82, 0, Math.PI * 2); g.fill(); }
      g.clearRect(0, h - 38, w, 38);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true }));
    const k = 34 + rand() * 26, a = rand() * Math.PI * 2, d = 180 + rand() * 40;
    s.scale.set(k, k / 2, 1);
    s.position.set(Math.cos(a) * d, 34 + rand() * 50, Math.sin(a) * d);
    s.userData = { a, d, speed: 0.004 + rand() * 0.004 };
    clouds.add(s);
  }

  const hemi = new THREE.HemisphereLight('#aab4ff', '#4c3c5e', look.hemi ?? 1);
  const sun = new THREE.DirectionalLight(new THREE.Color(look.sunColor ?? '#ffd6c2'), look.sunIntensity ?? 1.5);
  const sunOffset = new THREE.Vector3(22, 30, 16);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 120 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), look.bloom ?? 0.38, 0.45, 0.96);
  composer.addPass(bloom);
  // Ouverture choisie pour une rue d'une dizaine de mètres : le fond floute, l'héroïne reste nette.
  const bokeh = new BokehPass(scene, camera, { focus: 6, aperture: 0.0007, maxblur: 0.008 });
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());

  let quality = QUALITY.high;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  function setQuality(name) {
    quality = QUALITY[name] ?? QUALITY.high;
    const ratio = Math.min(devicePixelRatio || 1, quality.ratio);
    renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio);
    sun.shadow.mapSize.set(quality.shadow, quality.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null;
    bloom.enabled = quality.bloom; bokeh.enabled = quality.dof;
    resize();
    return quality;
  }

  const base = { hemi: look.hemi ?? 1, sun: look.sunIntensity ?? 1.5 };
  /** 0 = fin d'après-midi, 1 = nuit tombée. */
  function setDusk(k) {
    skyU.top.value.copy(DAY[0]).lerp(NIGHT[0], k); skyU.mid.value.copy(DAY[1]).lerp(NIGHT[1], k); skyU.low.value.copy(DAY[2]).lerp(NIGHT[2], k);
    scene.fog.color.copy(fogDay).lerp(fogNight, k);
    hemi.intensity = base.hemi * (1 - 0.45 * k); sun.intensity = base.sun * (1 - 0.7 * k);
    for (const c of clouds.children) c.material.color.setScalar(1 - 0.55 * k);
  }
  /** Les ombres suivent l'héroïne le long de la rue. */
  function follow(p) {
    sun.target.position.set(p.x, 0, 0);
    sun.position.copy(sun.target.position).add(sunOffset);
    sky.position.set(camera.position.x, 0, camera.position.z);
  }
  function update(dt) {
    for (const c of clouds.children) { c.userData.a += c.userData.speed * dt; c.position.x = camera.position.x + Math.cos(c.userData.a) * c.userData.d; c.position.z = Math.sin(c.userData.a) * c.userData.d; }
  }
  return {
    renderer, scene, camera, setQuality, setDusk, follow, update,
    get quality() { return quality; },
    focus: (point) => { bokeh.uniforms.focus.value = camera.position.distanceTo(point); },
    render: (dt) => composer.render(dt),
  };
}
