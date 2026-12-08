// Trees: every tree is an instance of a low-detail model in its chunk; the ones near the
// rider are swapped (scale to zero there) for a detailed instance in a small global pool.
import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const NEAR = 105, FAR = 120, CAP = 260;

export class Forest {
  constructor(scene, models, kinds) {
    // kinds: [{ hi: 'spruce_a', lo: 'spruce_a_lod1', height: 12 }, ...]
    this.scene = scene; this.kinds = kinds.filter((k) => models[k.hi] && models[k.lo]).map((k) => ({ ...k, hiM: models[k.hi][0], loM: models[k.lo][0] }));
    this.ok = this.kinds.length > 0;
    this.chunks = new Map();
    this.pool = this.kinds.map((k) => {
      const im = new THREE.InstancedMesh(k.hiM.geo, k.hiM.mat, CAP);
      im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im;
    });
    this.frame = 0;
  }
  matrix(t, k) { const s = t.o.h / k.height; return M.compose(P.set(t.o.x, t.o.y - 0.25 * s, t.o.z), Q.setFromAxisAngle(UP, t.o.rot), S.set(s * t.o.s, s, s * t.o.s)); }
  addChunk(b, trees, grp) {
    const rec = { b, trees: [], meshes: [] };
    this.kinds.forEach((k, ki) => {
      const mine = trees.filter((o) => ((o.rot * 1000) | 0) % this.kinds.length === ki);
      if (!mine.length) return;
      const im = new THREE.InstancedMesh(k.loM.geo, k.loM.mat, mine.length);
      mine.forEach((o, i) => { const t = { o, ki, im, i, near: false }; im.setMatrixAt(i, this.matrix(t, k)); rec.trees.push(t); });
      im.castShadow = true; im.receiveShadow = false; im.computeBoundingSphere();
      grp.add(im); rec.meshes.push(im);
    });
    this.chunks.set(b, rec);
    return rec;
  }
  dropChunk(b) { this.chunks.delete(b); }
  update(x, z, bucket, cam) {
    if (!this.ok || this.frame++ % 2) return;
    const b0 = Math.floor(z / bucket);
    const counts = this.pool.map(() => 0);
    for (const [b, rec] of this.chunks) {
      const close = b >= b0 - 1 && b <= b0 + 1;
      let dirty = false;
      for (const t of rec.trees) {
        const dx = t.o.x - x, dz = t.o.z - z, d2 = dx * dx + dz * dz;
        const want = close && d2 < (t.near ? FAR * FAR : NEAR * NEAR) && dz > -40 && counts[t.ki] < CAP;
        // a tree the camera is about to pass through is not drawn at all
        // (nearest point on the camera-to-rider line, so nothing stands between the two either)
        let hide = false;
        if (want && d2 < 400) {
          const sx = x - cam.x, sz = z - cam.z, u = Math.max(0, Math.min(1, ((t.o.x - cam.x) * sx + (t.o.z - cam.z) * sz) / (sx * sx + sz * sz + 1e-6)));
          const cx = t.o.x - cam.x - sx * u, cz = t.o.z - cam.z - sz * u, r = 1.2 + t.o.h * 0.2;
          hide = cx * cx + cz * cz < r * r * (1 - u * 0.55);
        }
        if (want && !hide) { this.pool[t.ki].setMatrixAt(counts[t.ki]++, this.matrix(t, this.kinds[t.ki])); }
        if (want !== t.near) { t.near = want; t.im.setMatrixAt(t.i, want ? ZERO : this.matrix(t, this.kinds[t.ki])); t.im.instanceMatrix.needsUpdate = true; dirty = true; }
      }
    }
    this.pool.forEach((im, i) => { im.count = counts[i]; im.instanceMatrix.needsUpdate = true; });
  }
}
