// Building blocks: panelled metal, window facades, curved buildings, screens, gates, particles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, rand, pick, clamp, lerp, tex, Q } from './engine.js';

/* ---------- seeded numbers and noise: a world looks the same on every visit ---------- */
export function seeded(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
export function fbm(x, z, o = 5) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, z); x = x * 2.03 + 17; z = z * 2.03 + 9; a *= 0.5; } return s; }

/* ---------- canvas textures ---------- */
function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function ct(c, srgb, rep) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.repeat.set(rep, rep); return t; }
function toNormal(c, k = 2) { // height picture -> normal map
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, o = document.createElement('canvas'); o.width = w; o.height = h; const g = o.getContext('2d'), im = g.createImageData(w, h);
  const H = (x, y) => s[((y + h) % h * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; im.data[i] = (dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return o;
}
let hullTex = null;
function hullMaps() { // panel seams, vents and bolts; one tile covers 8 m
  if (hullTex) return hullTex;
  const R = seeded(7), S = 1024, rects = [];
  (function cut(x, y, w, h, d) { if (d > 5 || (w < 130 && h < 130) || (d > 2 && R() < 0.18)) { rects.push([x, y, w, h, R()]); return; } const k = 0.3 + R() * 0.4; if (w > h) { cut(x, y, w * k, h, d + 1); cut(x + w * k, y, w * (1 - k), h, d + 1); } else { cut(x, y, w, h * k, d + 1); cut(x, y + h * k, w, h * (1 - k), d + 1); } })(0, 0, S, S, 0);
  const height = cv(S, S, g => {
    g.fillStyle = '#777'; g.fillRect(0, 0, S, S);
    for (const [x, y, w, h, r] of rects) { const l = 120 + r * 70 | 0; g.fillStyle = `rgb(${l},${l},${l})`; g.fillRect(x + 2, y + 2, w - 4, h - 4); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(x, y, w, h);
      if (r > 0.72 && w > 60 && h > 60) for (let i = 0; i < 6; i++) { g.fillStyle = '#222'; g.fillRect(x + w * 0.2, y + h * (0.25 + i * 0.09), w * 0.6, h * 0.04); }
      else if (r < 0.4) for (const [a, b] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { g.fillStyle = '#ddd'; g.beginPath(); g.arc(x + a, y + b, 3, 0, TAU); g.fill(); } }
  });
  const colour = cv(S, S, g => { for (const [x, y, w, h, r] of rects) { const l = 178 + (r * 7919 % 1) * 62 | 0; g.fillStyle = `rgb(${l},${l + 2},${l + 6})`; g.fillRect(x, y, w, h); } g.strokeStyle = 'rgba(20,24,32,.8)'; g.lineWidth = 3; for (const [x, y, w, h] of rects) g.strokeRect(x, y, w, h);
    for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, l = 30 + R() * 160, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(30,34,44,.16)'); q.addColorStop(1, 'rgba(30,34,44,0)'); g.fillStyle = q; g.fillRect(x, y, 2 + R() * 7, l); } });
  const rough = cv(S, S, g => { for (const [x, y, w, h, r] of rects) { const l = 80 + (r * 6151 % 1) * 90 | 0; g.fillStyle = `rgb(0,${l},0)`; g.fillRect(x, y, w, h); } });
  return hullTex = { map: ct(colour, true), normalMap: ct(toNormal(height, 2.2)), roughnessMap: ct(rough) };
}
export function hull(color = 0x8a93a6, o = {}) { return new THREE.MeshStandardMaterial({ ...hullMaps(), color, metalness: 0.82, roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9), ...o }); }
export function glow(color, power = 3) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }); return m; }

// a wall of windows. One tile is 32 x 32 m: 8 floors of 4 m
const kept = new Map(), once = (k, f) => kept.get(k) || kept.set(k, f()).get(k);
export const facade = (o = {}) => once('f' + JSON.stringify(o), () => makeFacade(o));
function makeFacade({ seed = 1, lit = 0.45, warm = 0.6, cols = 10, base = '#1a1f2b', tint = 0x9aa6bd, power = 1.7, strips = true } = {}) {
  const S = 1024, R = seeded(seed), F = 8, fh = S / F, cw = S / cols, cells = [];
  for (let f = 0; f < F; f++) { const run = R(); for (let c = 0; c < cols; c++) cells.push([c * cw, f * fh, R() < lit * (run < 0.25 ? 1.7 : run > 0.8 ? 0.3 : 1), R(), R()]); }
  const col = cv(S, S, g => { g.fillStyle = base; g.fillRect(0, 0, S, S); for (const [x, y, , r] of cells) { g.fillStyle = `rgb(${30 + r * 22 | 0},${40 + r * 26 | 0},${58 + r * 34 | 0})`; g.fillRect(x + 5, y + fh * 0.2, cw - 10, fh * 0.66); } g.fillStyle = 'rgba(255,255,255,.12)'; for (let f = 0; f < F; f++) g.fillRect(0, f * fh, S, 9); });
  const em = cv(S, S, g => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    for (const [x, y, on, r, q] of cells) { if (!on) continue; const W = r < warm, l = 0.35 + q * 0.65, gr = g.createLinearGradient(0, y + fh * 0.2, 0, y + fh * 0.86); const a = W ? [255, 190 + q * 30, 120 + q * 40] : [150 + q * 50, 200, 255]; gr.addColorStop(0, `rgba(${a.map(v => v | 0)},${l})`); gr.addColorStop(1, `rgba(${a.map(v => v * 0.55 | 0)},${l * 0.6})`); g.fillStyle = gr; g.fillRect(x + 6, y + fh * 0.21, cw - 12, fh * 0.64);
      g.fillStyle = 'rgba(0,0,0,.45)'; const n = 1 + (q * 4 | 0); for (let i = 0; i < n; i++) g.fillRect(x + 8 + (cw - 24) * ((q * 97 + i * 0.37) % 1), y + fh * (0.55 + 0.1 * i % 0.2), 6 + 14 * r, fh * 0.32); }
    if (strips) for (let f = 0; f < F; f += 4) { g.fillStyle = 'rgba(120,190,255,.95)'; g.fillRect(0, f * fh + 2, S, 5); } });
  const rg = cv(S, S, g => { g.fillStyle = 'rgb(0,120,190)'; g.fillRect(0, 0, S, S); for (const [x, y] of cells) { g.fillStyle = 'rgb(0,18,150)'; g.fillRect(x + 5, y + fh * 0.2, cw - 10, fh * 0.66); } });
  const rt = ct(rg); return new THREE.MeshStandardMaterial({ map: ct(col, true), emissiveMap: ct(em, true), emissive: 0xffffff, emissiveIntensity: power, roughnessMap: rt, metalnessMap: rt, metalness: 1, roughness: 1, color: tint });
}
// lit shop fronts seen through glass. One tile is 16 m wide, 5 m high
export const shopfront = (seed, hue = 210) => once('s' + seed + hue, () => makeShop(seed, hue));
function makeShop(seed, hue) {
  const R = seeded(seed), W = 1024, H = 320;
  const em = cv(W, H, g => {
    g.fillStyle = '#04060b'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) {
      const x = i * 256 + 8, warm = R() < 0.6, gr = g.createLinearGradient(0, 20, 0, H - 20); gr.addColorStop(0, warm ? '#ffe2b4' : `hsl(${hue},85%,80%)`); gr.addColorStop(0.35, warm ? '#c98d52' : `hsl(${hue},55%,46%)`); gr.addColorStop(1, warm ? '#4a2f1b' : `hsl(${hue},45%,16%)`); g.fillStyle = gr; g.fillRect(x, 26, 240, H - 40);
      for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(255,255,255,${0.5 + R() * 0.5})`; g.beginPath(); g.arc(x + 20 + k * 33, 40, 4, 0, TAU); g.fill(); }
      for (let s = 0; s < 3; s++) { const y = 110 + s * 58; g.fillStyle = 'rgba(20,14,10,.7)'; g.fillRect(x + 14, y, 212, 6); for (let k = 0; k < 11; k++) { const h = 14 + R() * 26; g.fillStyle = `hsla(${R() < 0.75 ? 18 + R() * 35 : hue},${8 + R() * 26}%,${22 + R() * 50}%,.9)`; g.fillRect(x + 18 + k * 19, y - h, 9 + R() * 8, h); } }
      for (let k = 0; k < 2; k++) { const px = x + 40 + R() * 160; g.fillStyle = 'rgba(8,8,14,.92)'; g.beginPath(); g.ellipse(px, 178, 9, 11, 0, 0, TAU); g.fill(); g.fillRect(px - 15, 188, 30, 62); g.fillRect(px - 12, 246, 10, 62); g.fillRect(px + 2, 246, 10, 62); }
    }
    g.fillStyle = '#04060b'; for (let i = 0; i <= 8; i++) g.fillRect(i * 128 - 3, 0, 6, H);
  });
  const t = ct(em, true); return new THREE.MeshStandardMaterial({ color: 0x0a0d14, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.5, roughness: 0.08, metalness: 0.6 });
}

/* ---------- your emblem, as a shape ---------- */
export function emblem(g, cx, cy, s, fill = '#fff') { // two mountain wings, an upper diamond and a lower blade
  const P = [[[-.06, -.72], [-1, .62], [-.62, .4], [-.3, -.06], [.02, .3], [.18, .1], [-.06, -.2]], [[.06, -.4], [1, .62], [.62, .4], [.3, -.06], [-.02, .5], [-.18, .3], [.06, 0]], [[0, -1], [.17, -.74], [.05, -.52], [-.12, -.76]], [[0, 1.12], [.2, .62], [.02, .44], [-.2, .66]]];
  g.fillStyle = fill; for (const p of P) { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + x * s, cy + y * s)); g.closePath(); g.fill(); }
}

/* ---------- geometry in metres: texture scale follows real size ---------- */
const uvBox = (geo, w, h, d, k) => { const u = geo.attributes.uv, n = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const [a, b] = n[i >> 2]; u.setXY(i, u.getX(i) * a / k, u.getY(i) * b / k); } return geo; };
export function boxG(w, h, d, k = 8) { return uvBox(new THREE.BoxGeometry(w, h, d), w, h, d, k); }
export function taper(w0, d0, w1, d1, h, k = 8, lean = 0) { // box that narrows toward the top; stands on y = 0
  const g = boxG(1, 1, 1, 1), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const t = p.getY(i) > 0; p.setXYZ(i, p.getX(i) * (t ? w1 : w0), t ? h : 0, p.getZ(i) * (t ? d1 : d0) + (t ? lean : 0)); const side = i >> 2; const a = side < 2 ? d0 : w0; u.setXY(i, u.getX(i) * a / k, u.getY(i) * (side === 2 || side === 3 ? d0 : h) / k); } g.computeVertexNormals(); return g;
}
// curved wall/slab: a ring segment between two radii and two heights; angle 0 = +z, turning toward +x
export function arcG(r0, r1, a0, a1, y0, y1, k = 8, r1top = r1) {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * Math.max(r1 / 2.5, 12))), P = [], U = [], I = [];
  const strip = (f, ul, vl, flip) => { const b = P.length / 3; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), s = Math.sin(a), c = Math.cos(a); f.forEach(([r, y], j) => { P.push(s * r, y, c * r); U.push((flip ? 1 - i / n : i / n) * ul / k, (flip ? 1 - j : j) * vl / k); }); } for (let i = 0; i < n; i++) { const q = b + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } };
  const L1 = Math.abs(a1 - a0) * r1, L0 = Math.abs(a1 - a0) * r0, H = y1 - y0, W = r1 - r0;
  strip([[r1, y0], [r1top, y1]], L1, H); strip([[r0, y1], [r0, y0]], L0, H, true); strip([[r1top, y1], [r0, y1]], L1, W); strip([[r0, y0], [r1, y0]], L1, W);
  const cap = (a, f) => { const b = P.length / 3, s = Math.sin(a), c = Math.cos(a); [[r0, y0], [r1, y0], [r0, y1], [r1top, y1]].forEach(([r, y]) => { P.push(s * r, y, c * r); U.push((r - r0) / k, (y - y0) / k); }); I.push(...(f ? [b, b + 1, b + 2, b + 2, b + 1, b + 3] : [b, b + 2, b + 1, b + 1, b + 2, b + 3])); }; cap(a0, true); cap(a1, false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function sweep(curve, n, prof, k = 8, closed = false) { // carry a cross-section [[across, up], ...] along a curve, kept level
  const P = [], U = [], I = [], len = curve.getLength(), m = prof.length, t = new THREE.Vector3(), p = new THREE.Vector3(); let per = [0]; for (let j = 1; j < m; j++) per.push(per[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
  for (let i = 0; i <= n; i++) { const u = i / n; curve.getPointAt(closed ? u % 1 : u, p); curve.getTangentAt(closed ? u % 1 : u, t); const l = Math.hypot(t.x, t.z) || 1, sx = t.z / l, sz = -t.x / l; prof.forEach(([a, b], j) => { P.push(p.x + sx * a, p.y + b, p.z + sz * a); U.push(u * len / k, per[j] / k); }); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const M = new THREE.Matrix4(), E = new THREE.Euler(), QN = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), PV = new THREE.Vector3();
export class Batch { // collects still geometry and draws each material in one call
  constructor() { this.m = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { M.compose(PV.set(x, y, z), QN.setFromEuler(E.set(rx, ry, rz, 'YXZ')), ONE); geo.applyMatrix4(M); (this.m.get(mat) || this.m.set(mat, []).get(mat)).push(geo.index ? geo : geo); return this; }
  build(parent, { shadow = true, mirror = true } = {}) { for (const [mat, gs] of this.m) { const list = gs.map(g => { const o = g.index ? g.toNonIndexed() : g; for (const k in o.attributes) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; }); const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = shadow && !mat.isMeshBasicMaterial; mesh.receiveShadow = !mat.isMeshBasicMaterial; if (!mirror) mesh.layers.set(1); parent.add(mesh); } this.m.clear(); }
}

/* ---------- scanned models, many copies ---------- */
export function scatter(parent, gltf, places, o = {}) { // split into 64 m squares, so only what is in view gets drawn
  if (!o.whole && places.length > 6) { const cells = new Map(); for (const p of places) { const k = Math.floor(p.x / 64) + ',' + Math.floor(p.z / 64); (cells.get(k) || cells.set(k, []).get(k)).push(p); } return [...cells.values()].flatMap(c => copies(parent, gltf, c, o)); }
  return copies(parent, gltf, places, o);
}
function copies(parent, gltf, places, { shadow = true, mirror = true, tint = null, wind = null, env = 1 } = {}) {
  const out = []; if (!places.length) return out; const P = new THREE.Matrix4(), R = new THREE.Matrix4(), s = new THREE.Vector3();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return; let mat = o.material;
    if (mat.transparent || mat.alphaTest || tint || wind) { mat = mat.clone(); if (o.material.transparent || o.material.alphaTest) { mat.transparent = false; mat.alphaTest = 0.4; mat.depthWrite = true; mat.side = THREE.DoubleSide; mat.alphaToCoverage = Q.msaa > 0; } if (tint) mat.color.multiply(new THREE.Color(tint)); if (wind) sway(mat, wind); }
    mat.envMapIntensity = env;
    const im = new THREE.InstancedMesh(o.geometry, mat, places.length); im.userData.keep = true;
    places.forEach((p, i) => { P.compose(PV.set(p.x, p.y || 0, p.z), QN.setFromEuler(E.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ')), s.setScalar(p.s || 1)); im.setMatrixAt(i, R.multiplyMatrices(P, o.matrixWorld)); });
    im.castShadow = shadow; im.receiveShadow = true; if (!mirror) im.layers.set(1); im.computeBoundingSphere(); parent.add(im); out.push(im);
  });
  return out;
}
export const windTime = { value: 0 };
function sway(mat, k) { mat.onBeforeCompile = s => { s.uniforms.uT = windTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <project_vertex>', `
  #ifdef USE_INSTANCING
    vec3 ip = instanceMatrix[3].xyz; float bend = max(transformed.y, 0.0) * ${k.toFixed(3)};
    transformed.x += sin(uT * 1.7 + ip.x * 0.35 + ip.z * 0.2 + transformed.y) * bend; transformed.z += cos(uT * 1.3 + ip.z * 0.4) * bend * 0.6;
  #endif
  #include <project_vertex>`); }; }

/* ---------- grass: tufts of curved blades that follow the player ---------- */
export function meadow(parent, { count, span = 60, height, density, tint = 0x70863f }) {
  const R = seeded(31), P = [], C = [], I = []; for (let b = 0; b < 16; b++) { // sixteen blades in a tuft, each bending outward
    const a = R() * TAU, r = Math.sqrt(R()) * 0.3, x = Math.cos(a) * r, z = Math.sin(a) * r, f = R() * TAU, h = 0.16 + R() * 0.3, w = 0.006 + R() * 0.006, lean = 0.05 + R() * 0.2, l = 0.75 + R() * 0.45, dry = R() < 0.2, o = P.length / 3;
    for (let i = 0; i < 4; i++) { const u = i / 3, off = lean * u * u, W = w * (1 - u * u) + 0.0008; for (const s of [-1, 1]) { P.push(x + Math.cos(f) * off - Math.sin(f) * W * s, h * u * (1 - lean * u * 0.6), z + Math.sin(f) * off + Math.cos(f) * W * s); const k = (0.3 + 0.85 * u) * l; C.push(k * (dry ? 1.5 : 1), k * (dry ? 1.15 : 1), k * (dry ? 1.1 : 1)); } if (i) { const q = o + i * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ color: tint, vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.8 }); sway(mat, 0.2); const wind = mat.onBeforeCompile; mat.onBeforeCompile = s => { wind(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }; // light the blades like the ground they stand on
  const m = new THREE.InstancedMesh(g, mat, count), G = Array.from({ length: count }, () => [R() * span, R() * span, 0.7 + R() * 0.9, R() * TAU]), col = new THREE.Color(), O = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0); let last = null;
  G.forEach((_, i) => m.setColorAt(i, col.setHSL(0.2 + R() * 0.06, 0.2 + R() * 0.16, 0.5 + R() * 0.2).multiplyScalar(1.3))); m.frustumCulled = false; m.receiveShadow = true; parent.add(m);
  return (px, pz) => { if (last && Math.hypot(px - last[0], pz - last[1]) < 3) return; last = [px, pz]; let n = 0;
    for (const g of G) { const x = px - span / 2 + (((g[0] - px + span / 2) % span) + span) % span, z = pz - span / 2 + (((g[1] - pz + span / 2) % span) + span) % span, d = Math.hypot(x - px, z - pz), k = density(x, z); if (d > span / 2 || k < 0.05) continue; const e = g[2] * k * clamp((span / 2 - d) / 10, 0, 1); if (e < 0.08) continue; m.setMatrixAt(n++, O.compose(v.set(x, height(x, z) - 0.02, z), q.setFromAxisAngle(Y, g[3]), s.set(0.8 + e * 0.4, e, 0.8 + e * 0.4))); }
    m.count = n; m.instanceMatrix.needsUpdate = true; };
}

/* ---------- ground from a height function ---------- */
export function terrain(h, size, seg, mat, uv = 3) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2), p = g.attributes.position, u = g.attributes.uv, H = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { H[i] = h(p.getX(i), p.getZ(i)); p.setY(i, H[i]); u.setXY(i, p.getX(i) / uv, -p.getZ(i) / uv); } g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true;
  const n = seg + 1, c = size / seg, half = size / 2; // height of the drawn triangles, so feet meet what you see
  const at = (x, z) => { const a = clamp((x + half) / c, 0, seg - 1e-4), b = clamp((z + half) / c, 0, seg - 1e-4), i = Math.floor(a), j = Math.floor(b), f = a - i, e = b - j, p0 = H[j * n + i], p1 = H[j * n + i + 1], p2 = H[(j + 1) * n + i], p3 = H[(j + 1) * n + i + 1]; return f + e <= 1 ? p0 + (p1 - p0) * f + (p2 - p0) * e : p3 + (p2 - p3) * (1 - f) + (p1 - p3) * (1 - e); };
  return { mesh, at };
}

/* ---------- a World Gate: metal ring, swirling light, a view of the world behind ---------- */
const gateMat = (color, view) => new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { t: windTime, c: { value: new THREE.Color(color) }, view: { value: view }, has: { value: view ? 1 : 0 } },
  vertexShader: 'varying vec2 vU; varying vec3 vE; void main(){ vU = uv; vec4 w = modelViewMatrix * vec4(position, 1.0); vE = normalize(normalMatrix * vec3(0,0,1)) ; vE.xy = w.xy / max(1.0, -w.z); gl_Position = projectionMatrix * w; }',
  fragmentShader: `uniform float t, has; uniform vec3 c; uniform sampler2D view; varying vec2 vU; varying vec3 vE;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
    void main(){ vec2 p = vU * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x);
      float w = n(vec2(a * 1.5 + r * 5.0 - t * 0.7, r * 4.0 - t)) * 0.6 + n(vec2(a * 3.0 - r * 9.0, r * 9.0 + t * 1.4)) * 0.4;
      vec2 q = vU + p * (w - 0.5) * 0.05 * smoothstep(0.3, 1.0, r) - vE.xy * 0.08; vec3 v = texture2D(view, clamp(q * 0.84 + 0.08, 0.0, 1.0)).rgb * 1.25;
      vec3 e = c * (0.25 + w * 0.6) * (1.0 - has) + v * has; float rim = smoothstep(0.62, 1.0, r); e += c * (pow(rim, 2.0) * 3.2 + w * rim * 1.5);
      gl_FragColor = vec4(e, 1.0); }` });
export async function gate({ color, image, r = 4.2 }) {
  const g = new THREE.Group(); let view = null; if (image) view = await tex(image, { srgb: true }).catch(() => null);
  const frame = hull(0x7f8798), dark = hull(0x2b303c), lit = glow(color, 3.4), b = new Batch();
  const ring = (r0, r1, d, mat, z = 0) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, 0, TAU); const o = new THREE.Path(); o.absarc(0, 0, r0, 0, TAU, true); s.holes.push(o); const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 72 }); const u = e.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 6, u.getY(i) / 6); b.add(mat, e, 0, r + 0.25, z - d / 2); };
  ring(r, r + 0.35, 1.5, dark); ring(r + 0.35, r + 1.25, 1.1, frame); ring(r + 1.25, r + 1.4, 1.4, dark); ring(r + 0.02, r + 0.1, 1.72, lit); ring(r + 1.02, r + 1.1, 1.34, lit);
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + TAU / 32; if (Math.sin(a) < -0.75) continue; b.add(dark, boxG(1.1, 0.9, 1.7), Math.cos(a) * (r + 0.95), r + 0.25 + Math.sin(a) * (r + 0.95), 0, 0, 0, a); }
  b.add(dark, taper(4.2, 3.4, 2.4, 2, 1.5), -(r + 0.6), 0, 0); b.add(dark, taper(4.2, 3.4, 2.4, 2, 1.5), r + 0.6, 0, 0); b.add(frame, boxG(r * 2 + 2, 0.24, 5), 0, 0.12, 0);
  b.add(lit, boxG(r * 2, 0.05, 0.1), 0, 0.26, 2.3); b.add(lit, boxG(r * 2, 0.05, 0.1), 0, 0.26, -2.3);
  b.build(g); const face = new THREE.Mesh(new THREE.CircleGeometry(r + 0.02, 64), gateMat(color, view)); face.position.y = r + 0.25; g.add(face); return g;
}
export function sign(lines, { w = 6, h = 1.8, color = '#8fd0ff', bg = 'rgba(8,14,30,.94)', logo = false, power = 1.6, img = null, crop = null, px = 128 } = {}) {
  const W = Math.min(2048, w * px | 0), H = W * h / w | 0;
  const c = cv(W, H, g => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (img) { const [x, y, cw, ch] = crop || [0, 0, 1, 1]; g.drawImage(img, x * img.width, y * img.height, cw * img.width, ch * img.height, 0, 0, W, H); const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, 'rgba(4,8,22,.86)'); q.addColorStop(0.55, 'rgba(4,8,22,.25)'); q.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
    g.strokeStyle = color; g.lineWidth = H * 0.018; g.strokeRect(H * 0.03, H * 0.03, W - H * 0.06, H * 0.94);
    if (logo) emblem(g, img ? H * 0.42 : W / 2, H * (img ? 0.5 : 0.36), H * 0.24);
    g.textBaseline = 'middle'; g.textAlign = img ? 'left' : 'center'; const n = lines.length, x = img ? H * (logo ? 0.85 : 0.16) : W / 2;
    lines.forEach((l, i) => { const [t, k] = Array.isArray(l) ? l : [l, 1], size = H * (logo && !img ? 0.17 : 0.62 / Math.max(n, 1.35)) * k; g.font = `600 ${size}px "Exo 2", "Segoe UI", sans-serif`; g.fillStyle = i ? color : '#fff'; g.fillText(t, x, H * (logo && !img ? 0.78 + i * 0.12 : (i + 0.5) / n * 0.8 + 0.1), W * 0.92); });
  });
  const t = ct(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(power, power, power) }); m.userData.own = true; return m;
}

