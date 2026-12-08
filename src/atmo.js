// Atmosphere: the one continuous dawn. The game clock drives sky colours, moonlight,
// the low sun and the "sunline" - the edge of sunlight that slides down the mountain.
//
// Every lit material goes through lit(), which patches the standard shaders so that
// direct sun only reaches fragments on the sunny side of the shadow plane, and adds an
// unshadowed moonlight term everywhere.

import * as THREE from 'three';
import * as C from './course.js';
import { clamp, smooth } from './noise.js';

export const U = {
  uSunPlane: { value: new THREE.Vector4(0, 1, 0, -1e6) },
  uSunSoft: { value: 26 },
  uMoonDirV: { value: new THREE.Vector3(0, 1, 0) },
  uMoonCol: { value: new THREE.Color(0, 0, 0) },
  uLanternPos: { value: new THREE.Vector3() },
  uLanternCol: { value: new THREE.Color(1.0, 0.55, 0.2) },
  uSunCol: { value: new THREE.Color(0, 0, 0) },
  uTime: { value: 0 },
};

const VARY_V = `varying vec3 vLrWorld;\n`;
const VARY_F = `varying vec3 vLrWorld;
uniform vec4 uSunPlane; uniform float uSunSoft; uniform vec3 uMoonDirV; uniform vec3 uMoonCol;
uniform vec3 uLanternPos; uniform vec3 uLanternCol; uniform vec3 uSunCol; uniform float uTime;
float lrSunMask() {
  float w = 14.0 * sin(vLrWorld.x * 0.011 + vLrWorld.z * 0.008) + 6.0 * sin(vLrWorld.x * 0.043 - vLrWorld.z * 0.037);
  return smoothstep(-uSunSoft, uSunSoft, dot(uSunPlane.xyz, vLrWorld) + uSunPlane.w + w);
}
`;

const LIGHTS = THREE.ShaderChunk.lights_fragment_begin
  .replace('getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= lrSunMask();')
  .replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );',
    'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );\n\tirradiance += uMoonCol * (0.25 + 0.75 * max(dot(geometryNormal, uMoonDirV), 0.0));');
if (!LIGHTS.includes('lrSunMask') || !LIGHTS.includes('uMoonCol')) console.error('atmo: light chunk patch failed');

