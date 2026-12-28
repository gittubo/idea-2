// Realistic people: Microsoft Rocketbox bodies (MIT) driven by its motion-capture clips.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { renderer, scene, raw, bytes, model, clamp, damp, lerp, angDiff, rand, Q } from './engine.js';

export const CAST = [
  { name: 'Marcus', sex: 'm' }, { name: 'Imani', sex: 'f' }, { name: 'Daniel', sex: 'm' }, { name: 'Elena', sex: 'f' }, { name: 'Kofi', sex: 'm' },
  { name: 'Amara', sex: 'f' }, { name: 'Walter', sex: 'm' }, { name: 'Sofie', sex: 'f' }, { name: 'Owen', sex: 'm' }, { name: 'Robin', sex: 'f' },
  { name: 'Viktor', sex: 'm' }, { name: 'Claire', sex: 'f' }, { name: 'Lukas', sex: 'm' }, { name: 'Mei', sex: 'f' }
];
/* ---------- motion capture ---------- */
const clips = {}, SPEED = {}; let pack = null, buf = null, NB = 0;
const nodeName = n => THREE.PropertyBinding.sanitizeNodeName(n);
export async function loadClips() {
  if (pack) return;
  const p = await raw('clips', 'assets/people/clips.js'); buf = bytes(p.data); pack = p; NB = p.bones.length;
  for (const s of 'mf') { SPEED[s] = {}; for (const c of ['walk_neutral', 'walk_stroll_01', 'run_slow_01', 'run_neutral', 'run_fast_01']) { const r = p.clips[`${s}_${c}`]; SPEED[s][c] = r.move[2] / r.dur; } }
}
function clip(name) {
  if (clips[name]) return clips[name];
  const r = pack.clips[name]; if (!r) throw new Error('No clip ' + name);
  const P = new Float32Array(buf, r.poff, r.n * 3).slice(), x0 = P[0]; for (let i = 0; i < r.n; i++) { P[i * 3] -= x0 + r.move[0] * i / (r.n - 1); P[i * 3 + 2] = r.fz ? 0 : P[i * 3 + 2] - r.move[2] * i / (r.n - 1); } // the game moves the body, so take the forward travel out
  if (r.up != null) for (let i = 0; i < r.n; i++) P[i * 3] = P[i * 3 + 2] = 0;
  return clips[name] = { ...r, name, P, Q: r.b.map((_, k) => new Int16Array(buf, r.o[k], (r.c[k] ? 1 : r.n) * 4)) };
}
class Pose { constructor() { this.q = new Float32Array(NB * 4); this.w = new Float32Array(NB); this.p = [0, 0, 0]; this.pw = 0; } clear() { this.q.fill(0); this.w.fill(0); this.p[0] = this.p[1] = this.p[2] = this.pw = 0; } }
function addClip(out, c, t, w) { // blend one clip into a pose
  if (w < 0.002) return; const f = clamp(t / c.dur, 0, 1) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(f)), u = f - i, q = out.q;
  for (let k = 0; k < c.b.length; k++) { const s = c.Q[k], a = c.c[k] ? 0 : i * 4, b = c.c[k] ? 0 : a + 4, o = c.b[k] * 4; let x = s[a] + (s[b] - s[a]) * u, y = s[a + 1] + (s[b + 1] - s[a + 1]) * u, z = s[a + 2] + (s[b + 2] - s[a + 2]) * u, v = s[a + 3] + (s[b + 3] - s[a + 3]) * u; const g = (x * q[o] + y * q[o + 1] + z * q[o + 2] + v * q[o + 3] < 0 ? -w : w) / 32767; q[o] += x * g; q[o + 1] += y * g; q[o + 2] += z * g; q[o + 3] += v * g; out.w[c.b[k]] += w; }
  for (let k = 0; k < 3; k++) out.p[k] += (c.P[i * 3 + k] + (c.P[i * 3 + 3 + k] - c.P[i * 3 + k]) * u) * w; out.pw += w;
}

