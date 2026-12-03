import * as THREE from 'three';

// Le style dessin animé (maquette « Rue sous la pluie », validée le 03/12/2026) :
// ombres en trois aplats, contours à l'encre, couleurs peintes. Chaque objet du
// décor passe par `part()` pour avoir le même trait ; les contours se coupent
// d'un coup avec `setOutlines` (game.json → look.outline).

export const gradientMap = (() => {
  const t = new THREE.DataTexture(new Uint8Array([72, 150, 215, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();

const INK = new THREE.Color('#1e1c35');
// Contour des formes rondes : la même forme gonflée le long des normales, vue de dos.
const hullMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
hullMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.013;'); };
// Contour des formes à angles (immeubles, garde-corps) : leurs arêtes.
const edgeMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.8 });
const outlines = [];
export function setOutlines(on) { for (const o of outlines) o.visible = on; }

export function toon(color, o = {}) {
  return new THREE.MeshToonMaterial({
    color: new THREE.Color(color), gradientMap,
    map: o.map ?? null, emissive: new THREE.Color(o.emissive ?? '#000000'), emissiveMap: o.emissiveMap ?? null, emissiveIntensity: o.ei ?? 1,
    transparent: !!o.transparent, opacity: o.opacity ?? 1, alphaMap: o.alphaMap ?? null, side: o.side ?? THREE.FrontSide,
  });
}

/** Ajoute une forme au décor ; `outline` vaut 'hull' (rond), 'edges' (angles) ou rien. */
export function part(geo, material, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, parent, cast = true, receive = true, outline = null } = {}) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  parent.add(mesh);
  if (outline === 'hull') { const h = new THREE.Mesh(geo, hullMat); mesh.add(h); outlines.push(h); }
  if (outline === 'edges') { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat); mesh.add(e); outlines.push(e); }
  return mesh;
}

/** Une texture dessinée au canvas : enseignes, façades, nuages. Rien n'est téléchargé. */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Hasard reproductible : la même graine (game.json → seed) donne la même rue. */
export function rng(seed) {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