/* ---------- soft particles ---------- */
const dot = (() => { let t; return () => t ||= new THREE.CanvasTexture(cv(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); })); })();
export { dot };
export class Sparks { // one pool of short-lived glowing points for every effect in a world
  constructor(parent, n = 900) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-999); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.s = new Float32Array(n); this.a = new Float32Array(n); this.l = new Float32Array(n); this.m = new Float32Array(n).fill(1); this.g = new Float32Array(n); this.z = new Float32Array(n);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(this.a, 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: dot() }, k: { value: 600 } },
      vertexShader: 'attribute float size, alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float k; void main(){ vC = color; vA = alpha; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * k / max(0.3, -p.z); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC, vA * texture2D(map, gl_PointCoord).a); }' }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(1); parent.add(this.mesh); this.col = new THREE.Color();
  }
  emit(x, y, z, vx, vy, vz, { color = 0xffaa55, power = 2, size = 0.25, life = 0.7, grav = 0, grow = 0 } = {}) { const i = this.i = (this.i + 1) % this.n, j = i * 3; this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz; this.col.set(color); this.c[j] = this.col.r * power; this.c[j + 1] = this.col.g * power; this.c[j + 2] = this.col.b * power; this.z[i] = this.s[i] = size; this.m[i] = this.l[i] = life; this.g[i] = grav; this.s[i] = size; this.v[j] = vx; this.a[i] = 1; this.gr = grow; }
  burst(p, n, speed, o = {}) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), b = Math.acos(rand(-1, 1)), s = speed * rand(0.3, 1); this.emit(p.x, p.y, p.z, Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s, { ...o, size: (o.size || 0.25) * rand(0.5, 1.3), life: (o.life || 0.7) * rand(0.5, 1.2) }); } }
  update(dt, viewH, fov) { this.mesh.material.uniforms.k.value = viewH / (2 * Math.tan(fov * Math.PI / 360)); for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) continue; const j = i * 3; this.l[i] -= dt; if (this.l[i] <= 0) { this.a[i] = 0; this.p[j + 1] = -999; continue; } this.v[j + 1] -= this.g[i] * dt; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt; const u = this.l[i] / this.m[i]; this.a[i] = Math.min(1, u * 1.6); this.s[i] = this.z[i] * (0.4 + 0.6 * u); } for (const k of ['position', 'color', 'size', 'alpha']) this.geo.attributes[k].needsUpdate = true; }
}
export function dispose(root) { root.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material?.userData?.own) { o.material.map.dispose(); o.material.dispose(); } }); root.removeFromParent(); }
export { pick };
