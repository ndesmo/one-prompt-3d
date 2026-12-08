// Model loading. Every GLB under public/models is built by a script in blender/.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lit } from './atmo.js';

const loader = new GLTFLoader();
// spruce needles are near-black in the model; lift them to a readable blue-green
const needles = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb += vec3(0.035, 0.085, 0.075) * (1.0 - smoothstep(0.08, 0.45, diffuseColor.g));`);
};
needles.key = 'needles';
export async function loadGLB(name) {
  const gltf = await loader.loadAsync(`./models/${name}.glb`);
  gltf.scene.updateMatrixWorld(true);
  return gltf;
}
// a GLB that is one static mesh: geometry in world space plus its (lit) material
export async function loadStatic(name) {
  try {
    const gltf = await loadGLB(name);
    const parts = [];
    gltf.scene.traverse((o) => { if (o.isMesh) parts.push(o); });
    return parts.map((m) => {
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      const mat = m.material; mat.name = mat.name || name;
      if (mat.isMeshStandardMaterial) { mat.envMapIntensity = 0; mat.metalness = Math.min(mat.metalness, 0.6); lit(mat, /Spruce/.test(mat.name) ? needles : undefined); }
      if (mat.name === 'Granite') mat.color.setScalar(1.7);
      return { geo, mat, name: m.name };
    });
  } catch (e) { console.warn('model missing: ' + name); return null; }
}
export async function loadAll(names) {
  const out = {};
  await Promise.all(names.map(async (n) => { out[n] = await loadStatic(n); }));
  return out;
}
