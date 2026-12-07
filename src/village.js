// The village, the brazier and the summit shrine, plus the fires and the ending's
// wave of lit windows. Presentation only.
import * as THREE from 'three';
import * as C from './course.js';
import { mulberry32, clamp } from './noise.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const rnd = mulberry32(777);

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,230,170,1)'); gr.addColorStop(0.35, 'rgba(255,140,40,0.55)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// A small fire: additive billboards that rise and shrink, a few sparks, and a flickering light.
export class Fire {
  constructor(scene, pos, size, lightPower) {
    this.pos = pos.clone(); this.size = size; this.level = 0; this.target = 0; this.t = rnd() * 10; this.lightPower = lightPower;
    this.n = 16;
    this.sprites = [];
    const mat = new THREE.SpriteMaterial({ map: Fire.tex || (Fire.tex = glowTex()), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    for (let i = 0; i < this.n; i++) {
      const s = new THREE.Sprite(mat.clone()); s.userData = { ph: i / this.n, ox: (rnd() - 0.5), oz: (rnd() - 0.5), sp: 0.7 + rnd() * 0.6, spark: i >= 11 };
      s.renderOrder = 7; scene.add(s); this.sprites.push(s);
    }
    this.light = new THREE.PointLight(0xff8a30, 0, 60, 1.6); this.light.position.copy(pos).y += size * 0.6; scene.add(this.light);
  }
  set(on) { this.target = on ? 1 : 0; }
  update(dt) {
    this.t += dt; this.level += (this.target - this.level) * (1 - Math.exp(-dt * 1.4));
    const L = this.level, sz = this.size;
    for (const s of this.sprites) {
      const u = s.userData, f = (this.t * u.sp * (u.spark ? 0.45 : 0.9) + u.ph) % 1;
      if (u.spark) {
        s.position.set(this.pos.x + u.ox * sz * (0.3 + f * 1.6) + Math.sin(this.t * 3 + u.ph * 9) * 0.2 * sz, this.pos.y + f * sz * 4.2, this.pos.z + u.oz * sz * (0.3 + f * 1.6));
        s.scale.setScalar(sz * 0.09 * L); s.material.opacity = (1 - f) * L;
      } else {
        s.position.set(this.pos.x + u.ox * sz * 0.55 * (1 - f), this.pos.y + sz * (0.1 + f * 1.5), this.pos.z + u.oz * sz * 0.55 * (1 - f));
        s.scale.setScalar(sz * (1.15 - f * 0.85) * (0.4 + 0.6 * L)); s.material.opacity = Math.sin(Math.min(1, f * 4) * 1.57) * (1 - f) * 0.85 * L;
      }
    }
    this.light.intensity = this.lightPower * L * (0.8 + 0.2 * Math.sin(this.t * 11) * Math.sin(this.t * 7.3));
  }
}

export class Village {
  constructor(scene, models) {
    this.scene = scene; this.windows = null; this.wave = -1; this.houses = C.houses;
    const place = (parts, list, fn, yOff = 0) => {
      const out = [];
      for (const p of parts || []) {
        const glow = /WindowGlow|FlameBowl/.test(p.mat.name);
        const im = new THREE.InstancedMesh(p.geo, glow ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : p.mat, list.length);
        list.forEach((o, i) => { fn(o); im.setMatrixAt(i, M); if (glow) im.setColorAt(i, Village.DIM); });
        im.castShadow = !glow; im.receiveShadow = !glow; im.frustumCulled = false; scene.add(im);
        if (glow) out.push(im);
      }
      return out;
    };
    this.windows = place(models.chalet, this.houses, (o) => M.compose(P.set(o.x, o.y - 0.35, o.z), Q.setFromAxisAngle(UP, o.rot), S.set(o.s, o.s, o.s)))[0];
    this.bowl = place(models.brazier, [C.BRAZIER], (o) => M.compose(P.set(o.x, o.y - 0.1, o.z), Q.identity(), S.set(1, 1, 1)))[0];
    const sb = place(models.shrine, [C.SHRINE], (o) => M.compose(P.set(o.x, o.y - 0.15, o.z), Q.setFromAxisAngle(UP, 0.5), S.set(1, 1, 1)))[0];
    if (sb) { sb.setColorAt(0, Village.LIT); sb.instanceColor.needsUpdate = true; }
    this.fire = new Fire(scene, new THREE.Vector3(C.BRAZIER.x, C.BRAZIER.y + 1.85, C.BRAZIER.z), 2.3, 70);
    this.shrineFire = new Fire(scene, new THREE.Vector3(C.SHRINE.x, C.SHRINE.y + 1.7, C.SHRINE.z), 0.7, 40);
    this.shrineFire.set(true); this.shrineFire.level = 1;
    this.col = new THREE.Color();
    this.reset();
  }
  reset() {
    this.wave = -1; this.fire.set(false); this.fire.level = 0;
    if (this.windows) { this.houses.forEach((h, i) => this.windows.setColorAt(i, Village.DIM)); this.windows.instanceColor.needsUpdate = true; }
    if (this.bowl) { this.bowl.setColorAt(0, Village.DIM); this.bowl.instanceColor.needsUpdate = true; }
  }
  ignite() { this.wave = 0; this.fire.set(true); if (this.bowl) { this.bowl.setColorAt(0, Village.LIT); this.bowl.instanceColor.needsUpdate = true; } }
  update(dt) {
    this.fire.update(dt); this.shrineFire.update(dt);
    if (this.wave >= 0 && this.wave < 200 && this.windows) {
      this.wave += dt * 26; // metres per second outward from the brazier
      this.houses.forEach((h, i) => {
        const d = Math.hypot(h.x - C.BRAZIER.x, h.z - C.BRAZIER.z);
        const k = clamp((this.wave - d) / 14, 0, 1);
        this.windows.setColorAt(i, this.col.copy(Village.DIM).lerp(Village.LIT, k));
      });
      this.windows.instanceColor.needsUpdate = true;
    }
  }
}
Village.DIM = new THREE.Color().setRGB(0.10, 0.07, 0.05);
Village.LIT = new THREE.Color().setRGB(3.0, 1.7, 0.6);
