// Copies the pinned web engines from node_modules into the layout every game
// uses under vendor/ (instance Dockerfile, 30/11/2026). The licences go with them.
import fs from 'node:fs';
import path from 'node:path';

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error('usage: copy-vendor.mjs <node_modules> <vendor>');
const copy = (a, b) => { fs.mkdirSync(path.dirname(path.join(to, b)), { recursive: true }); fs.cpSync(path.join(from, a), path.join(to, b), { recursive: true }); };
copy('three/build/three.module.js', 'three/three.module.js');
copy('three/build/three.core.js', 'three/three.core.js');
copy('three/examples/jsm', 'three/addons');
copy('three/LICENSE', 'three/LICENSE');
copy('postprocessing/build/index.js', 'postprocessing/index.js');
copy('postprocessing/LICENSE.md', 'postprocessing/LICENSE.md');
copy('@dimforge/rapier3d-compat/dist/rapier.mjs', 'rapier/rapier.mjs');
copy('@dimforge/rapier3d-compat/LICENSE', 'rapier/LICENSE');
copy('phaser/dist/phaser.min.js', 'phaser/phaser.min.js');
copy('phaser/LICENSE.md', 'phaser/LICENSE.md');
console.log(`vendor ready in ${to}`);
