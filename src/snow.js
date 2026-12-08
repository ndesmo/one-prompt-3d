// The snow: the ground is on screen all the time, so it gets its own material.
// Standard PBR lighting (so shadows, the lantern's point light and fog all work) with
// three scales of procedural normal detail, rock and blue ice by a per-vertex mask,
// and view-dependent glitter.

import * as THREE from 'three';
import { lit } from './atmo.js';
import { mulberry32 } from './noise.js';

// A tileable detail texture: RG = normal xy of fine noise, B = height, A = a second noise.
function detailTexture(size = 256) {
  const rnd = mulberry32(991);
  const P = 32, lat = new Float32Array(P * P * 2);
  for (let i = 0; i < lat.length; i++) lat[i] = rnd();
  const per = (x, y, f, ch) => { // periodic value noise, period = f cells
    const xs = x * f, ys = y * f, ix = Math.floor(xs), iy = Math.floor(ys), fx = xs - ix, fy = ys - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const g = (i, j) => lat[((((j % f) + f) % f) * P + (((i % f) + f) % f)) * 2 + ch];
    return g(ix, iy) * (1 - ux) * (1 - uy) + g(ix + 1, iy) * ux * (1 - uy) + g(ix, iy + 1) * (1 - ux) * uy + g(ix + 1, iy + 1) * ux * uy;
  };
  const H = new Float32Array(size * size), A = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    H[y * size + x] = per(u, v, 4, 0) * 0.5 + per(u, v, 8, 1) * 0.25 + per(u, v, 16, 0) * 0.15 + per(u, v, 32, 1) * 0.1;
    A[y * size + x] = per(u, v, 8, 1) * 0.6 + per(u, v, 32, 0) * 0.4;
  }
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, xl = y * size + ((x + size - 1) % size), xr = y * size + ((x + 1) % size);
    const yu = ((y + size - 1) % size) * size + x, yd = ((y + 1) % size) * size + x;
    const dx = (H[xr] - H[xl]) * size * 0.06, dy = (H[yd] - H[yu]) * size * 0.06;
    d[i * 4] = Math.max(0, Math.min(255, 128 + dx * 127)); d[i * 4 + 1] = Math.max(0, Math.min(255, 128 + dy * 127));
    d[i * 4 + 2] = H[i] * 255; d[i * 4 + 3] = A[i] * 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function makeSnowMaterial() {
  const tex = detailTexture();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 });
  const extra = (sh) => {
    sh.uniforms.uDetail = { value: tex };
    sh.vertexShader = 'attribute vec3 aMat; varying vec3 vMat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvMat = aMat;');
    sh.fragmentShader = `uniform sampler2D uDetail; varying vec3 vMat;
float lrH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float lrGlint(vec2 xz, float cell, vec3 vd){
  vec2 g = xz * cell; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  vec2 fwv = fwidth(g); float aa = smoothstep(0.8, 0.25, max(fwv.x, fwv.y));
  float r = lrH(id), r2 = lrH(id + 7.31);
  float tw = smoothstep(0.80, 1.0, sin(r * 6.2831 + dot(vd, vec3(41.0, 23.0, 29.0)) * (2.0 + r2 * 4.0)));
  return aa * step(0.9, r2) * tw * smoothstep(0.3, 0.05, length(f + (vec2(r, r2) - 0.5) * 0.4));
}
` + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  vec3 lrP = vLrWorld;
  float lrDist = length(vViewPosition);
  vec2 lrU = lrP.xz + lrP.y * vec2(0.57, 0.81); // height feeds the lookup so steep faces do not smear
  vec4 d1 = texture2D(uDetail, lrU * 0.31);
  vec4 d2 = texture2D(uDetail, vec2(lrU.x * 0.9 + lrU.y * 0.35, lrU.y * 0.9 - lrU.x * 0.35) * vec2(0.034, 0.052));
  vec4 d3 = texture2D(uDetail, lrU.yx * 0.0113 + 0.37);
  { // steep faces take the same textures projected from the side, so they never stretch down a wall
    float lrS = smoothstep(0.35, 0.7, vMat.x);
    if (lrS > 0.0) {
      vec2 w = vec2(lrP.x * 0.6 + lrP.z, lrP.y * 1.2);
      d1 = mix(d1, texture2D(uDetail, w * 0.31), lrS);
      d2 = mix(d2, texture2D(uDetail, w * vec2(0.041, 0.047) + 0.21), lrS);
      d3 = mix(d3, texture2D(uDetail, w.yx * 0.0127 + 0.61), lrS);
    }
  }
  float farK = 1.0 - smoothstep(500.0, 2200.0, lrDist);
  vec4 f1 = texture2D(uDetail, lrU * 0.0031 + 0.11), f2 = texture2D(uDetail, lrU.yx * 0.00083 + 0.53);
  float farN = (f1.b - 0.5) * 0.55 + (f2.a - 0.5) * 0.5 + (f1.a - 0.5) * 0.3;
  float lrRock = smoothstep(0.42, 0.58, vMat.x + mix(farN, (d3.a - 0.5) * 0.5 + (d2.b - 0.5) * 0.25, farK));
  d2 = mix(vec4(0.5, 0.5, f1.b, f2.a), d2, farK); d3 = mix(vec4(0.5, 0.5, f2.b, 0.5), d3, farK);
  float lrIce = smoothstep(0.45, 0.6, vMat.y + (d3.b - 0.5) * 0.7);
  lrIce *= 1.0 - lrRock;
  vec3 rockCol = mix(vec3(0.20, 0.20, 0.24), vec3(0.38, 0.35, 0.35), d2.a) * (0.6 + 0.8 * mix(0.5, d1.b, smoothstep(120.0, 25.0, lrDist)));
  rockCol = mix(rockCol, vec3(0.8, 0.84, 0.92), smoothstep(0.55, 0.8, mix(f1.a * 0.7 + f2.b * 0.5, d2.b + d1.a * 0.25, smoothstep(170.0, 40.0, lrDist))) * 0.6);
  vec3 snowCol = vec3(0.86, 0.90, 0.97) * (0.93 + 0.07 * d3.b) * (0.9 + 0.1 * max(vMat.z, 0.0));
  snowCol = mix(snowCol, vec3(0.80, 0.16, 0.10), clamp(-vMat.z, 0.0, 1.0) * 0.85); // dyed lip of a kicker
  vec3 iceCol = mix(vec3(0.30, 0.55, 0.72), vec3(0.55, 0.78, 0.90), d2.b);
  diffuseColor.rgb = mix(mix(snowCol, iceCol, lrIce), rockCol, lrRock);