const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(0.5, 'rgba(0,0,0,.32)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobGeo = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false });

const V = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const smooth = k => k * k * (3 - 2 * k);

/* ---------- skin, cloth and eyes ---------- */
// light scatters under real skin: the edge of a shadow turns soft and red. Cloth gets a weave, eyes a wet shine.
const grainTex = (() => { const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), n = new Float32Array(S * S), m = new Float32Array(S * S); for (let i = 0; i < S * S; i++) n[i] = Math.random(); const at = (a, x, y) => a[(y & S - 1) * S + (x & S - 1)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += at(n, x + i, y + j); m[y * S + x] = s / 9; }
  for (let i = 0; i < S * S; i++) { const x = i % S, y = i / S | 0, weave = (Math.sin(x * Math.PI / 4) * Math.sin(y * Math.PI / 4 + (x >> 2 & 1) * Math.PI)) * 0.5 + 0.5; im.data[i * 4] = clamp((m[i] - 0.5) * 3 + 0.5, 0, 1) * 255; im.data[i * 4 + 1] = (weave * 0.75 + n[i] * 0.25) * 255; im.data[i * 4 + 2] = n[i] * 255; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
const physical = THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `float ndl0 = dot( geometryNormal, directLight.direction );
	vec3 wrapS = saturate( ( ndl0 + vec3( 0.3, 0.14, 0.09 ) ) / vec3( 1.3, 1.14, 1.09 ) ); wrapS *= mix( vec3( 1.0 ), wrapS, 0.35 );
	vec3 irradiance = dotNL * directLight.color; vec3 softLight = mix( vec3( dotNL ), wrapS, vSkinAmt ) * directLight.color;`).replace(/(reflectedLight\.directDiffuse \+= )irradiance( \* BRDF_Lambert\( material\.diffuseColor \);\s*\}\s*void RE_IndirectDiffuse_Physical)/, '$1softLight$2');
function human(m, head) {
  m.onBeforeCompile = s => {
    s.uniforms.uGrain = { value: grainTex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float eye; varying float vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = eye;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain; varying float vEye; float vSkinAmt = 0.0; float hG = 0.0;')
      .replace('#include <lights_physical_pars_fragment>', physical)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec3 cS = diffuseColor.rgb; float mx = max(cS.r, 0.001), warm = smoothstep(0.12, 0.34, (cS.r - cS.b) / mx) * smoothstep(-0.02, 0.05, (cS.r - cS.g) / mx) * smoothstep(0.012, 0.05, cS.r);
        vSkinAmt = ${head ? 'mix(0.35, 1.0, warm)' : 'warm * smoothstep(0.75, 0.6, (cS.r - cS.b) / mx) * 0.8'} * (1.0 - vEye);
        float nearK = clamp(1.0 - length(vViewPosition) / 9.0, 0.0, 1.0);
        hG = mix(texture2D(uGrain, vMapUv * ${head ? '9.0' : '26.0'}).g * ${head ? '0.0' : '1.0'}, texture2D(uGrain, vMapUv * ${head ? '7.0' : '10.0'}).r, ${head ? '1.0' : 'vSkinAmt'}) * nearK;
        diffuseColor.rgb *= (1.0 + (hG - 0.5 * nearK) * ${head ? '0.03' : '0.14'}) * mix(1.0, 0.55, vEye);
        roughnessFactor = mix(clamp(roughnessFactor * ${head ? '0.86' : '1.12'} + (hG - 0.5 * nearK) * 0.12, 0.3, 1.0), 0.06, vEye);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hx = dFdx(hG), hy = dFdy(hG); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 gr = sign(det) * (hx * r1 + hy * r2); normal = normalize(mix(abs(det) * normal - gr * ${head ? '0.00018' : '0.0006'} * nearK, nonPerturbedNormal, vEye * 0.7)); }`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        { float rim = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 4.0); reflectedLight.indirectDiffuse *= 1.0 + rim * ${head ? '0.2' : '0.45'} * (1.0 - vEye); } // fine hairs and fibres catch light at the edge`);
  };
  m.customProgramCacheKey = () => 'human' + (head ? 1 : 0); return m;
}
function hair(m) { // strands are thin: light both sides of each strip like the outside of the head, with a soft sheen
  const h = new THREE.MeshStandardMaterial({ name: m.name, map: m.map, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.68, metalness: 0, alphaToCoverage: Q.msaa > 0, shadowSide: THREE.FrontSide, envMapIntensity: 0.7 });
  h.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); if (dot(normal, normalize(vViewPosition)) < 0.0) normal = normalize(normal + normalize(vViewPosition) * 0.6);'); }; return h;
}
function markEyes(o) { const g = o.geometry; if (g.attributes.eye) return; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, e = new Float32Array(n), ids = o.skeleton.bones.map(b => /[LR]Eye$/.test(b.name)); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (ids[si.getComponent(i, k)]) e[i] += sw.getComponent(i, k); for (let i = 0; i < n; i++) e[i] = e[i] > 0.6 ? 1 : 0; g.setAttribute('eye', new THREE.BufferAttribute(e, 1)); }

