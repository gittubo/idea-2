// Realistic people: Microsoft Rocketbox bodies (MIT) driven by its motion-capture clips.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { renderer, scene, raw, bytes, model, clamp, damp, angDiff, rand, Q } from './engine.js';

export const CAST = [
  { name: 'Marcus', sex: 'm' }, { name: 'Imani', sex: 'f' }, { name: 'Daniel', sex: 'm' }, { name: 'Elena', sex: 'f' }, { name: 'Kofi', sex: 'm' },
  { name: 'Amara', sex: 'f' }, { name: 'Walter', sex: 'm' }, { name: 'Sofie', sex: 'f' }, { name: 'Owen', sex: 'm' }, { name: 'Robin', sex: 'f' },
  { name: 'Viktor', sex: 'm' }, { name: 'Claire', sex: 'f' }, { name: 'Lukas', sex: 'm' }, { name: 'Mei', sex: 'f' }
];
const clips = {}, SPEED = {};
let pack = null, buf = null;
const nodeName = n => THREE.PropertyBinding.sanitizeNodeName(n);
export async function loadClips() {
  if (pack) return;
  const p = await raw('clips', 'assets/people/clips.js'); buf = bytes(p.data); pack = p;
  for (const s of 'mf') { SPEED[s] = {}; for (const [k, c] of [['walk', 'walk_neutral'], ['stroll', 'walk_stroll_01'], ['run', 'run_neutral'], ['sprint', 'run_fast_01']]) { const r = p.clips[`${s}_${c}`]; SPEED[s][k] = r.move[2] / r.dur; } }
}
function clip(name) {
  if (clips[name]) return clips[name];
  const r = pack.clips[name]; if (!r) throw new Error('No clip ' + name);
  const times = Float32Array.from({ length: r.n }, (_, i) => i / (r.n - 1) * r.dur), tracks = [];
  r.b.forEach((b, k) => {
    if (!pack.bones[b].startsWith('Bip01')) return; // helper nodes the bodies don't have
    const q = new Int16Array(buf, r.off + k * r.n * 8, r.n * 4), v = new Float32Array(q.length); for (let i = 0; i < q.length; i++) v[i] = q[i] / 32767;
    tracks.push(new THREE.QuaternionKeyframeTrack(nodeName(pack.bones[b]) + '.quaternion', times, v));
  });
  const p = new Float32Array(buf, r.poff, r.n * 3).slice(); // hips: the game moves the body, so take the forward travel out
  const x0 = p[0]; for (let i = 0; i < r.n; i++) { p[i * 3] -= x0 + r.move[0] * i / (r.n - 1); p[i * 3 + 2] -= r.move[2] * i / (r.n - 1); }
  tracks.push(new THREE.VectorKeyframeTrack('Bip01.position', times, p));
  return clips[name] = new THREE.AnimationClip(name, r.dur, tracks);
}