`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float nearK = smoothstep(90.0, 10.0, lrDist);
  vec2 dn = (d1.rg - 0.5) * (0.22 * nearK) + (d2.rg - 0.5) * 0.3 + (d3.rg - 0.5) * 0.35;
  dn += ((f1.rg - 0.5) * 1.6 + (f2.rg - 0.5) * 1.2) * (1.0 - farK);
  dn = mix(dn, (d1.rg - 0.5) * 1.3 * nearK + (d2.rg - 0.5) * 0.7 + (d3.rg - 0.5) * 1.0 + (f1.rg - 0.5) * 1.0, lrRock);
  dn *= 1.0 - 0.75 * lrIce;
  normal = normalize(normal + mat3(viewMatrix) * vec3(dn.x, 0.0, dn.y));
`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(mix(0.8, 0.4, lrIce), 0.92, lrRock);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
  {
    vec3 vdW = normalize(cameraPosition - lrP);
    float gl = lrGlint(lrP.xz, 52.0, vdW) + lrGlint(lrP.xz, 24.0, vdW) * 0.6;
    float ld = distance(lrP, uLanternPos);
    vec3 glCol = uMoonCol * 1.6 + uSunCol * lrSunMask() * 0.6 + uLanternCol * (9.0 / (1.0 + ld * ld * 0.1));
    outgoingLight += gl * glCol * (1.0 - lrRock) * (1.0 - 0.6 * lrIce) * 0.45;
  }
#include <opaque_fragment>`);
  };
  extra.key = 'snow';
  return lit(mat, extra);
}

// per-vertex material mask for the terrain: x = rock, y = ice, z = brightness
export function snowMask(C, fbm, smooth) {
  return (x, h, z, ny, c) => {
    const steep = smooth((0.8 - ny) / 0.16);
    c[0] = steep * 0.95 + fbm(x / 23, z / 23, 2, 5) * 0.12;
    const glacier = smooth((z - 2250) / 250) * smooth((4500 - z) / 300);
    c[1] = glacier * (0.36 + smooth((0.97 - ny) / 0.1) * 0.5) ;
    c[2] = 0.5 + fbm(x / 60, z / 60, 2, 9) * 0.5;
    const lip = C.kickLip(x, z); if (lip > 0) c[2] = -lip;
  };
}