export async function loadPerson(i, full = false) { // you are shown in full detail; the crowd uses lighter copies of the same people
  if (full && Q.name !== 'low') try { return await model('hd' + i, `assets/people/hd${i}.js`); } catch { /* fall back to the lighter copy */ }
  return model('p' + i, `assets/people/p${i}.js`);
}

const q0 = new THREE.Matrix4();
export class Person {
  constructor(gltf, idx) {
    this.idx = idx; this.sex = CAST[idx].sex; this.name = CAST[idx].name;
    this.root = new THREE.Group(); this.hold = new THREE.Group(); this.body = clone(gltf.scene); this.hold.add(this.body); this.root.add(this.hold);
    this.blob = new THREE.Mesh(blobGeo, blobMat); this.blob.position.y = 0.015; this.blob.renderOrder = 1; this.blob.layers.set(1); this.root.add(this.blob);
    this.bones = {};
    this.body.traverse(o => {
      if (o.isBone || o.name === 'Bip01') this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true; o.userData.keep = true; markEyes(o);
      const m = o.material;
      if (m.name.startsWith('opacity')) { o.material = m.userData.hair ||= hair(m); o.castShadow = false; }
      else if (!m.userData.human) { m.userData.human = true; human(m, m.name.startsWith('head')); }
      o.material.envMapIntensity = m.name.startsWith('opacity') ? 0.7 : 1;
    });
    this.rig = pack.bones.map(n => this.bones[nodeName(n)] || null); this.bind = this.rig.map(b => b ? b.quaternion.clone() : null);
    this.root.updateMatrixWorld(true); this.body.traverse(o => { if (o.isSkinnedMesh) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4).applyMatrix4(q0.copy(o.matrixWorld).invert()); o.frustumCulled = true; } }); // roomy enough for any pose, so people out of view cost nothing
    const hq = this.bones.Bip01_Head.getWorldQuaternion(new THREE.Quaternion()).invert(); this.fx = new THREE.Vector3(1, 0, 0).applyQuaternion(hq); this.fy = new THREE.Vector3(0, 1, 0).applyQuaternion(hq); // the face's own left-right and up axes
    this.pose = new Pose(); this.last = new Float32Array(NB * 4); this.off = new Float32Array(NB * 4); this.lastP = [0, 0, 0]; this.offP = [0, 0, 0]; this.inT = 0; this.inD = 1; this.fresh = true;
    this.phase = Math.random(); this.speed = 0; this.act = null; this.actT = 0; this.idle = pick2(['idle_neutral_01', 'idle_breathe_01']); this.idleT = Math.random() * 8; this.state = null; this.sT = 0;
    this.lift = 0; this.aimW = 0; this.aim = new THREE.Vector3(0, 0, 1); this.look = null; this.lookYaw = 0; this.lookPitch = 0; this.twist = 0; this.leanX = 0; this.leanZ = 0; this.yawV = 0; this.pYaw = null; this.pSpeed = 0; this.turnStep = 0; this.back = false; this.fallen = 0; this.down = false;
    this.blink = rand(1, 5); this.gaze = [0, 0, 0]; this.talk = 0; this.jaw = 0; this.legs = ['L', 'R'].map(s => ({ s, on: false, at: new THREE.Vector3(), off: new THREE.Vector3(), dy: 0 }));
    this.pos = this.root.position; this.solid = { x: 0, z: 0, y: 0, r: 0.32 }; this.skip = 0; this.air = false; this.near = true;
    this.apply(0);
  }
  get yaw() { return this.root.rotation.y; } set yaw(a) { this.root.rotation.y = a; }
  c(n) { return clip(`${this.sex}_${n}`); }
  settle(sec = 0.28) { this.inWant = sec; } // the next pose starts from wherever the body is now and eases across, keeping its momentum
  play(name, { once = false, then = null } = {}) { if (name === this.act && !once) return; this.act = name; this.once = once; this.then = then; this.actT = once ? 0 : name ? Math.random() * this.c(name).dur : 0; this.settle(0.45); }
  setSpeed(s) { this.speed = s; }
  to(state, t = 0, sec = 0.25) { this.state = state; this.sT = t; this.settle(sec); }
  start() { if (this.state !== 'run_start') this.to('run_start', 0.05, 0.16); }
  stop() { // step into the captured stop that matches the foot now landing; returns how fast the body travels while stopping
    const n = this.speed > 2.1 ? 'run_stop' : 'walk_stop', c = this.c(n), e = c.enter[Math.floor(this.phase * 12) % 12], v = clamp((this.at(c, e + 0.12) - this.at(c, e)) / 0.12, 0.6, 9); this.stopK = clamp(this.speed / v, 0.5, 2); this.to(n, e, 0.2);
  }
  at(c, t) { const f = clamp(t / c.dur, 0, 1) * (c.n - 1), i = Math.min(c.n - 2, f | 0); return c.fz[i] + (c.fz[i + 1] - c.fz[i]) * (f - i); }
  stopping(dt) { if (this.state !== 'run_stop' && this.state !== 'walk_stop') return null; const c = this.c(this.state), r = this.rate(); return Math.max(0, (this.at(c, this.sT + dt * r) - this.at(c, this.sT)) / Math.max(dt, 1e-3) * this.stopK); }
  rate() { return this.state === 'run_start' ? 1.3 : this.state === 'walk_stop' ? 1.25 : this.state === 'run_stop' ? 1.15 : 1; }
  leap(run) { const n = run ? 'jump_run' : 'jump_stand', c = this.c(n); this.to(n, c.up - (run ? 0.1 : 0.14), 0.13); this.airK = null; }
  land(moving) { if (!/^jump/.test(this.state || '')) this.to('jump_stand', this.c('jump_stand').down, 0.12); this.airK = null; const c = this.c(this.state); this.sT = Math.max(this.sT, c.down); this.landT = moving ? 0.2 : 1.05; }
  apply(dt) {
    const S = SPEED[this.sex], s = Math.max(this.speed, Math.min(0.5, this.turnStep)), P = this.pose; P.clear(); let c = this.state && this.c(this.state);
    if (c) {
      if (c.up != null) { if (this.air) this.sT = this.airK == null ? Math.min(this.sT + dt, c.up) : lerp(c.up, c.down, clamp(this.airK, 0, 0.97)); else { this.sT += dt * 1.1; if (this.sT > c.down) { this.landT -= dt; if (this.landT <= 0 || this.sT >= c.dur) { this.phase = c.exit; this.state = null; this.settle(0.25); } } } }
      else { this.sT += dt * this.rate(); if (this.sT >= c.dur - 0.02) { if (c.exit != null) this.phase = c.exit; this.state = null; this.settle(c.exit != null ? 0.12 : 0.3); } }
    }
    if (this.act && s > 0.15) { this.act = null; this.settle(0.3); }
    if (this.state) { c = this.c(this.state); addClip(P, c, this.sT, 1); }
    else if (this.act) {
      c = this.c(this.act); this.actT += dt; addClip(P, c, Math.min(this.actT, c.dur), 1);
      if (this.actT >= c.dur) { if (this.once) { const f = this.then; this.act = null; this.once = false; this.then = null; this.settle(0.45); f && f(); } else { this.actT %= c.dur; this.settle(0.3); } }
    } else { // standing, walking and running are one continuous scale of speed; every gait is lined up on its left footfall
      const a = this.idle, w = []; this.idleT += dt; c = this.c(a); if (this.idleT >= c.dur) { this.idleT -= c.dur; this.idle = pick2(['idle_neutral_01', 'idle_breathe_01', 'idle_breathe_01', 'idle_look_around_01', 'idle_waiting_01']); this.settle(0.5); }
      const G = S.gaits ||= [['walk_stroll_01', S.walk_stroll_01], ['walk_neutral', S.walk_neutral], ['walk_neutral', 1.8], ['run_slow_01', 2.15], ['run_neutral', S.run_neutral], ['run_fast_01', S.run_fast_01]];
      if (s < G[0][1]) { const k = smooth(s / G[0][1]); addClip(P, this.c(this.idle), this.idleT, 1 - k); if (k) w.push([G[0][0], k]); }
      else { let i = 0; while (i < G.length - 2 && s > G[i + 1][1]) i++; const k = clamp((s - G[i][1]) / (G[i + 1][1] - G[i][1]), 0, 1); if (G[i][0] === G[i + 1][0]) w.push([G[i][0], 1]); else w.push([G[i][0], 1 - k], [G[i + 1][0], k]); }
      let stride = 0, sum = 0; for (const [n, k] of w) { stride += k * S[n] * this.c(n).dur; sum += k; }
      if (sum) this.phase = (this.phase + (this.back ? -1 : 1) * dt * Math.max(s, 0.4) / (stride / sum) + 1) % 1; // steps match the ground covered
      for (const [n, k] of w) { const g = this.c(n); addClip(P, g, (this.phase + g.ph) % 1 * g.dur, k); }
    }
    // write the pose, easing out of whatever came before
    const q = P.q, L = this.last, F = this.off, start = this.inWant && !this.fresh && dt; if (this.inWant) { if (start) { this.inT = this.inD = this.inWant; } this.inWant = 0; } this.inT = Math.max(0, this.inT - (start ? 0 : dt)); const e = this.inT > 0 ? smooth(this.inT / this.inD) : 0;
    for (let i = 0; i < NB; i++) {
      const b = this.rig[i]; if (!b) continue; const o = i * 4; if (!P.w[i]) { b.quaternion.copy(this.bind[i]); continue; }
      const l = 1 / (Math.sqrt(q[o] * q[o] + q[o + 1] * q[o + 1] + q[o + 2] * q[o + 2] + q[o + 3] * q[o + 3]) || 1); b.quaternion.set(q[o] * l, q[o + 1] * l, q[o + 2] * l, q[o + 3] * l);
      if (start) { q1.set(L[o], L[o + 1], L[o + 2], L[o + 3]); q2.copy(b.quaternion).invert(); q1.multiply(q2); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w); q1.toArray(F, o); }
      if (e) { q1.set(F[o], F[o + 1], F[o + 2], F[o + 3]); q2.identity().slerp(q1, e); b.quaternion.premultiply(q2); }
      b.quaternion.toArray(L, o);
    }
    const pw = P.pw || 1; for (let k = 0; k < 3; k++) { let v = P.p[k] / pw; if (start) this.offP[k] = this.lastP[k] - v; if (e) v += this.offP[k] * e; this.lastP[k] = v; } this.bones.Bip01.position.set(this.lastP[0], this.lastP[1], this.lastP[2]); this.fresh = false;
  }
  // turn one bone so that it points from itself to its child along dir (world space)
  point(bone, child, dir, w) {
    const b = this.bones[bone], c = this.bones[child]; if (!b || !c) return;
    b.updateWorldMatrix(true, true); b.getWorldPosition(V); c.getWorldPosition(W); W.sub(V).normalize();
    q1.setFromUnitVectors(W, dir); b.getWorldQuaternion(q2); q3.copy(q1).multiply(q2); b.parent.getWorldQuaternion(q2).invert(); q3.premultiply(q2); b.quaternion.slerp(q3, w);
  }
  spin(bone, axis, a) { const b = this.bones[bone]; if (!b || Math.abs(a) < 1e-4) return; q1.setFromAxisAngle(axis, a); b.parent.getWorldQuaternion(q2); q3.copy(q2).invert().multiply(q1).multiply(q2); b.quaternion.premultiply(q3); b.updateWorldMatrix(false, false); } // extra turn about a world axis
  plant(l, ground, dt) { // plant the foot: hold it still while it bears weight, and fit it to slopes and steps
    const T = this.bones[`Bip01_${l.s}_Thigh`], C = this.bones[`Bip01_${l.s}_Calf`], A = this.bones[`Bip01_${l.s}_Foot`], O = this.bones[`Bip01_${l.s}_Toe0`];
    O.getWorldPosition(V); A.getWorldPosition(W); const base = this.pos.y, th = V.y - base - this.lift, ah = W.y - base - this.lift, down = !this.air && th < 0.05 && ah < 0.17;
    if (down && !l.on) { l.on = true; l.at.copy(V).add(l.off); }
    if (l.on) { l.off.subVectors(l.at, V).setY(0); if (!down || l.off.lengthSq() > 0.03) l.on = false; }
    if (!l.on) l.off.multiplyScalar(Math.exp(-13 * dt)); if (l.off.lengthSq() > 0.05) l.off.setLength(0.22);
    const g = this.air ? 0 : clamp(ground(V.x + l.off.x, V.z + l.off.z) - base, -0.4, 0.4); l.dy = damp(l.dy, g, down ? 22 : 12, dt);
    const push = Math.max(0, 0.02 - th), tx = E.copy(W).add(l.off); tx.y += l.dy - this.lift + push; if (l.off.lengthSq() < 1e-6 && Math.abs(tx.y - W.y) < 0.002) return;
    A.getWorldQuaternion(q4); T.getWorldPosition(H); C.getWorldPosition(K); const l1 = H.distanceTo(K), l2 = K.distanceTo(W); D.subVectors(tx, H); const d = clamp(D.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9995); D.normalize();
    const pole = K.sub(H); pole.addScaledVector(D, -pole.dot(D)); if (pole.lengthSq() < 1e-6) pole.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); pole.normalize(); const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), foot = E.copy(H).addScaledVector(D, d).clone(), knee = H.clone().addScaledVector(D, ca * l1).addScaledVector(pole, Math.sqrt(1 - ca * ca) * l1);
    this.point(T.name, C.name, D.subVectors(knee, H).normalize(), 1); C.updateWorldMatrix(true, false); C.getWorldPosition(H); this.point(C.name, A.name, D.subVectors(foot, H).normalize(), 1); C.updateWorldMatrix(false, false); C.getWorldQuaternion(q1).invert(); A.quaternion.copy(q1.multiply(q4)); A.updateWorldMatrix(false, true);
  }
  face(dt) { // blinks, small eye movements, a talking mouth
    const slide = (n, d) => { const b = this.bones[n]; if (b) { b.userData.at ||= b.position.clone(); b.position.copy(b.userData.at).addScaledVector(this.fy, d); } };
    const turn = (n, ax, a) => { const b = this.bones[n]; if (b) { q1.setFromAxisAngle(ax, a); b.quaternion.premultiply(q1); } };
    this.blink -= dt; if (this.blink < -0.17) this.blink = Math.random() < 0.15 ? 0.12 : rand(1.6, 5.5); const b = this.blink < 0 ? Math.sin(clamp(-this.blink / 0.17, 0, 1) * Math.PI) : 0;
    const g = this.gaze; g[2] -= dt; if (g[2] <= 0) { g[2] = rand(0.5, 2.6); g[0] = rand(-0.16, 0.16) * (this.look ? 0.35 : 1); g[1] = rand(-0.06, 0.05); } this.ex = damp(this.ex || 0, g[0] + (this.eyeYaw || 0), 32, dt); this.ey = damp(this.ey || 0, g[1] + (this.eyePitch || 0), 32, dt);
    for (const s of 'LR') { turn(`Bip01_${s}Eye`, this.fy, this.ex); turn(`Bip01_${s}Eye`, this.fx, -this.ey); slide(`Bip01_${s}EyeBlinkTop`, -b * LID.top + this.ey * 0.6); slide(`Bip01_${s}EyeBlinkBottom`, b * LID.low); }
    const on = this.talk > 0 || /talk|excited|laugh/.test(this.act || ''); this.talk = Math.max(0, this.talk - dt); this.mT = (this.mT || 0) + dt; const m = this.mT, v = on ? Math.max(0, Math.sin(m * 17) * 0.5 + Math.sin(m * 11.3 + 1) * 0.4 + Math.sin(m * 4.1) * 0.35) * (Math.sin(m * 1.3) > -0.75 ? 1 : 0.1) : 0; this.jaw = damp(this.jaw, v, 24, dt); turn('Bip01_MJaw', this.fx, this.jaw * 0.13);
  }
  update(dt, ground) {
    if (this.pYaw == null) this.pYaw = this.yaw; const yv = dt ? angDiff(this.pYaw, this.yaw) / dt : 0; this.pYaw = this.yaw; this.yawV = damp(this.yawV, clamp(yv, -7, 7), 10, dt); this.turnStep = this.speed < 0.3 && Math.abs(this.yawV) > 0.35 ? damp(this.turnStep, Math.min(0.5, Math.abs(this.yawV) * 0.3), 8, dt) : damp(this.turnStep, 0, 6, dt); if (this.turnStep < 0.02) this.turnStep = 0;
    this.apply(dt);
    // the body leans into speed, bends and braking, pivoting on the feet
    const ac = dt ? (this.speed - this.pSpeed) / dt : 0; this.pSpeed = this.speed; const free = this.air || this.state ? 0.35 : 1; this.leanX = damp(this.leanX, clamp(ac * 0.016, -0.09, 0.13) * free, 7, dt); this.leanZ = damp(this.leanZ, clamp(-this.yawV * this.speed * 0.02, -0.2, 0.2) * free, 7, dt); this.fallen = damp(this.fallen, this.down ? 1 : 0, this.down ? 5 : 6, dt); this.hold.rotation.set(this.leanX - this.fallen * 1.45, 0, this.leanZ); this.hold.position.y = this.fallen * 0.14; this.root.updateMatrixWorld(true);
    if (!this.near) { this.simple(ground, dt); return this.done(); }
    this.aimW = Math.max(0, this.aimW - dt * 1.7); const ak = smooth(clamp(this.aimW * 2, 0, 1)), ay = this.aimW > 0 ? clamp(angDiff(this.yaw, Math.atan2(this.aim.x, this.aim.z)), -1.7, 1.7) : 0; this.twist = damp(this.twist, ay * ak, 14, dt);
    // chest first, then neck, then eyes: the order in which people really turn to look
    let ly = 0, lp = 0; if (this.look && !/^danc/.test(this.act || '')) { this.bones.Bip01_Head.getWorldPosition(V); D.copy(this.look).sub(V); ly = angDiff(this.yaw, Math.atan2(D.x, D.z)); lp = Math.atan2(D.y, Math.hypot(D.x, D.z)); if (Math.abs(ly) > 2.1) ly = lp = 0; } else if (this.speed > 0.5) ly = clamp(this.yawV * 0.12, -0.4, 0.4);
    this.eyeYaw = clamp(ly - this.lookYaw, -0.4, 0.4); this.eyePitch = clamp(lp - this.lookPitch, -0.25, 0.25); this.lookYaw = damp(this.lookYaw, clamp(ly, -1.15, 1.15) * 0.88, 5.5, dt); this.lookPitch = damp(this.lookPitch, clamp(lp, -0.5, 0.5) * 0.7, 5.5, dt);
    const tw = this.twist, hy = this.lookYaw - tw * 0.4; for (const n of ['Bip01_Spine', 'Bip01_Spine1', 'Bip01_Spine2']) this.spin(n, UP, tw / 3 + this.lookYaw * 0.07); this.root.updateMatrixWorld(true); H.set(Math.cos(this.yaw + this.lookYaw), 0, -Math.sin(this.yaw + this.lookYaw)); this.spin('Bip01_Neck', UP, hy * 0.32); this.spin('Bip01_Neck', H, -this.lookPitch * 0.4); this.spin('Bip01_Head', UP, hy * 0.45); this.spin('Bip01_Head', H, -this.lookPitch * 0.6);
    if (ak > 0) { this.point('Bip01_R_UpperArm', 'Bip01_R_Forearm', this.aim, ak * 0.9); this.point('Bip01_R_Forearm', 'Bip01_R_Hand', this.aim, ak); }
    this.face(dt);
    if (ground && !this.down) { this.hold.updateMatrixWorld(true); let low = 0; if (!this.air) for (const l of this.legs) low = Math.min(low, l.dy); this.lift = damp(this.lift, low, 12, dt); this.hold.position.y += this.lift; this.hold.updateMatrixWorld(true); for (const l of this.legs) this.plant(l, ground, dt); }
    this.done();
  }
  simple(ground, dt) { if (!ground) return; let low = 9; for (const n of ['Bip01_L_Toe0', 'Bip01_R_Toe0']) { this.bones[n].getWorldPosition(V); low = Math.min(low, V.y - 0.02 - ground(V.x, V.z)); } this.lift = damp(this.lift, clamp(-low, -0.3, 0.3) * (this.speed > 2 ? 0 : 1), 14, dt); this.hold.position.y += this.lift; }
  done() { this.solid.x = this.pos.x; this.solid.z = this.pos.z; this.solid.y = this.pos.y; }
  hand(out) { return this.bones.Bip01_R_Hand.getWorldPosition(out); }
  aimAt(dir) { this.aim.copy(dir).normalize(); this.aimW = 1; }
}
const pick2 = a => a[Math.floor(Math.random() * a.length)];
export const LID = { top: 1.3, low: 0.12 };