// Patch a MeshStandard/Lambert/Phong material. `extra` may add more shader edits.
export function lit(mat, extra) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = VARY_V + sh.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>
  vLrWorld = (inverse(viewMatrix) * mvPosition).xyz;`);
    sh.fragmentShader = VARY_F + sh.fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS);
    if (extra) extra(sh);
  };
  mat.customProgramCacheKey = () => 'lr' + (extra ? extra.key || extra.name || 'x' : '');
  return mat;
}

// ---------- dawn keyframes over p = clock / T_DAWN ----------
export const T_DAWN = C.DAWN_START + C.FINISH_Z / C.DAWN_SPEED;
const K = [
  { p: 0.0, zen: 0x050a20, hor: 0x1b3768, glow: 0x2c6590, glowA: 0.35, stars: 1.0, moon: 0x7f9fe8, moonI: 0.95, sun: 0xff8c6a, sunI: 2.0, sky: 0x3a5aa0, gnd: 0x1a2a52, hemiI: 1.0, fog: 0x1a2f5a, exp: 1.05 },
  { p: 0.2, zen: 0x0a1640, hor: 0x345690, glow: 0xd27f8e, glowA: 0.75, stars: 0.7, moon: 0x86a4ea, moonI: 0.8, sun: 0xff9070, sunI: 2.3, sky: 0x4467b0, gnd: 0x20305c, hemiI: 1.1, fog: 0x263f72, exp: 1.05 },
  { p: 0.42, zen: 0x16306c, hor: 0x6d86b8, glow: 0xff9a78, glowA: 1.0, stars: 0.15, moon: 0x90aaf0, moonI: 0.45, sun: 0xff8456, sunI: 2.7, sky: 0x587cc4, gnd: 0x2c3c68, hemiI: 1.2, fog: 0x4a6498, exp: 1.0 },
  { p: 0.62, zen: 0x2a4f98, hor: 0x9aaed0, glow: 0xffb884, glowA: 1.0, stars: 0.0, moon: 0x90aaf0, moonI: 0.15, sun: 0xffa266, sunI: 3.1, sky: 0x6f93d4, gnd: 0x3a4a74, hemiI: 1.25, fog: 0x7f98c2, exp: 0.95 },
  { p: 0.85, zen: 0x3d70c0, hor: 0xbccbe0, glow: 0xffd8a4, glowA: 1.0, stars: 0.0, moon: 0x90aaf0, moonI: 0.0, sun: 0xffc088, sunI: 3.4, sky: 0x86a8e0, gnd: 0x4a5a80, hemiI: 1.3, fog: 0xa9bcd8, exp: 0.92 },
  { p: 1.1, zen: 0x4a84d4, hor: 0xd2dcea, glow: 0xfff0cc, glowA: 1.0, stars: 0.0, moon: 0x90aaf0, moonI: 0.0, sun: 0xffd9aa, sunI: 3.6, sky: 0x98b8ea, gnd: 0x566890, hemiI: 1.35, fog: 0xc0cfe2, exp: 0.9 },
].map((k) => { for (const n of ['zen', 'hor', 'glow', 'moon', 'sun', 'sky', 'gnd', 'fog']) k[n] = new THREE.Color(k[n]); return k; });

const SKY_V = `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`;
const SKY_F = `
varying vec3 vDir;
uniform vec3 uZen, uHor, uGlow, uSunDir, uMoonDir, uSunDisc; uniform float uGlowA, uStars, uTime, uSunUp;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*vn(p); p = p*2.03 + 11.7; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  float t = pow(1.0 - clamp(y, 0.0, 1.0), 3.2);
  vec3 col = mix(uZen, uHor, t);
  // dawn glow: a band round the horizon, strongest toward the sun's azimuth
  vec2 sa = normalize(uSunDir.xz);
  float az = clamp(dot(normalize(d.xz + 1e-5), sa) * 0.5 + 0.5, 0.0, 1.0);
  float band = exp(-abs(y - 0.02) * 9.0);
  col = mix(col, uGlow, band * uGlowA * (0.25 + 0.75 * az * az * az));
  col += uGlow * 0.35 * uGlowA * pow(az, 12.0) * exp(-abs(y) * 4.0);
  // stars
  if (uStars > 0.01 && y > 0.0) {
    vec3 q = d * 190.0; vec3 c = floor(q); vec3 f = fract(q) - 0.5;
    float r = h21(c.xy + c.z * 17.13);
    float star = step(0.985, r) * smoothstep(0.25, 0.0, length(f) * (1.6 + 2.0 * fract(r * 91.7)));
    float tw = 0.7 + 0.3 * sin(uTime * (2.0 + 6.0 * fract(r * 13.3)) + r * 80.0);
    col += vec3(0.85, 0.92, 1.0) * star * tw * uStars * smoothstep(0.0, 0.25, y) * 1.6;
  }
  // moon
  float md = distance(d, normalize(uMoonDir));
  col += vec3(0.9, 0.95, 1.0) * (smoothstep(0.022, 0.018, md) * 1.4 + 0.10 * exp(-md * 14.0)) * (0.25 + 0.75 * uStars);
  // high cirrus, lit from below by the dawn
  if (y > -0.02) {
    vec2 cp = d.xz / (y + 0.16) * 1.6;
    float c = smoothstep(0.52, 0.86, fbm(cp * vec2(0.55, 1.5) + vec2(uTime * 0.004, 0.0)));
    float lowness = exp(-max(y, 0.0) * 5.0);
    vec3 cc = mix(uHor * 1.15, uGlow * 1.5, lowness * (0.3 + 0.7 * az) * uGlowA);
    col = mix(col, cc, c * 0.55 * smoothstep(-0.02, 0.08, y) * (0.35 + 0.65 * lowness));
  }
  // the sun itself once it clears the horizon
  float sd = distance(d, normalize(uSunDir));
  col += uSunDisc * (smoothstep(0.03, 0.02, sd) * 6.0 + 0.9 * exp(-sd * 9.0) + 0.25 * exp(-sd * 2.5)) * uSunUp;
  // below the horizon fades to fog colour
  col = mix(col, uHor * 0.8, smoothstep(0.0, -0.12, y));
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const lerpK = (a, b, t, n) => a[n] + (b[n] - a[n]) * t;

