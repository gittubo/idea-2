// Velocity: a wet city circuit at night. Two laps against three rivals.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, damp, lerp, angDiff, rand, Q, Solids, model, surface, setSky, setBloom, look, reflective, useMirror, hemi } from './engine.js';
import { audience, loadPerson } from './people.js';
import { Batch, boxG, taper, sweep, hull, glow, facade, sign, gate, scatter, seeded, Sparks, dispose, dot } from './kit.js';

const W = 7.5, LAPS = 2; // half the road width in metres
const PTS = [[0, 0], [0, -110], [-14, -190], [-70, -232], [-140, -214], [-168, -150], [-150, -92], [-176, -34], [-232, 2], [-240, 74], [-186, 120], [-112, 104], [-66, 142], [-22, 136], [0, 84]];
const PAINT = [0xb3121d, 0x1e5bd8, 0xe8e9ec, 0xe0a010];

export async function buildVelocity(G) {
  const root = new THREE.Group(), solids = new Solids(), R = seeded(21), things = [], rr = (a, b) => a + R() * (b - a);
  const [folk, paving, tar, carG] = await Promise.all([Promise.all(Array.from({ length: 8 }, (_, i) => loadPerson(i))), surface('concrete_tiles_02', 160, { color: 0x4d5364, roughness: 0.7, metalness: 0.1, envMapIntensity: 0.6 }), surface('asphalt_track', 1, { color: 0x8f949f, roughness: 0.62, metalness: 0.05, normalScale: new THREE.Vector2(0.7, 0.7) }), model('car')]);
  await setSky('night', { gain: 0.2, env: 0.7, tint: 0xd8d4ea, haze: 0x2a2c44, hazeH: 0.22, sunI: 1.1, sunC: 0xa9c4ff, fog: 0.0021, minEl: 0.5, turn: 0.1 });
  setBloom(0.5, 0.7, 1.0); look.tint.value.set(0.9, 0.98, 1.16); look.sat.value = 1.12; hemi.color.set(0x5f7fc0); hemi.groundColor.set(0x1a1626); hemi.intensity = 0.5;
  const curve = new THREE.CatmullRomCurve3(PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'); curve.arcLengthDivisions = 2400; const len = curve.getLength(), N = 800, P = [], Tn = [];
  for (let i = 0; i < N; i++) { P.push(curve.getPointAt(i / N)); Tn.push(curve.getTangentAt(i / N)); }
  const turn = P.map((_, i) => { const a = Tn[(i + N - 8) % N], b = Tn[(i + 10) % N]; return angDiff(Math.atan2(a.x, a.z), Math.atan2(b.x, b.z)) / (18 * len / N); }); // curvature
  // nearest place on the track, searched round the last known one
  const locate = (x, z, i0) => { let best = 1e9, bi = 0; if (i0 == null) { for (let i = 0; i < N; i += 2) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < best) { best = d; bi = i; } } } else for (let k = -14; k <= 14; k++) { const i = (i0 + k + N) % N, d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < best) { best = d; bi = i; } } const t = Tn[bi], dx = x - P[bi].x, dz = z - P[bi].z; return { i: bi, side: dx * t.z - dz * t.x, along: dx * t.x + dz * t.z }; };

  const steel = hull(0x8a93a6), dark = hull(0x2d3340), red = glow(0xff2f4a, 3), blue = glow(0x3fa0ff, 3), warm = glow(0xffc27a, 3), white = new THREE.MeshStandardMaterial({ color: 0xdfe3ea, roughness: 0.5 }), wins = [4, 5, 6].map(s => facade({ seed: s, lit: 0.42, warm: 0.4, cols: 8 + s, power: 1.5 })); for (const m of [steel, dark, ...wins]) m.side = THREE.DoubleSide;
  const B = new Batch(), Far = new Batch(), L = new Batch();
  const rg = sweep(curve, N, [[-W - 2.4, 0.005], [-W, 0.01], [0, 0.03], [W, 0.01], [W + 2.4, 0.005]], 1, true), u = rg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) / 5, u.getX(i) / 5);
  tar.side = THREE.DoubleSide; const road = new THREE.Mesh(rg, reflective(tar, 0.85)); road.receiveShadow = true; root.add(road);
  const gmat = reflective(paving, 0.6), ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), gmat); ground.position.y = -0.04; ground.receiveShadow = true; root.add(ground); useMirror(0, [road, ground]);
  L.add(white, sweep(curve, N, [[-W + 0.35, 0.03], [-W + 0.55, 0.03]], 8, true)); L.add(white, sweep(curve, N, [[W - 0.55, 0.03], [W - 0.35, 0.03]], 8, true)); white.side = THREE.DoubleSide; L.build(root, { shadow: false, mirror: false });
  // walls with a light line, kerbs in tight bends
  for (const s of [-1, 1]) { const o = s * (W + 2.6); B.add(dark, sweep(curve, N, [[o, 0], [o - s * 0.12, 0.95], [o + s * 0.4, 0.95], [o + s * 0.5, 0]], 8, true)); B.add(s > 0 ? red : blue, sweep(curve, N, [[o - s * 0.13, 0.84], [o - s * 0.05, 0.96]], 8, true)); }
  const kerbA = [], kerbB = []; for (let i = 0; i < N; i++) { const c = turn[i]; if (Math.abs(c) < 0.008) continue; const s = Math.sign(c), p = P[i], t = Tn[i], g = boxG(1, 0.05, len / N * 1.02), o = s * (W + 0.35); g.rotateY(Math.atan2(t.x, t.z)); g.translate(p.x + t.z * o, 0.03, p.z - t.x * o); (i >> 1 & 1 ? kerbA : kerbB).push(g); }
  for (const [l, c] of [[kerbA, 0xb01822], [kerbB, 0xd8dbe2]]) if (l.length) { const m = new THREE.Mesh(mergeGeometries(l), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 })); m.receiveShadow = true; root.add(m); }
  // lamps lean over the road
  for (let i = 0; i < N; i += 16) { const p = P[i], t = Tn[i], s = i >> 4 & 1 ? 1 : -1, o = s * (W + 3.6), x = p.x + t.z * o, z = p.z - t.x * o, a = Math.atan2(-s * t.z, s * t.x); B.add(steel, taper(0.42, 0.42, 0.18, 0.18, 9), x, 0, z, a); B.add(steel, boxG(0.18, 0.14, 4.4), x + Math.sin(a) * 2, 9, z + Math.cos(a) * 2, a); B.add(i % 64 < 32 ? warm : blue, boxG(0.34, 0.06, 2.4), x + Math.sin(a) * 3.1, 8.9, z + Math.cos(a) * 3.1, a); }
  // painted pools of light under the lamps: cheap, and it reads as wet tarmac
  { const pg = [], pc = new THREE.Mesh(); for (let i = 0; i < N; i += 16) { const p = P[i], t = Tn[i], s = i >> 4 & 1 ? 1 : -1, g = new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2); g.translate(p.x + t.z * s * 3.2, 0.045, p.z - t.x * s * 3.2); pg.push(g); } pc.geometry = mergeGeometries(pg); pc.material = new THREE.MeshBasicMaterial({ map: dot(), color: 0xffd0a0, transparent: true, opacity: 0.17, depthWrite: false, blending: THREE.AdditiveBlending }); pc.layers.set(1); root.add(pc); }
  // arches, start line, stands
  const arch = (i, m, text) => { const p = P[i], t = Tn[i], a = Math.atan2(t.x, t.z), o = W + 3.4; for (const s of [-1, 1]) { B.add(dark, taper(1.8, 1.8, 1.1, 1.1, 9.5), p.x + t.z * o * s, 0, p.z - t.x * o * s, a); B.add(m, boxG(0.12, 9, 0.12), p.x + t.z * (o - 0.95) * s, 4.7, p.z - t.x * (o - 0.95) * s, a); } B.add(steel, boxG(o * 2 + 1.6, 1.9, 1.5), p.x, 9.6, p.z, a); B.add(m, boxG(o * 2, 0.12, 0.1), p.x - t.x * 0.8, 8.72, p.z - t.z * 0.8, a); if (text) { const g = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.7), sign([text], { w: 14, h: 1.7, px: 64, color: '#ff5a6c' })); g.position.set(p.x - t.x * 0.8, 9.65, p.z - t.z * 0.8); g.rotation.y = a + Math.PI; root.add(g); } };
  arch(6, red, 'VELOCITY'); for (let k = 1; k < 7; k++) arch(Math.floor(k * N / 7) + 9, k & 1 ? blue : red);
  { const p = P[6], t = Tn[6], a = Math.atan2(t.x, t.z), c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) & 1 ? '#e8e8e8' : '#101010'; g.fillRect(i * 8, j * 8, 8, 8); } const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), roughness: 0.5 })); m.position.set(p.x, 0.05, p.z); m.rotation.y = a; root.add(m); }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const z = 20 - k * 27; for (let r = 0; r < 5; r++) { B.add(r & 1 ? steel : dark, boxG(2.2, 1.1 + r * 1.05, 25), s * (17 + r * 2.2), (1.1 + r * 1.05) / 2, z); B.add(r % 2 ? blue : warm, boxG(0.05, 0.05, 25), s * (15.9 + r * 2.2), 1.1 + r * 1.05, z); } B.add(steel, boxG(14, 0.4, 26), s * 22, 10.4, z, 0, 0, s * 0.12); for (const q of [-12, 12]) B.add(dark, boxG(0.5, 10.4, 0.5), s * 28, 5.2, z + q); }
  audience(root, folk, Array.from({ length: Q.name === 'low' ? 170 : 480 }, (_, i) => { const r = Math.floor(R() * 5); return [(i & 1 ? 1 : -1) * (17 + r * 2.2 + rr(-0.3, 0.3)), 1.1 + r * 1.05, rr(-73, 32)]; }), 0.5);
  // city
  for (let k = 0; k < (Q.name === 'low' ? 220 : 420); k++) { const x = rr(-560, 330), z = rr(-560, 460), l = locate(x, z), w = rr(16, 30), d = rr(16, 30); if (Math.hypot(P[l.i].x - x, P[l.i].z - z) < 19 + Math.max(w, d) * 0.72 || (Math.abs(x) < 52 && z > -95 && z < 55)) continue; const near = Math.hypot(P[l.i].x - x, P[l.i].z - z), h = rr(24, 70) + (R() < 0.25 ? rr(40, 150) : 0), m = wins[k % 3]; Far.add(m, taper(w, d, w, d, h, 32), x, 0, z, 0); if (R() < 0.5) Far.add(m, taper(w * 0.7, d * 0.7, w * 0.62, d * 0.62, h * 0.5, 32), x, h, z); Far.add(steel, boxG(w + 0.8, 1, d + 0.8), x, h, z); if (near < 130 && R() < 0.55) Far.add([red, blue, warm][k % 3], boxG(0.4, h * 0.7, 0.4), x + w / 2 + 0.2, h * 0.45, z + d / 2 + 0.2); }
  B.build(root); Far.build(root, { shadow: false });

  /* cars */
  const built = (() => { // merge the body by material, keep the four wheels separate
    const by = new Map(), wheels = {}; carG.scene.traverse(o => { if (!o.isMesh) return; let w = null, p = o; while (p) { if (/^Wheel/.test(p.name)) w = p; p = p.parent; } const g = o.geometry.clone(); for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(o.matrixWorld); const key = w ? w.name : 'body'; if (w) { const e = w.matrixWorld.elements; wheels[key] ||= { at: new THREE.Vector3(e[12], e[13], e[14]) }; } const kk = key + '|' + o.material.name; (by.get(kk) || by.set(kk, { key, mat: o.material, g: [] }).get(kk)).g.push(flat); });
    const box = new THREE.Box3().setFromObject(carG.scene); return { parts: [...by.values()].map(b => ({ key: b.key, mat: b.mat, geo: mergeGeometries(b.g.map(g => { for (const a of ['position', 'normal', 'uv']) if (g.attributes[a].isInterleavedBufferAttribute || !(g.attributes[a].array instanceof Float32Array)) { const s = g.attributes[a], f = new Float32Array(s.count * s.itemSize); for (let i = 0; i < s.count; i++) for (let j = 0; j < s.itemSize; j++) f[i * s.itemSize + j] = s.getComponent(i, j); g.setAttribute(a, new THREE.BufferAttribute(f, s.itemSize)); } return g; })) })), wheels, box }; })();
  const nose = (() => { let z = 0; carG.scene.traverse(o => { if (/Headlights/.test(o.name)) z = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).z; }); return Math.sign(z) || 1; })();
  const blobM = new THREE.MeshBasicMaterial({ map: dot(), color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false });
  class Car {
    constructor(i, slot) {
      this.i = i; this.g = new THREE.Group(); this.tilt = new THREE.Group(); this.g.add(this.tilt); this.wheels = []; const flip = new THREE.Group(); flip.rotation.y = nose > 0 ? 0 : Math.PI; this.tilt.add(flip); const groups = {};
      for (const k in built.wheels) { const s = new THREE.Group(), r = new THREE.Group(); s.position.copy(built.wheels[k].at); s.add(r); flip.add(s); groups[k] = r; this.wheels.push({ s, r, front: /Front/.test(k) }); }
      for (const p of built.parts) { let m = p.mat; const n = m.name; if (/^Paint 1/.test(n)) { m = new THREE.MeshPhysicalMaterial({ color: PAINT[i], metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04 }); } else if (/^Paint 2/.test(n)) m = new THREE.MeshPhysicalMaterial({ color: 0x11141b, metalness: 0.6, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }); else if (/Glass/.test(n)) m = new THREE.MeshPhysicalMaterial({ color: 0x0a0f18, metalness: 0.2, roughness: 0.03, transparent: true, opacity: 0.72 }); else if (/Brakelight/.test(n)) m = this.brake = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.12, 0.08) }); else if (/Headlight/.test(n)) m = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.4, 6.4) }); const me = new THREE.Mesh(p.geo, m); me.castShadow = !/Glass|light/i.test(n); me.receiveShadow = true; if (p.key === 'body') flip.add(me); else { me.position.copy(built.wheels[p.key].at).negate(); groups[p.key].add(me); } }
      const y = built.box.min.y; flip.position.y = -y; const b = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6.4).rotateX(-Math.PI / 2), blobM); b.position.y = 0.05; b.layers.set(1); this.g.add(b);
      this.pos = this.g.position; this.v = 0; this.vx = 0; this.steer = 0; this.yaw = 0; this.i0 = null; this.lap = 0; this.prog = 0; this.done = 0; this.boost = 1; this.side0 = [-3.4, 3.4, -3.4, 3.4][slot]; this.place(slot); root.add(this.g);
    }
    place(slot) { const i = N - 7 - slot * 5, p = P[i], t = Tn[i]; this.pos.set(p.x + t.z * this.side0, 0, p.z - t.x * this.side0); this.yaw = Math.atan2(t.x, t.z); this.i0 = i; this.prog = i - N; this.lap = 0; this.v = this.vx = 0; this.done = 0; this.boost = 1; this.g.rotation.y = this.yaw; }
    drive(dt, gas, steer, brake, boost, power = 1) {
      const top = 62 * power, bo = boost && this.boost > 0.02 && gas > 0; this.boost = clamp(this.boost + (bo ? -dt * 0.34 : dt * 0.07), 0, 1); this.bo = bo;
      const a = gas > 0 ? gas * (bo ? 27 : 17) * power * Math.max(0, 1 - (this.v / (bo ? top * 1.22 : top)) ** 2) : gas * 12; this.v += a * dt; if (brake) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 34 * dt); this.v -= this.v * 0.05 * dt; if (this.v < -9) this.v = -9;
      this.steer = damp(this.steer, steer, 8, dt); const grip = brake && Math.abs(this.v) > 14 ? 2.1 : 7.5, w = this.steer * clamp(this.v / 9, -1, 1) * lerp(1.9, 0.86, clamp(Math.abs(this.v) / 62, 0, 1)) * (grip < 5 ? 1.3 : 1);
      this.yaw += w * dt; this.vx -= w * this.v * dt * 0.42; this.vx = damp(this.vx, 0, grip, dt); this.move(dt, w);
    }
    move(dt, w) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.pos.x += (s * this.v + c * this.vx) * dt; this.pos.z += (c * this.v - s * this.vx) * dt;
      const l = locate(this.pos.x, this.pos.z, this.i0); let d = l.i - this.i0; if (d > N / 2) d -= N; if (d < -N / 2) d += N; this.prog += d; this.i0 = l.i; this.side = l.side; const lim = W + 1.55; this.hitWall = 0;
      if (Math.abs(l.side) > lim) { const t = Tn[l.i], sg = Math.sign(l.side), over = Math.abs(l.side) - lim; this.pos.x -= t.z * sg * over; this.pos.z += t.x * sg * over; const face = angDiff(this.yaw, Math.atan2(t.x, t.z) + (this.v < 0 ? Math.PI : 0)); this.hitWall = Math.min(1, Math.abs(Math.sin(face)) * Math.abs(this.v) / 25); this.yaw += clamp(face, -0.5, 0.5) * Math.min(1, dt * 7); this.v *= 1 - Math.min(0.9, (0.25 + Math.abs(Math.sin(face)) * 3) * dt * 2.4); this.vx *= 0.6; }
      this.g.rotation.y = this.yaw; this.roll = damp(this.roll || 0, clamp(-w * this.v * 0.0016, -0.05, 0.05), 6, dt); this.tilt.rotation.z = this.roll; this.tilt.rotation.x = damp(this.tilt.rotation.x, this.bo ? -0.018 : 0, 4, dt);
      for (const k of this.wheels) { k.r.rotation.x += (nose > 0 ? 1 : -1) * this.v / 0.36 * dt; if (k.front) k.s.rotation.y = this.steer * 0.42; }
    }
    ai(dt, player, skill) {
      const look = Math.floor(6 + this.v * 0.34), i = (this.i0 + look) % N, p = P[i], t = Tn[i]; let c = 0; for (let k = 4; k < 44; k += 4) c = Math.max(c, Math.abs(turn[(this.i0 + k) % N]) * (1 - k / 90)); const line = clamp(turn[(this.i0 + 16) % N] * 190, -4.2, 4.2) + this.side0 * 0.45; this.off = damp(this.off ?? this.side0, line, 1.2, dt);
      const x = p.x + t.z * this.off, z = p.z - t.x * this.off, d = angDiff(this.yaw, Math.atan2(x - this.pos.x, z - this.pos.z)), gap = clamp((player.prog - this.prog) / N, -0.12, 0.12), want = Math.min(62, Math.sqrt(15 / Math.max(c, 0.003))) * (skill + gap * 0.9); this.drive(dt, this.v < want ? 1 : 0, clamp(d * 2.6, -1, 1), this.v > want + 5, false, skill + gap * 0.5);
    }
  }
  const cars = [new Car(0, 3), new Car(1, 0), new Car(2, 1), new Car(3, 2)], me = cars[0], names = ['You', 'Kofi', 'Mei', 'Viktor'], sparks = new Sparks(root, 700);
  const spot = new THREE.SpotLight(0xdfe9ff, 900, 75, 0.5, 0.6, 1.6); me.g.add(spot, spot.target); spot.position.set(0, 0.9, 1.4); spot.target.position.set(0, 0, 22);
  const st = { phase: 'grid', count: 3.99, time: 0, best: null, place: 4, stake: 0 }; let order = [], over = null;
  const rank = () => { order = [...cars].sort((a, b) => (b.done ? 1e6 - b.done : b.prog) - (a.done ? 1e6 - a.done : a.prog)); st.place = order.indexOf(me) + 1; };
  G.goal('Win the race', () => st.phase === 'grid' ? 'Get ready' : `Lap ${clamp(Math.floor(me.prog / N) + 1, 1, LAPS)} of ${LAPS} · Position ${st.place} of 4`);
  return {
    id: 'velocity', name: 'Velocity', sub: 'Racing world', root, solids, things, sparks, ground: () => 0, spawn: [0, 0, 0], yaw: Math.PI, shadow: 40, car: me, cars, race: st, len,
    map: { r: 150, marks: () => cars.slice(1).map(c => [c.pos.x, c.pos.z, PAINT[c.i]]), line: P.filter((_, i) => i % 8 === 0).map(p => [p.x, p.z]) },
    start(stake) { st.stake = stake; st.phase = 'count'; st.count = 3.99; },
    restart() { cars.forEach((c, i) => c.place([3, 0, 1, 2][i])); st.phase = 'grid'; st.time = 0; over = null; },
    drive(dt, inp, power) {
      if (st.phase === 'count') { const n = Math.floor(st.count); st.count -= dt; if (Math.floor(st.count) !== n) G.sound(st.count < 1 ? 'go' : 'beep'); G.count(st.count > 0 ? Math.ceil(st.count - 0.99) || 'GO' : null); if (st.count < 0.99) st.phase = 'race'; }
      const live = st.phase === 'race' || st.phase === 'done'; if (st.phase === 'race' && st.count > -1) { st.count -= dt; if (st.count <= 0) G.count(null); }
      if (live) { if (!me.done) { st.time += dt; me.drive(dt, inp.gas, inp.steer, inp.brake, inp.boost, power); } else me.ai(dt, me, 0.6); cars.slice(1).forEach((c, k) => c.ai(dt, me, c.done ? 0.6 : [0.97, 0.93, 0.89][k])); } else for (const w of me.wheels) if (w.front) w.s.rotation.y = damp(w.s.rotation.y, inp.steer * 0.42, 8, dt);
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const A = cars[a], C = cars[b], dx = C.pos.x - A.pos.x, dz = C.pos.z - A.pos.z, d = Math.hypot(dx, dz); if (d > 0.01 && d < 2.7) { const k = (2.7 - d) / 2 / d; A.pos.x -= dx * k; A.pos.z -= dz * k; C.pos.x += dx * k; C.pos.z += dz * k; const m = (A.v + C.v) / 2; A.v = lerp(A.v, m, 0.12); C.v = lerp(C.v, m, 0.12); if (a === 0) G.shake(0.12); } }
      if (me.hitWall > 0.12) { G.shake(me.hitWall * 0.5); const s = Math.sign(me.side), t = Tn[me.i0]; for (let k = 0; k < 5; k++) sparks.emit(me.pos.x + t.z * s * 1, 0.5, me.pos.z - t.x * s * 1, rand(-3, 3) + Math.sin(me.yaw) * me.v * 0.4, rand(1, 4), rand(-3, 3) + Math.cos(me.yaw) * me.v * 0.4, { color: 0xffa040, power: 3, size: 0.08, life: 0.5, grav: 9 }); }
      for (const c of cars) { if (c.bo) for (const s of [-0.5, 0.5]) sparks.emit(c.pos.x - Math.sin(c.yaw) * 2.35 + Math.cos(c.yaw) * s, 0.42, c.pos.z - Math.cos(c.yaw) * 2.35 - Math.sin(c.yaw) * s, Math.sin(c.yaw) * c.v * 0.75, 0, Math.cos(c.yaw) * c.v * 0.75, { color: 0x5fb0ff, power: 2.4, size: 0.42, life: 0.16 }); if (!c.done && c.prog >= LAPS * N) c.done = st.time || 1; }
      if (st.phase === 'race' || st.phase === 'count' || !order.length) rank(); if (me.done && !over) { rank(); st.phase = 'done'; over = { place: st.place, time: me.done, stake: st.stake }; G.raceOver(over); }
      if (me.brake) { const b = inp.brake || inp.gas < 0; me.brake.color.setRGB(b ? 11 : 4, b ? 0.3 : 0.1, b ? 0.2 : 0.07); }
    },
    update() {}, dispose() { useMirror(null); dispose(root); }, names
  };
}