/* ---------- a distant crowd: photographs of the same people, taken once, that always face the camera ---------- */
let atlas = null; const COLS = 8;
function photograph(folk) {
  if (atlas) return atlas; const cw = 160, ch = 256, rt = new THREE.WebGLRenderTarget(cw * COLS, ch * 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-0.7, 0.7, 2.22, -0.02, 0.1, 10), l = new THREE.DirectionalLight(0xdfe8ff, 2.2); c.position.set(0, 0, 4); c.layers.enable(0); l.position.set(1, 3, 3); s.add(l, new THREE.AmbientLight(0x8899cc, 1.1)); s.environment = scene.environment; s.environmentIntensity = 0.7;
  const old = renderer.getClearAlpha(), oc = renderer.getClearColor(new THREE.Color()).clone(); renderer.setClearColor(0x101420, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.autoClear = false;
  for (let k = 0; k < COLS * 2; k++) { const i = k % COLS % folk.length, p = new Person(folk[i], i); p.blob.visible = false; p.play(k < COLS ? 'cheer_03' : k % 2 ? 'gestic_laugh_low' : 'idle_look_around_01'); p.apply(0); for (let j = 0; j < 12; j++) p.apply(0.12 + i * 0.01); p.yaw = (k % 5 - 2) * 0.22; s.add(p.root); rt.viewport.set(k % COLS * cw, Math.floor(k / COLS) * ch, cw, ch); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(s, c); p.root.removeFromParent(); }
  renderer.autoClear = true; rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); renderer.setRenderTarget(null); renderer.setClearColor(oc, old); return atlas = rt.texture;
}
export function audience(parent, folk, places, light = 0.5) {
  const map = photograph(folk), g = new THREE.PlaneGeometry(1.4, 2.24).translate(0, 1.1, 0), cell = new Float32Array(places.length * 3), m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: map }, light: { value: light } },
    vertexShader: 'attribute vec3 cell; varying vec2 vU; varying float vL; void main(){ vU = (uv + cell.xy) / vec2(8.0, 2.0); vL = cell.z; vec3 o = instanceMatrix[3].xyz; vec3 r = normalize(cross(vec3(0,1,0), cameraPosition - o)); gl_Position = projectionMatrix * viewMatrix * vec4(o + r * position.x + vec3(0, position.y, 0), 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float light; varying vec2 vU; varying float vL; void main(){ vec4 c = texture2D(map, vU); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb / c.a * light * vL, 1.0); }' }), places.length), M = new THREE.Matrix4();
  places.forEach(([x, y, z], i) => { m.setMatrixAt(i, M.makeTranslation(x, y, z)); cell.set([Math.floor(Math.random() * COLS), Math.random() < 0.5 ? 0 : 1, 0.6 + Math.random() * 0.6], i * 3); }); g.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 3)); m.computeBoundingSphere(); m.boundingSphere.radius += 2; parent.add(m); return m;
}

