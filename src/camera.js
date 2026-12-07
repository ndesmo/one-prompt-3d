// Chase camera: low, close, opens up with speed, shakes on hits.
import * as THREE from 'three';

const _dir = new THREE.Vector3(), _up = new THREE.Vector3(), _look = new THREE.Vector3(), _want = new THREE.Vector3();

export class ChaseCam {
  constructor(camera) {
    this.cam = camera; this.dir = new THREE.Vector3(1, 0, 0); this.up = new THREE.Vector3(0, 1, 0);
    this.fov = 70; this.shake = 0; this.t = 0; this.snap = true; this.orbit = 0;
  }
  kick(a) { this.shake = Math.min(1.4, this.shake + a); }
  update(ship, pos, yaw, dt, mode) {
    this.t += dt;
    const sp = Math.min(1.4, ship.speed / 100);
    _dir.set(Math.cos(yaw), 0, Math.sin(yaw));
    if (ship.speed > 12) { // lean towards where the ship is actually going, so slides read
      const inv = 1 / ship.speed;
      _dir.x = _dir.x * 0.5 + ship.vel.x * inv * 0.5; _dir.z = _dir.z * 0.5 + ship.vel.z * inv * 0.5;
    }
    _dir.normalize();
    _up.copy(ship.q.U).multiplyScalar(0.6); _up.y += 0.4; _up.normalize();
    const k = this.snap ? 1 : 1 - Math.exp(-7 * dt);
    this.dir.lerp(_dir, k).normalize();
    this.up.lerp(_up, this.snap ? 1 : 1 - Math.exp(-4 * dt)).normalize();
    this.snap = false;
    let dist = 8.6 + sp * 1.6 - (ship.hot ? 1.2 : 0), height = 2.9;
    if (mode === 'orbit') {
      this.orbit += dt * 0.22;
      const a = yaw + Math.PI + this.orbit;
      _want.set(pos.x + Math.cos(a) * 13, pos.y + 3.2, pos.z + Math.sin(a) * 13);
      this.cam.position.lerp(_want, 1 - Math.exp(-3 * dt));
      this.cam.up.set(0, 1, 0);
      _look.copy(pos); _look.y += 0.6;
      this.fov += (48 - this.fov) * (1 - Math.exp(-3 * dt));
    } else {
      _want.copy(pos).addScaledVector(this.dir, -dist).addScaledVector(this.up, height);
      this.cam.position.copy(_want);
      this.cam.up.copy(this.up);
      _look.copy(pos).addScaledVector(this.dir, 16).addScaledVector(this.up, 1.6);
      const fovT = 66 + 20 * Math.min(1, sp) + (ship.hot ? 9 : 0);
      this.fov += (fovT - this.fov) * (1 - Math.exp(-4 * dt));
    }
    if (this.shake > 0.001) {
      const s = this.shake * 0.5, t = this.t * 60;
      this.cam.position.x += Math.sin(t * 1.3) * s * 0.4; this.cam.position.y += Math.sin(t * 1.7 + 1) * s * 0.5; this.cam.position.z += Math.sin(t * 1.1 + 2) * s * 0.4;
      this.shake *= Math.exp(-6 * dt);
    }
    // a constant fine tremble at speed
    const tr = sp * sp * 0.03;
    this.cam.position.y += Math.sin(this.t * 47) * tr; this.cam.position.x += Math.sin(this.t * 39) * tr * 0.6;
    this.cam.lookAt(_look);
    if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}