const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(0.5, 'rgba(0,0,0,.32)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobGeo = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false });

const V = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
export async function loadPerson(i) { return model('p' + i, `assets/people/p${i}.js`); }
export class Person {
  constructor(gltf, idx) {
    this.idx = idx; this.sex = CAST[idx].sex; this.name = CAST[idx].name;
    this.root = new THREE.Group(); this.body = clone(gltf.scene); this.root.add(this.body);
    this.blob = new THREE.Mesh(blobGeo, blobMat); this.blob.position.y = 0.015; this.blob.renderOrder = 1; this.blob.layers.set(1); this.root.add(this.blob);
    this.bones = {};
    this.body.traverse(o => {
      if (o.isBone || o.name === 'Bip01') this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.keep = true;
      const m = o.material;
      if (m.name.startsWith('opacity')) { m.transparent = false; m.alphaTest = 0.42; m.side = THREE.DoubleSide; m.alphaToCoverage = Q.msaa > 0; m.roughness = 0.6; m.shadowSide = THREE.FrontSide; o.castShadow = false; }
      m.envMapIntensity = 0.9;
    });
    this.mix = new THREE.AnimationMixer(this.body); this.acts = {}; this.w = {}; this.phase = Math.random(); this.speed = 0; this.vis = 0;
    this.act = null; this.idle = Math.random() < 0.5 ? 'idle_neutral_01' : 'idle_breathe_01'; this.lift = 0; this.aimW = 0; this.aim = new THREE.Vector3(0, 0, 1); this.look = null; this.lookW = 0;
    this.pos = this.root.position; this.solid = { x: 0, z: 0, y: 0, r: 0.32 }; this.skip = 0; this.air = false;
    this.apply(0);
  }
  get yaw() { return this.root.rotation.y; } set yaw(a) { this.root.rotation.y = a; }
  a(name) {
    if (!this.acts[name]) { const a = this.mix.clipAction(clip(`${this.sex}_${name}`)); a.play(); a.setEffectiveWeight(0); a.time = Math.random() * a.getClip().duration; this.acts[name] = a; }
    return this.acts[name];
  }
  play(name, { once = false, then = null } = {}) { this.act = name; this.once = once; this.then = then; if (name) { const a = this.a(name); if (once) { a.time = 0; } } }
  setSpeed(s) { this.speed = s; }
  apply(dt) {
    const S = SPEED[this.sex], s = this.speed, want = {};
    if (this.act && s < 0.15) want[this.act] = 1;
    else if (s < 0.05) want[this.idle] = 1;
    else {
      const gait = this.casual ? ['walk_stroll_01', S.stroll] : ['walk_neutral', S.walk], run = ['run_neutral', S.run], spr = ['run_fast_01', S.sprint];
      if (s < 0.6) { want[this.idle] = 1 - s / 0.6; want[gait[0]] = s / 0.6; }
      else if (s < 1.9) want[gait[0]] = 1;
      else if (s < 2.7) { const k = (s - 1.9) / 0.8; want[gait[0]] = 1 - k; want[run[0]] = k; }
      else if (s < 4) want[run[0]] = 1;
      else if (s < 5) { want[run[0]] = 5 - s; want[spr[0]] = s - 4; }
      else want[spr[0]] = 1;
    }
    for (const k in want) this.a(k);
    let stride = 0, sum = 0;
    for (const k in this.acts) { const t = want[k] || 0; this.w[k] = dt ? damp(this.w[k] ?? t, t, 9, dt) : t; if (this.w[k] < 0.004) this.w[k] = 0; }
    const moving = { walk_neutral: S.walk, walk_stroll_01: S.stroll, run_neutral: S.run, run_fast_01: S.sprint };
    for (const k in moving) if (this.w[k]) { stride += this.w[k] * moving[k] * this.acts[k].getClip().duration; sum += this.w[k]; }
    if (sum && !this.air) this.phase = (this.phase + dt * Math.max(s, 0.5) / (stride / sum)) % 1; // steps match the ground covered, so feet don't slide
    for (const k in this.acts) {
      const a = this.acts[k], d = a.getClip().duration; a.setEffectiveWeight(this.w[k]); if (!this.w[k]) continue;
      if (k in moving) a.time = this.phase * d;
      else { a.time += dt; if (a.time >= d) { if (this.once && k === this.act) { a.time = d - 1e-3; const f = this.then; this.act = null; this.once = false; this.then = null; f && f(); } else a.time %= d; } }
    }
    this.mix.update(0);
  }
  // turn one bone so that it points from itself to its child along dir (world space)
  point(bone, child, dir, w) {
    const b = this.bones[bone], c = this.bones[child]; if (!b || !c) return;
    b.updateWorldMatrix(true, true); b.getWorldPosition(V); c.getWorldPosition(W); W.sub(V).normalize();
    q1.setFromUnitVectors(W, dir); b.getWorldQuaternion(q2); q3.copy(q1).multiply(q2); b.parent.getWorldQuaternion(q2).invert(); q3.premultiply(q2); b.quaternion.slerp(q3, w);
  }
  update(dt, ground) {
    this.apply(dt);
    this.aimW = Math.max(0, this.aimW - dt * 2.2);
    if (this.aimW > 0) { const w = clamp(this.aimW * 2, 0, 1), k = w * w * (3 - 2 * w); this.point('Bip01_R_UpperArm', 'Bip01_R_Forearm', this.aim, k * 0.95); this.point('Bip01_R_Forearm', 'Bip01_R_Hand', this.aim, k); }
    const goal = this.look && this.act !== 'dancing_cool' && this.act !== 'dancing_neutral' ? 1 : 0; this.lookW = damp(this.lookW, goal, 5, dt);
    if (this.look) (this.lookP ||= new THREE.Vector3()).copy(this.look);
    if (this.lookW > 0.02 && this.lookP) { // turn the head toward whoever they are talking to
      const h = this.bones.Bip01_Head; h.getWorldPosition(V); D.copy(this.lookP).sub(V); const a = clamp(angDiff(this.yaw, Math.atan2(D.x, D.z)), -1, 1), e = clamp(Math.atan2(D.y, Math.hypot(D.x, D.z)), -0.4, 0.4);
      q1.setFromAxisAngle(V.set(0, 1, 0), a * 0.8 * this.lookW); q2.setFromAxisAngle(V.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), -e * 0.7 * this.lookW); q1.multiply(q2);
      h.getWorldQuaternion(q2); q3.copy(q1).multiply(q2); h.parent.getWorldQuaternion(q2).invert(); h.quaternion.copy(q3.premultiply(q2));
    }
    if (ground && !this.air) { // keep the lower foot on the drawn ground, on slopes and steps
      let low = 9; this.root.updateWorldMatrix(true, true);
      for (const n of ['Bip01_L_Toe0', 'Bip01_R_Toe0']) { this.bones[n].getWorldPosition(V); low = Math.min(low, V.y - this.body.position.y - this.rest() - ground(V.x, V.z)); }
      const t = this.speed > 2.2 ? clamp(-low, 0, 0.3) : clamp(-low, -0.3, 0.3); this.lift = damp(this.lift, t, 14, dt); this.body.position.y = this.lift;
    }
    this.solid.x = this.pos.x; this.solid.z = this.pos.z; this.solid.y = this.pos.y;
  }
  rest() { return this.toe ??= 0.028; } // height of the toe joint above the sole
  hand(out) { return this.bones.Bip01_R_Hand.getWorldPosition(out); }
  aimAt(dir) { this.aim.copy(dir).normalize(); this.aimW = 1; }
}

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
  places.forEach(([x, y, z], i) => { m.setMatrixAt(i, M.makeTranslation(x, y, z)); cell.set([Math.floor(Math.random() * COLS), Math.random() < 0.5 ? 0 : 1, 0.6 + Math.random() * 0.6], i * 3); }); g.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 3)); m.frustumCulled = false; parent.add(m); return m;
}

/* ---------- people who live in a place ---------- */
export class Crowd {
  constructor(parent, solids) { this.parent = parent; this.solids = solids; this.list = []; }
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
        p.setSpeed(damp(p.speed, go, 5, dt)); if (p.speed < 0.04) p.speed = 0;
        if (go) p.yaw += clamp(angDiff(p.yaw, Math.atan2(dx, dz)), -2.2 * dt, 2.2 * dt);
        p.pos.x += Math.sin(p.yaw) * p.speed * dt; p.pos.z += Math.cos(p.yaw) * p.speed * dt;
        this.solids.collide(p.pos, 0.3, p.solid);
      }
      if (p.busy) p.yaw += clamp(angDiff(p.yaw, Math.atan2(player.x - p.pos.x, player.z - p.pos.z)), -3 * dt, 3 * dt);
      else if (!o.path) p.yaw += clamp(angDiff(p.yaw, p.home), -2 * dt, 2 * dt);
      const step = far > 45 ? 0.12 : far > 22 ? 0.05 : 0; if (p.skip >= step) { p.update(p.skip); p.skip = 0; } // distant people animate at a lower rate
    }
  }
}
