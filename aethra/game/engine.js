// Renderer, post-processing, asset loading, skies, mirror floors and solid-object collision.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
export const isTouch = matchMedia('(pointer: coarse)').matches;

/* ---------- quality ---------- */
const TIERS = {
  high: { px: 1.75, shadow: 2048, mirror: 0.6, msaa: 4, people: 30, grass: 18000, far: 1 },
  medium: { px: 1.25, shadow: 1536, mirror: 0.4, msaa: 2, people: 18, grass: 11000, far: 0.7 },
  low: { px: 1, shadow: 1024, mirror: 0, msaa: 0, people: 9, grass: 6500, far: 0.45 }
};
export const Q = { name: 'high', ...TIERS.high };
export function setQuality(name) { Object.assign(Q, TIERS[name], { name }); }

/* ---------- renderer ---------- */
export const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.25; // bright lights fade to white as they do on film
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
export const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { near: 1, far: 320 });
export const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 0.2);
scene.add(sun, sun.target, hemi);
const sunDir = new THREE.Vector3(0.4, 0.7, 0.3);

// final look: gentle colour grade, darker corners, fine film grain
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) }, hurt: { value: 0 }, speed: { value: 0 }, fade: { value: 0 }, sat: { value: 1.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, hurt, speed, fade, sat; uniform vec3 tint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; vec3 c = vec3(0.0);
      if (speed > 0.01) { for (int i = 0; i < 8; i++) c += texture2D(tDiffuse, vUv - d * speed * float(i) * 0.008 * smoothstep(0.12, 0.6, length(d))).rgb; c /= 8.0; }
      else c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat * 1.12) * mix(vec3(1.0), tint, 1.0 - l * 0.6); c = clamp(c, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
      float v = dot(d, d);
      c *= 1.0 - v * 0.55;
      c = mix(c, vec3(0.55, 0.02, 0.01), hurt * smoothstep(0.08, 0.5, v));
      c += (h(vUv + fract(time)) - 0.5) * 0.022;
      gl_FragColor = vec4(c * (1.0 - fade), 1.0);
    }`
});
export const look = grade.uniforms;
/* ---------- what a camera sees that plain rendering misses: soft dark in corners and creases, contact shadows, focus ---------- */
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
class Depths extends Pass {
  constructor() {
    super(); this.quad = new FullScreenQuad(); this.focus = 0; this.dist = 3; this.pi = new THREE.Matrix4(); this.sun = new THREE.Vector3(); const U = { tD: { value: null }, pI: { value: this.pi }, pr: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, sunV: { value: this.sun }, tC: { value: null }, tA: { value: null }, foc: { value: new THREE.Vector2() }, asp: { value: 1 } };
    const head = 'varying vec2 vUv; uniform sampler2D tD, tC, tA; uniform mat4 pI, pr; uniform vec2 px, foc; uniform vec3 sunV; uniform float asp; vec3 vp(vec2 u){ u = (floor(u / px + 0.01) + 0.5) * px; float d = texture2D(tD, u).x; vec4 p = pI * vec4(vec3(u, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; } float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
    this.ao = new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader: head + `
      void main(){ float d0 = texture2D(tD, vUv).x; if (d0 >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
        vec3 p = vp(vUv), a = vp(vUv + vec2(px.x, 0.0)) - p, b = p - vp(vUv - vec2(px.x, 0.0)), c = vp(vUv + vec2(0.0, px.y)) - p, d = p - vp(vUv - vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d)); float z = -p.z, R = clamp(z * 0.09, 0.28, 2.2), occ = 0.0, rnd = ign(gl_FragCoord.xy) * 6.2832; vec2 sc = vec2(pr[0][0], pr[1][1]) * 0.5 * R / z; sc *= min(1.0, 0.16 / max(sc.y, 1e-4));
        for (int i = 0; i < 12; i++) { float f = (float(i) + 0.6) / 12.0, an = rnd + float(i) * 2.39996; vec2 su = vUv + vec2(cos(an), sin(an)) * f * sc; if (su.x < 0.0 || su.y < 0.0 || su.x > 1.0 || su.y > 1.0) continue; vec3 v = vp(su) - p; float l2 = dot(v, v); occ += max(0.0, dot(v, n) - 0.012 * z * 0.4 - 0.004) / (l2 + 0.02 * R) * smoothstep(R * R * 1.4, 0.0, l2) * f; }
        float ao = clamp(1.0 - occ * R * mix(0.13, 0.42, smoothstep(0.8, 4.5, z)), 0.0, 1.0), sh = 1.0;
        if (z > 1.4 && z < 26.0 && dot(n, sunV) > 0.15) { vec3 q = p + n * 0.008 * z * 0.3, st = sunV * (0.05 + z * 0.012) / 3.0; float j = ign(gl_FragCoord.xy + 17.0); for (int i = 0; i < 9; i++) { vec3 s = q + st * (float(i) * 0.55 + j * 0.55 + 0.15); vec4 c4 = pr * vec4(s, 1.0); vec2 u = c4.xy / c4.w * 0.5 + 0.5; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) break; float dz = vp(u).z - s.z; if (dz > 0.004 + z * 0.0012 && dz < 0.1 + z * 0.012) { sh = float(i) / 9.0 * 0.6; break; } } sh = mix(sh, 1.0, max(smoothstep(14.0, 26.0, z), smoothstep(2.4, 1.4, z))); }
        gl_FragColor = vec4(ao, sh, clamp(z / 400.0, 0.0, 1.0), 1.0); }` });
    this.mix = new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader: head + `
      void main(){ vec4 c = texture2D(tC, vUv); float d0 = texture2D(tD, vUv).x; if (d0 < 0.99999) { float z = -vp(vUv).z / 400.0; vec2 s = vec2(0.0); float w = 0.0; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec4 a = texture2D(tA, vUv + (vec2(x, y) + 0.5) * px * 2.0); float k = 1.0 / (0.0004 + abs(a.z - z) / max(z, 0.002)); s += a.xy * k; w += k; } s /= w; float l = dot(c.rgb, vec3(0.3333)), keep = smoothstep(0.7, 2.2, l), ao = mix(s.x, 1.0, keep); ao = mix(ao, 1.0, smoothstep(0.12, 0.6, z)); c.rgb *= pow(vec3(ao), vec3(1.0, 1.06, 1.12)) * mix(1.0, 0.45 + 0.55 * s.y, 1.0 - keep); } gl_FragColor = c; }` });
    this.dof = new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader: head + `
      float coc(vec2 u){ float z = -vp(u).z; return clamp((z - foc.x) / z, -0.6, 1.0) * foc.y; }
      void main(){ float c0 = coc(vUv); vec3 s = texture2D(tC, vUv).rgb; float w = 1.0; for (int i = 1; i < 34; i++) { float r = sqrt(float(i) / 34.0), a = float(i) * 2.39996 + ign(gl_FragCoord.xy) * 0.6; vec2 u = vUv + vec2(cos(a) / asp, sin(a)) * r * foc.y; float c1 = coc(u); float k = (c1 > c0 + 0.002 ? min(abs(c1), abs(c0)) : abs(c1)) >= r * foc.y * 0.9 ? 1.0 : 0.0; vec3 t = min(texture2D(tC, u).rgb, vec3(9.0)); s += t * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }` });
  }
  setSize(w, h) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { depthBuffer: false }); this.rt.texture.generateMipmaps = false; this.quad.material = this.ao; this.ao.uniforms.px.value.set(1 / w, 1 / h); this.ao.uniforms.asp.value = w / h; }
  render(r, write, read) {
    const U = this.ao.uniforms, go = (m, t) => { this.quad.material = m; r.setRenderTarget(t); this.quad.render(r); }; U.tD.value = read.depthTexture; this.pi.copy(camera.projectionMatrixInverse); U.pr.value.copy(camera.projectionMatrix); this.sun.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    go(this.ao, this.rt); U.tC.value = read.texture; U.tA.value = this.rt.texture; if (this.focus <= 0.0005) return go(this.mix, write);
    if (!this.tmp || this.tmp.width !== write.width || this.tmp.height !== write.height) { this.tmp?.dispose(); this.tmp = new THREE.WebGLRenderTarget(write.width, write.height, { type: THREE.HalfFloatType, depthBuffer: false }); } go(this.mix, this.tmp); U.tC.value = this.tmp.texture; U.foc.value.set(this.dist, this.focus); go(this.dof, write);
  }
}
const depths = new Depths(); export const lens = depths; // lens.focus: blur strength, lens.dist: metres in focus
let composer, bloom, dpr = 1, scaleNow = 1;
export function buildPipeline() {
  dpr = Math.min(devicePixelRatio || 1, Q.px) * scaleNow;
  const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight);
  renderer.setPixelRatio(dpr); renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) { for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.depthTexture?.dispose(); t.dispose(); } bloom.dispose(); }
  const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: Q.msaa }); if (Q.name !== 'low') rt.depthTexture = new THREE.DepthTexture(w * dpr, h * dpr, THREE.UnsignedIntType);
  composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(w * dpr, h * dpr);
  composer.addPass(new RenderPass(scene, camera)); if (Q.name !== 'low') composer.addPass(depths);
  const old = bloom; bloom = new UnrealBloomPass(new THREE.Vector2(w * dpr / 2, h * dpr / 2), 0.35, 0.6, 1);
  if (old) { bloom.strength = old.strength; bloom.radius = old.radius; bloom.threshold = old.threshold; }
  composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(grade);
  sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
}
export function setBloom(s, r, t) { bloom.strength = s; bloom.radius = r; bloom.threshold = t; }
addEventListener('resize', () => composer && buildPipeline());

// keep it smooth: drop internal resolution, then the tier, when frames run long
let slow = 0, fast = 0;
export function watchSpeed(dt) {
  if (document.hidden || dt > 0.4) return;
  if (dt > 1 / 38) { slow += dt; fast = 0; } else { slow = Math.max(0, slow - dt * 0.7); fast += dt; }
  if (slow > 2.5) {
    slow = 0;
    if (scaleNow > 0.75) { scaleNow -= 0.13; buildPipeline(); }
    else if (Q.name !== 'low') { const s = Q.name === 'high' ? 'medium' : 'low', keep = { people: Q.people, grass: Q.grass }; setQuality(s); Object.assign(Q, keep); scaleNow = 0.9; buildPipeline(); }
  }
}

/* ---------- files ---------- */
const scripts = new Map(); // key -> promise of ArrayBuffer
export const progress = { done: 0, total: 0, on: null };
const tick = n => { progress.done += n; progress.on && progress.on(progress.total ? progress.done / progress.total : 1); };
export function raw(key, path) {
  if (!scripts.has(path)) scripts.set(path, new Promise((res, rej) => {
    progress.total++;
    const s = document.createElement('script'); s.src = path; s.async = true;
    s.onload = () => { const v = window.VU_ASSETS[key]; delete window.VU_ASSETS[key]; s.remove(); tick(1); res(v); };
    s.onerror = () => { scripts.delete(path); tick(1); rej(new Error('Could not load ' + path)); };
    document.head.append(s);
  }));
  return scripts.get(path);
}
export function bytes(b64) { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
// models are stored as 16-bit differences, deflated (blender/squeeze.mjs); this rebuilds the ordinary GLB
export async function unsqueeze(buf) {
  if (new DataView(buf).getUint32(0, true) !== 0x315a5156) return buf;
  const hl = new DataView(buf).getUint32(4, true), all = new Uint8Array(await new Response(new Blob([new Uint8Array(buf, 8)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), segs = JSON.parse(new TextDecoder().decode(all.subarray(0, hl)));
  let at = hl; for (const [, , n, comps, size] of segs) at += n * comps * (size || 2); const glb = all.slice(at), v = new DataView(glb.buffer); at = hl;
  for (const [off, st, n, comps, size, lo, step] of segs) for (let c = 0; c < comps; c++) {
    const w = size || 2; let p = 0;
    for (let k = 0; k < n; k++) {
      let d = all[at + k]; if (w > 1) d += all[at + n + k] * 256; if (w > 2) d += all[at + 2 * n + k] * 65536 + all[at + 3 * n + k] * 16777216; d = d % 2 ? -(d + 1) / 2 : d / 2;
      const q = off + k * st + c * w * (size ? 1 : 2); if (w === 1) v.setUint8(q, p = p + d & 255); else if (w === 2) { p = p + d & 65535; if (size) v.setUint16(q, p, true); else v.setFloat32(q, lo[c] + p * step[c], true); } else v.setUint32(q, p = p + d >>> 0, true);
    }
    at += n * w;
  }
  return glb.buffer;
}
const models = new Map(), gltfLoader = new GLTFLoader();
export function model(key, path = `assets/shared/${key}.js`) {
  if (!models.has(path)) {
    const p = raw(key, path).then(b => unsqueeze(bytes(b))).then(b => gltfLoader.parseAsync(b, '')).then(g => {
      g.scene.updateMatrixWorld(true);
      g.scene.traverse(o => { if (!o.isMesh) return; o.userData.keep = true; const g = o.geometry, u = g.userData; if (u.full && !u.lite) { const a = g.index.array; u.lite = a.slice(u.full); g.setIndex(new THREE.BufferAttribute(a.slice(0, u.full), 1)); } for (const m of [o.material].flat()) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = 4; });
      return g;
    });
    p.catch(() => models.delete(path)); models.set(path, p);
  }
  return models.get(path);
}
// level of detail: a mesh whose file holds a lighter version (blender/lighter.mjs) draws it where the difference is under a pixel, in blurred reflections and in shadows
const lodS = new THREE.Sphere(), lodP = new THREE.Vector3();
export function lighten(o, near = false) { // near: some of its copies are always close to the camera
  const g = o.geometry, u = g.userData; if (!u.lite) return o;
  if (!u.both) { const all = new (g.index.array.constructor)(g.index.count + u.lite.length); all.set(g.index.array); all.set(u.lite, g.index.count); const j = u.both = new THREE.BufferGeometry(); for (const k in g.attributes) j.setAttribute(k, g.attributes[k]); j.setIndex(new THREE.BufferAttribute(all, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); j.boundingSphere = g.boundingSphere; j.boundingBox = g.boundingBox; }
  const j = o.geometry = u.both, full = g.index.count, n = u.lite.length, off = u.off, set = l => l ? j.setDrawRange(full, n) : j.setDrawRange(0, full); j.setDrawRange(0, full);
  const away = c => { if (o.isInstancedMesh) lodS.copy(o.boundingSphere); else lodS.copy(j.boundingSphere); lodS.applyMatrix4(o.matrixWorld); return lodP.setFromMatrixPosition(c.matrixWorld).distanceTo(lodS.center) - lodS.radius; };
  o.onBeforeRender = (r, s, c) => set(c === camera ? !near && away(c) > off * 1500 : off <= 0.005 || away(c) > off * 700); o.onBeforeShadow = () => set(off <= 0.005); return o;
}
const texLoader = new THREE.TextureLoader(), texes = new Map();
export function tex(path, { rep = 1, srgb = false } = {}) {
  const k = path + rep;
  if (!texes.has(k)) texes.set(k, new Promise((res, rej) => {
    progress.total++;
    texLoader.load(path, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; tick(1); res(t); }, undefined, () => { tick(1); texes.delete(k); rej(new Error('Could not load ' + path)); });
  }));
  return texes.get(k);
}
export async function surface(name, rep, o = {}) { // a scanned surface: colour, bumps and roughness
  const b = o.path || `assets/tex/${name}_`, x = o.ext || ['diff.webp', 'nor.webp', 'rough.webp'];
  const [map, normalMap, roughnessMap] = await Promise.all([tex(b + x[0], { rep, srgb: true }), tex(b + x[1], { rep }), tex(b + x[2], { rep })]);
  const { path, ext, ...rest } = o;
  return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, ...rest });
}

/* ---------- sky and light ---------- */
const pmrem = new THREE.PMREMGenerator(renderer);
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  uniforms: { map: { value: null }, gain: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, haze: { value: new THREE.Color() }, hazeH: { value: 0.1 }, turn: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
  fragmentShader: `uniform sampler2D map; uniform float gain, hazeH, turn; uniform vec3 tint, haze; varying vec3 vD;
    void main(){ vec3 d = normalize(vD); float u = atan(d.z, d.x) * 0.15915494 + 0.5 + turn;
      vec2 uv = vec2(u, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
      vec2 dx = vec2(dFdx(uv.x), dFdx(uv.y)), dy = vec2(dFdy(uv.x), dFdy(uv.y)); if (abs(dx.x) > 0.5) dx.x = 0.0; if (abs(dy.x) > 0.5) dy.x = 0.0;
      vec3 c = textureGrad(map, uv, dx, dy).rgb;
      c = c / (1.08 - 0.96 * c) * gain * tint;            // undo the photo's highlight roll-off so the sun glows
      c = mix(haze, c, smoothstep(-0.02, hazeH, d.y));
      gl_FragColor = vec4(c, 1.0); }`
}));
skyMesh.frustumCulled = false; skyMesh.renderOrder = -10; scene.add(skyMesh);
const skies = new Map();
export async function setSky(name, { gain = 1, env = 1, tint = 0xffffff, haze = 0x808890, hazeH = 0.1, sunI = 3, sunC = 0xffffff, fog = 0.002, turn = 0, minEl = 0.12 } = {}) {
  if (!skies.has(name)) skies.set(name, Promise.all([
    tex(`assets/skies/${name}.jpg`, { srgb: true }),
    raw('sky_' + name, `assets/skies/${name}.js`).then(b => new Promise((res, rej) => {
      const url = URL.createObjectURL(new Blob([bytes(b)]));
      new RGBELoader().load(url, t => { URL.revokeObjectURL(url); t.mapping = THREE.EquirectangularReflectionMapping; res(t); }, undefined, rej);
    }))
  ]).then(([jpg, hdr]) => {
    const { data, width: w, height: h } = hdr.image; let best = -1, bi = 0;
    for (let i = 0; i < w * h; i++) { const l = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]; if (l > best) { best = l; bi = i; } } // half floats sort like numbers when positive
    const env = pmrem.fromEquirectangular(hdr).texture; hdr.dispose();
    return { jpg, env, u: (bi % w) / w, v: 1 - Math.floor(bi / w) / h };
  }));
  const s = await skies.get(name), U = skyMesh.material.uniforms;
  U.map.value = s.jpg; U.gain.value = gain; U.tint.value.set(tint); U.haze.value.set(haze); U.hazeH.value = hazeH; U.turn.value = turn;
  scene.environment = s.env; scene.environmentIntensity = env; scene.environmentRotation.set(0, turn * TAU, 0);
  const a = (s.u - turn - 0.5) * TAU, el = Math.max(minEl, (s.v - 0.5) * Math.PI);
  sunDir.set(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a)).normalize();
  sun.color.set(sunC); sun.intensity = sunI;
  scene.fog = new THREE.FogExp2(haze, fog);
}
const Lx = new THREE.Vector3(), Ly = new THREE.Vector3(), P0 = new THREE.Vector3();
export function followSun(p, size = 45) { // shadows cover the area round the player; snapped to texels so edges don't shimmer
  const c = sun.shadow.camera;
  if (c.right !== size) { c.left = c.bottom = -size; c.right = c.top = size; c.updateProjectionMatrix(); }
  Lx.set(sunDir.z, 0, -sunDir.x).normalize(); Ly.crossVectors(sunDir, Lx);
  const x = size * 2 / Q.shadow, t = x * Math.round(size / 10 / x), a = Math.round(p.dot(Lx) / t) * t, b = Math.round(p.dot(Ly) / t) * t;
  P0.copy(Lx).multiplyScalar(a).addScaledVector(Ly, b).addScaledVector(sunDir, Math.round(p.dot(sunDir) / t) * t);
  sun.target.position.copy(P0); sun.position.copy(P0).addScaledVector(sunDir, 160);
}
export { sunDir };

/* ---------- baked shadows: still things are drawn into a stored map, renewed only when it moves on or one of them changes ---------- */
const baked = { rt: null, map: null, key: '', still: [], moving: [] }, drawShadows = renderer.shadowMap.render, wipe = renderer.clear;
export function bakeShadows(root) { baked.key = ''; baked.still = []; root.traverse(o => { if (o.isMesh && o.castShadow && o.userData.still) baked.still.push(o); }); }
function blit(from, to) { const gl = renderer.getContext(), f = t => renderer.properties.get(t).__webglFramebuffer; renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, f(from)); renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f(to)); gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
renderer.shadowMap.render = function (lights, s, cam) {
  if (!this.enabled || (!this.autoUpdate && !this.needsUpdate) || !lights.length) return; if (s !== scene || !baked.still.length) return drawShadows.call(this, lights, s, cam);
  const { x, y, z } = sun.target.position; let key = `${x},${y},${z},${sun.shadow.camera.right},${sun.shadow.mapSize.x},`; for (const o of baked.still) { let v = o; while (v && v.visible) v = v.parent; key += v ? 0 : 1; }
  if (key !== baked.key || !sun.shadow.map || sun.shadow.map !== baked.map) {
    baked.key = key; baked.moving = []; scene.traverse(o => { if (o.isMesh && o.castShadow && !o.userData.still) { baked.moving.push(o); o.castShadow = false; } });
    drawShadows.call(this, lights, s, cam); for (const o of baked.moving) o.castShadow = true; const m = baked.map = sun.shadow.map;
    if (!baked.rt || baked.rt.width !== m.width) { baked.rt?.dispose(); baked.rt = new THREE.WebGLRenderTarget(m.width, m.height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); renderer.initRenderTarget(baked.rt); } blit(m, baked.rt);
  }
  for (const o of baked.still) o.castShadow = false; renderer.clear = () => blit(baked.rt, sun.shadow.map);
  try { drawShadows.call(this, lights, s, cam); } finally { renderer.clear = wipe; for (const o of baked.still) o.castShadow = true; }
};

/* ---------- mirror floor: a second view from below the ground, blurred by roughness ---------- */
const mirror = { on: false, y: 0, cam: new THREE.PerspectiveCamera(), rt: null, mat: { value: new THREE.Matrix4() }, tex: { value: null }, amt: { value: 0 }, hide: [] };
mirror.cam.layers.set(0); // things on layer 1 are left out of reflections
camera.layers.enable(1); sun.shadow.camera.layers.enable(1);
export function useMirror(y, hide) { mirror.on = y != null; mirror.y = y || 0; mirror.hide = hide || []; }
export function reflective(mat, strength = 1) {
  mat.onBeforeCompile = s => {
    s.uniforms.uMir = mirror.tex; s.uniforms.uMirM = mirror.mat; s.uniforms.uMirA = mirror.amt;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirM; varying vec4 vMir;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMir = uMirM * modelMatrix * vec4(transformed, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMir; uniform float uMirA; varying vec4 vMir;')
      .replace('#include <opaque_fragment>', `
        if (uMirA > 0.0) {
          vec2 bend = (normal - nonPerturbedNormal).xy * 0.06;
          vec2 muv = vMir.xy / vMir.w + bend; float lod = roughnessFactor * 5.0;
          vec3 rf = textureLod(uMir, muv, lod).rgb * 0.5 + textureLod(uMir, muv + vec2(0.0, 0.004), lod + 0.7).rgb * 0.5;
          float cosv = clamp(dot(normalize(vViewPosition), nonPerturbedNormal), 0.0, 1.0);
          float fr = mix(0.1, 0.95, pow(1.0 - cosv, 4.0)) * (1.0 - roughnessFactor * 0.4) * ${strength.toFixed(2)};
          outgoingLight = mix(outgoingLight, rf, clamp(fr, 0.0, 1.0) * uMirA);
        }
        #include <opaque_fragment>`);
  };
  return mat;
}
const mN = new THREE.Vector3(0, 1, 0), mV = new THREE.Vector3(), mT = new THREE.Vector3(), mR = new THREE.Matrix4(), mPl = new THREE.Plane(), mC = new THREE.Vector4(), mQ = new THREE.Vector4();
function drawMirror() {
  mirror.amt.value = 0;
  if (!mirror.on || !Q.mirror) return;
  const w = Math.floor(innerWidth * dpr * Q.mirror), h = Math.floor(innerHeight * dpr * Q.mirror);
  if (!mirror.rt || mirror.rt.width !== w || mirror.rt.height !== h) {
    mirror.rt && mirror.rt.dispose();
    mirror.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); mirror.tex.value = mirror.rt.texture;
  }
  const c = mirror.cam, y = mirror.y; camera.updateMatrixWorld();
  mV.setFromMatrixPosition(camera.matrixWorld); if (mV.y < y) return;
  mR.extractRotation(camera.matrixWorld); mT.set(0, 0, -1).applyMatrix4(mR).add(mV);
  c.position.set(mV.x, 2 * y - mV.y, mV.z); c.up.set(0, 1, 0).applyMatrix4(mR); c.up.y *= -1; c.up.negate();
  mT.y = 2 * y - mT.y; c.lookAt(mT); c.near = camera.near; c.far = camera.far; c.projectionMatrix.copy(camera.projectionMatrix); c.updateMatrixWorld();
  mirror.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  mPl.setFromNormalAndCoplanarPoint(mN, mV.set(0, y - 0.02, 0)).applyMatrix4(c.matrixWorldInverse); // cut away what is under the floor
  mC.set(mPl.normal.x, mPl.normal.y, mPl.normal.z, mPl.constant); const e = c.projectionMatrix.elements;
  mQ.set((Math.sign(mC.x) + e[8]) / e[0], (Math.sign(mC.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); mC.multiplyScalar(2 / mC.dot(mQ));
  e[2] = mC.x; e[6] = mC.y; e[10] = mC.z + 1; e[14] = mC.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  const vis = mirror.hide.map(o => o.visible); mirror.hide.forEach(o => { o.visible = false; });
  const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(mirror.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = au; mirror.hide.forEach((o, i) => { o.visible = vis[i]; });
  mirror.amt.value = 1;
}
export function draw(t) { renderer.info.reset(); look.time.value = t % 10; drawMirror(); composer.render(); }

/* ---------- solid things ---------- */
const CELL = 8;
export class Solids {
  constructor() { this.grid = new Map(); this.moving = []; this.bound = null; }
  put(c, x0, x1, z0, z1) { for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = i * 4096 + j; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(c); } }
  box(x, z, w, d, y1, { ry = 0, y0 = -50 } = {}) { const c = Math.cos(ry), s = Math.sin(ry), hx = w / 2, hz = d / 2, ex = Math.abs(c) * hx + Math.abs(s) * hz + 1, ez = Math.abs(s) * hx + Math.abs(c) * hz + 1; this.put({ x, z, hx, hz, c, s, y0, y1 }, x - ex, x + ex, z - ez, z + ez); }
  post(x, z, r, y1, y0 = -50) { this.put({ x, z, r, y0, y1 }, x - r - 1, x + r + 1, z - r - 1, z + r + 1); }
  near(x, z) { return this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []; }
  hit(c, p, r) { // push a circle at p out of one solid; true if it touched
    if (c.r !== undefined) { const dx = p.x - c.x, dz = p.z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz; if (d2 >= rr * rr) return false; const d = Math.sqrt(d2) || 1e-4; p.x = c.x + dx / d * rr; p.z = c.z + dz / d * rr; return true; }
    const dx = p.x - c.x, dz = p.z - c.z; let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
    if (Math.abs(lx) > c.hx + r || Math.abs(lz) > c.hz + r) return false;
    const nx = clamp(lx, -c.hx, c.hx), nz = clamp(lz, -c.hz, c.hz), ex = lx - nx, ez = lz - nz, d2 = ex * ex + ez * ez;
    if (d2 >= r * r) return false;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); lx = nx + ex / d * r; lz = nz + ez / d * r; }
    else if (c.hx - Math.abs(lx) < c.hz - Math.abs(lz)) lx = Math.sign(lx || 1) * (c.hx + r); else lz = Math.sign(lz || 1) * (c.hz + r);
    p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c; return true;
  }
  collide(p, r, self) {
    let any = false;
    for (let pass = 0; pass < 2; pass++) for (const c of this.near(p.x, p.z)) if (p.y < c.y1 - 0.35 && p.y + 1.6 > c.y0) any = this.hit(c, p, r) || any;
    for (const m of this.moving) if (m !== self && Math.abs(m.y - p.y) < 1.7) any = this.hit(m, p, r) || any;
    if (this.bound) any = this.bound(p, r) || any;
    return any;
  }
  blocked(p, r = 0.05) { for (const c of this.near(p.x, p.z)) { if (p.y > c.y1 || p.y < c.y0) continue; T0.copy(p); if (this.hit(c, T0, r)) return true; } return false; }
  top(x, z, y, ground) { let h = ground; for (const c of this.near(x, z)) { if (c.y1 > y + 0.45 || c.y1 <= h) continue; T0.set(x, 0, z); if (this.hit(c, T0, 0.02)) h = c.y1; } return h; }
}
const T0 = new THREE.Vector3();
