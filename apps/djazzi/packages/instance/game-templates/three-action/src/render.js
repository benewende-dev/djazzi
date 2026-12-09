import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect, HueSaturationEffect, BrightnessContrastEffect } from 'postprocessing';

// Le rendu : lumière physique, ciel atmosphérique qui éclaire aussi les reflets,
// ombres douces qui suivent le joueur, puis la finition (halo, anticrénelage,
// tonalité filmique, vignette). Chaque niveau de qualité garde le même cadrage.

export const QUALITY = {
  low: { ratio: 0.75, shadow: 1024, bloom: false, smaa: false, far: 160 },
  medium: { ratio: 1, shadow: 2048, bloom: true, smaa: false, far: 220 },
  high: { ratio: 1.5, shadow: 2048, bloom: true, smaa: true, far: 300 },
  ultra: { ratio: 2, shadow: 4096, bloom: true, smaa: true, far: 400 },
};

export function createRenderer(canvas, look) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false, stencil: false, depth: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // la tonalité est faite en post-traitement
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(look.fov ?? 70, 1, 0.1, 400);

  // Ciel physique : la même position du soleil éclaire la scène et les reflets.
  const sky = new Sky();
  sky.scale.setScalar(4000);
  const u = sky.material.uniforms;
  u.turbidity.value = look.turbidity ?? 6;
  u.rayleigh.value = look.rayleigh ?? 1.6;
  u.mieCoefficient.value = 0.005;
  u.mieDirectionalG.value = 0.82;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - (look.sunElevation ?? 9)), THREE.MathUtils.degToRad(look.sunAzimuth ?? 200));
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); const envSky = sky.clone(); envSky.material = sky.material; envScene.add(envSky);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = look.envIntensity ?? 0.9;

  scene.fog = new THREE.FogExp2(new THREE.Color(look.fog ?? '#c9a58a'), look.fogDensity ?? 0.0085);

  const sun = new THREE.DirectionalLight(new THREE.Color(look.sunColor ?? '#ffcf9e'), look.sunIntensity ?? 3.2);
  sun.position.copy(sunDir).multiplyScalar(120);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 300;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(look.skyLight ?? '#9fb6d8', look.groundLight ?? '#5a4334', look.hemiIntensity ?? 0.6));

  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({ intensity: look.bloom ?? 0.6, luminanceThreshold: look.bloomThreshold ?? 0.98, luminanceSmoothing: 0.08, mipmapBlur: true, radius: 0.6 }) // seuls les éclairs, lampes et le disque du soleil brillent, pas tout le ciel;
  const smaa = new SMAAEffect({ preset: SMAAPreset.HIGH });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
  const grade = new HueSaturationEffect({ saturation: look.saturation ?? 0.08 });
  const contrast = new BrightnessContrastEffect({ contrast: look.contrast ?? 0.06 });
  const vignette = new VignetteEffect({ darkness: 0.45, offset: 0.32 });
  let pass = null;

  let quality = QUALITY.high;
  function setQuality(name) {
    quality = QUALITY[name] ?? QUALITY.high;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.ratio));
    sun.shadow.mapSize.set(quality.shadow, quality.shadow);
    sun.shadow.map?.dispose(); sun.shadow.map = null;
    camera.far = quality.far; camera.updateProjectionMatrix();
    if (pass) composer.removePass(pass);
    const effects = [...(quality.bloom ? [bloom] : []), tone, grade, contrast, vignette, ...(quality.smaa ? [smaa] : [])];
    pass = new EffectPass(camera, ...effects);
    composer.addPass(pass);
    resize();
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  /** Les ombres suivent ce point (le joueur), calées sur la grille de l'ombre pour ne pas scintiller. */
  function follow(target) {
    const step = 90 / quality.shadow;
    const x = Math.round(target.x / step) * step, z = Math.round(target.z / step) * step;
    sun.target.position.set(x, 0, z);
    sun.position.set(x, 0, z).addScaledVector(sunDir, 120);
  }

  return { renderer, scene, camera, composer, sun, sunDir, setQuality, follow, render: (dt) => composer.render(dt) };
}