export class Atmosphere {
  constructor(scene, renderer) {
    this.renderer = renderer;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(2048, 2048); s.camera.near = 1; s.camera.far = 900;
    s.camera.left = -70; s.camera.right = 70; s.camera.top = 70; s.camera.bottom = -70;
    s.bias = -0.0006; s.normalBias = 0.25;
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.FogExp2(0x1a2f5a, 0.00011);
    this.fog = scene.fog;
    scene.background = null;
    this.skyU = {
      uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3(-0.55, 0.52, 0.65).normalize() },
      uSunDisc: { value: new THREE.Color() }, uGlowA: { value: 1 }, uStars: { value: 1 }, uTime: U.uTime, uSunUp: { value: 0 },
    };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24),
      new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false }));
    this.sky.scale.setScalar(20000); this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    scene.add(this.sky);
    this.sunDir = new THREE.Vector3(); this.tmp = new THREE.Vector3(); this.col = new THREE.Color();
    this.sunHoriz = new THREE.Vector3(0.74, 0, -0.67).normalize(); // toward the sun: screen-left and behind
    this.p = 0;
  }
  update(clock, time, camera, focus) {
    const p = clamp(clock / T_DAWN, 0, 1.1); this.p = p;
    let i = 0; while (i < K.length - 2 && p > K[i + 1].p) i++;
    const a = K[i], b = K[i + 1], t = clamp((p - a.p) / (b.p - a.p), 0, 1);
    const u = this.skyU;
    u.uZen.value.lerpColors(a.zen, b.zen, t); u.uHor.value.lerpColors(a.hor, b.hor, t); u.uGlow.value.lerpColors(a.glow, b.glow, t);
    u.uGlowA.value = lerpK(a, b, t, 'glowA'); u.uStars.value = lerpK(a, b, t, 'stars');
    U.uTime.value = time;
    this.hemi.color.lerpColors(a.sky, b.sky, t); this.hemi.groundColor.lerpColors(a.gnd, b.gnd, t); this.hemi.intensity = lerpK(a, b, t, 'hemiI');
    this.fog.color.lerpColors(a.fog, b.fog, t);
    this.renderer.toneMappingExposure = lerpK(a, b, t, 'exp');
    // the sun: low, climbing a little through the run
    const el = (3.5 + 9 * smooth(p)) * Math.PI / 180;
    this.sunDir.copy(this.sunHoriz).multiplyScalar(Math.cos(el)); this.sunDir.y = Math.sin(el);
    u.uSunDir.value.copy(this.sunDir);
    this.sun.color.lerpColors(a.sun, b.sun, t); this.sun.intensity = lerpK(a, b, t, 'sunI');
    U.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity); u.uSunDisc.value.copy(this.sun.color); u.uSunUp.value = smooth((p - 0.9) / 0.12);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 400);
    // shadow plane through the route at sunZ
    const sz = C.sunZ(clock), sx = C.cx(sz), sy = C.baseY(sz);
    const nx = -this.sunHoriz.x * Math.sin(el), ny = Math.cos(el), nz = -this.sunHoriz.z * Math.sin(el);
    U.uSunPlane.value.set(nx, ny, nz, -(nx * sx + ny * sy + nz * sz) + Math.max(0, sz - C.FINISH_Z + 120) * 0.45); // past the village the plane keeps dropping so the flat valley floor stays lit
    U.uSunSoft.value = 22;
    // moonlight (unshadowed), in view space
    this.col.lerpColors(a.moon, b.moon, t).multiplyScalar(lerpK(a, b, t, 'moonI'));
    U.uMoonCol.value.copy(this.col);
    U.uMoonDirV.value.copy(u.uMoonDir.value).transformDirection(camera.matrixWorldInverse);
    this.sky.position.copy(camera.position);
  }
}