/* ---------- people who live in a place ---------- */
export class Crowd {
  constructor(parent, solids, ground = () => 0) { this.parent = parent; this.solids = solids; this.list = []; this.ground = ground; }
  add(gltf, idx, x, z, yaw, o = {}) {
    const p = new Person(gltf, idx); p.pos.set(x, o.y || 0, z); p.yaw = yaw; p.o = o; p.casual = true; if (o.act) p.play(o.act); p.home = yaw; p.wait = rand(0, 3); p.leg = o.leg || 0;
    this.parent.add(p.root); this.list.push(p); if (o.solid !== false) this.solids.moving.push(p.solid); p.solid.r = o.r || 0.32; p.update(0); return p;
  }
  update(dt, player, cam) {
    for (const p of this.list) {
      const o = p.o, far = p.pos.distanceTo(cam); p.skip += dt;
      if (o.path) { // walk a loop, giving way to the player
        const t = o.path[p.leg], dx = t[0] - p.pos.x, dz = t[1] - p.pos.z, d = Math.hypot(dx, dz);
        const ax = player.x - p.pos.x, az = player.z - p.pos.z, ad = Math.hypot(ax, az), front = ad < 1.5 && (ax * Math.sin(p.yaw) + az * Math.cos(p.yaw)) > 0.2 * ad;
        if (d < 0.7) { p.leg = (p.leg + 1) % o.path.length; if (Math.random() < 0.15) p.wait = rand(2, 6); }
        p.wait = Math.max(0, p.wait - dt); const go = p.wait <= 0 && !front && !p.busy ? o.speed || 1.1 : 0;
        p.setSpeed(p.speed + clamp(go - p.speed, -1.5 * dt, 1.1 * dt)); if (p.speed < 0.02) p.speed = 0;
        if (go) { const e = clamp(angDiff(p.yaw, Math.atan2(dx, dz)) * 2.5, -1.7, 1.7); p.turnV = damp(p.turnV || 0, e, 5, dt); p.yaw += p.turnV * dt; } else p.turnV = 0;
        p.pos.x += Math.sin(p.yaw) * p.speed * dt; p.pos.z += Math.cos(p.yaw) * p.speed * dt;
        this.solids.collide(p.pos, 0.3, p.solid);
      }
      if (p.busy) p.yaw += clamp(angDiff(p.yaw, Math.atan2(player.x - p.pos.x, player.z - p.pos.z)), -3 * dt, 3 * dt);
      else if (!o.path) p.yaw += clamp(angDiff(p.yaw, p.home), -2 * dt, 2 * dt);
      p.near = far < 16; if (!p.busy) { const gx = player.x - p.pos.x, gz = player.z - p.pos.z, gd = Math.hypot(gx, gz); p.notice = gd < 3.6 && Math.abs(angDiff(p.yaw, Math.atan2(gx, gz))) < 1.3 ? Math.min(2.5, (p.notice || 0) + dt) : Math.max(0, (p.notice || 0) - dt); if (p.notice > 0.5 && gd < 5) (p.look ||= new THREE.Vector3()).set(player.x, player.y + 1.6, player.z); else p.look = null; }
      const step = far > 45 ? 0.12 : far > 22 ? 0.05 : 0; if (p.skip >= step) { p.update(p.skip, this.ground); p.skip = 0; } // distant people animate at a lower rate
    }
  }
}
