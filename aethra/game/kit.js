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
function makeFacade({ seed = 1, lit = 0.45, warm = 0.6, cols = 10, wall = '#6d675f', tint = 0xffffff, power = 1.5, shop = false, skin = null, lo: wLo, hi: wHi, metal = 0, key = '' } = {}) { // skin: colour, bumps and roughness photographed from a wall modelled in Blender (16 x 16 m, 4 floors)
  const v2 = a => `vec2(${a[0].toFixed(3)}, ${a[1].toFixed(3)})`, S = 1024, R = seeded(seed), F = shop ? 1 : skin ? 4 : 8, TW = shop || skin ? 16 : 32, FH = shop ? 5 : 4, lo = skin ? v2(wLo) : shop ? 'vec2(0.02, 0.05)' : 'vec2(0.1, 0.18)', hi = skin ? v2(wHi) : shop ? 'vec2(0.98, 0.93)' : 'vec2(0.9, 0.8)', fh = S / F, cw = S / cols, a = cw * 0.1;
  const col = skin ? null : cv(S, S, g => { g.fillStyle = wall; g.fillRect(0, 0, S, S); for (let i = 0; i < 2600; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; const s = 4 + R() * 50; g.fillRect(R() * S, R() * S, s, s * (0.2 + R())); }
    for (let f = 0; f < F; f++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, f * fh, S, 3); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(0, f * fh + 3, S, 2); } for (let c = 0; c < cols; c += 2) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(c * cw - 1, 0, 3, S); }
    for (let f = 0; f < F; f++) for (let c = 0; c < cols; c++) { if (shop) continue; const x = c * cw + a, y = f * fh + fh * 0.2, w = cw - a * 2, h = fh * 0.62; for (let i = 0; i < 4; i++) { const q = g.createLinearGradient(0, y + h, 0, y + h + 34); q.addColorStop(0, 'rgba(20,16,12,.22)'); q.addColorStop(1, 'rgba(20,16,12,0)'); g.fillStyle = q; g.fillRect(x + R() * w, y + h, 3 + R() * 9, 34); } g.fillStyle = '#d5d2cc'; g.fillRect(x - 5, y + h, w + 10, 5); g.fillStyle = '#10141b'; g.fillRect(x, y, w, h); } });
  const m = new THREE.MeshStandardMaterial({ ...(skin ? { map: skin[0], normalMap: skin[1], roughnessMap: skin[2], aoMap: skin[2] } : { map: ct(col, true) }), color: tint, roughness: skin ? 1 : 0.9, metalness: 0, emissive: 0xffffff, emissiveIntensity: power });
  // rooms: the view ray carries on through the glass into a box behind each window, so rooms shift as you move past
  m.userData.lights = !!skin; m.onBeforeCompile = s => { if (skin) s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_INSTANCING\n vMapUv += floor(fract(instanceMatrix[3].xz * vec2(0.137, 0.219)) * 40.0);\n#endif'); // every copy of a tower has its own lights on
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      vec3 roomE = vec3(0.0); float glassK = 0.0; float hr(vec3 p){ p = fract(p * vec3(0.1031, 0.1130, 0.1373)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 g = vMapUv * vec2(${cols.toFixed(1)}, ${F.toFixed(1)}), id = floor(g), f = g - id; vec2 cell = vec2(${(TW / cols).toFixed(3)}, ${FH.toFixed(1)}), lo = ${lo}, hi = ${hi};
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vMapUv) * vec2(${TW.toFixed(1)}, ${(F * FH).toFixed(1)}), uy = dFdy(vMapUv) * vec2(${TW.toFixed(1)}, ${(F * FH).toFixed(1)}); float det = ux.x * uy.y - uy.x * ux.y;
        vec3 T = (px * uy.y - py * ux.y) / det, Bt = (py * ux.x - px * uy.x) / det, r = normalize(-vViewPosition), n = normalize(cross(px, py)); float dn = abs(dot(r, n)); vec3 rd = vec3(dot(r, T) / dot(T, T), dot(r, Bt) / dot(Bt, Bt), max(dn, 0.03));
        float px1 = max(fwidth(g.x), fwidth(g.y)), farK = smoothstep(0.12, 0.5, px1); vec2 aa = vec2(px1) + 0.002; vec2 in0 = smoothstep(lo - aa, lo + aa, f) * smoothstep(hi + aa, hi - aa, f); float win = in0.x * in0.y;
        vec2 q = f + rd.xy / rd.z * 0.28 / cell; vec2 in1 = step(lo, q) * step(q, hi); float gl = in1.x * in1.y; // the glass sits 28 cm behind the wall face
        float s1 = hr(vec3(id, ${seed.toFixed(1)})), s2 = hr(vec3(id.yx, ${(seed + 7).toFixed(1)})), s3 = hr(vec3(id + 5.0, ${(seed + 13).toFixed(1)})), row = hr(vec3(id.y, floor(id.x / ${cols.toFixed(1)}), ${(seed + 3).toFixed(1)}));
        float on = step(s1, ${lit.toFixed(2)} * (row < 0.25 ? 1.6 : row > 0.8 ? 0.35 : 1.0)); vec3 lamp = s2 < ${warm.toFixed(2)} ? vec3(1.0, 0.70, 0.40) : vec3(0.80, 0.92, 1.0); lamp *= 0.35 + 0.65 * s3;
        vec3 sz = vec3(cell, ${shop ? '6.5' : '4.0 + 3.0 * s3'}), o = vec3(q * cell, 0.0), t3 = vec3((rd.x > 0.0 ? sz.x - o.x : o.x) / max(abs(rd.x), 1e-4), (rd.y > 0.0 ? sz.y - o.y : o.y) / max(abs(rd.y), 1e-4), sz.z / rd.z); float th = min(t3.x, min(t3.y, t3.z)); vec3 h = o + rd * th;
        vec3 wallC = mix(vec3(0.62, 0.56, 0.48), vec3(0.45, 0.50, 0.55), step(0.5, s2)) * (0.6 + 0.5 * s1 / 0.6), c;
        float down = 0.30 + 0.70 * smoothstep(0.0, sz.y, h.y), deep = 1.0 - 0.45 * h.z / sz.z;
        if (th == t3.y) c = rd.y > 0.0 ? mix(vec3(0.7), vec3(4.5), step(abs(fract(h.x / sz.x * 2.0) - 0.5), 0.16) * step(abs(fract(h.z / 2.0) - 0.5), 0.3)) : vec3(0.20, 0.15, 0.11);
        else if (th == t3.z) { vec2 w = h.xy / sz.xy; float pic = step(abs(w.x - 0.3 - 0.4 * s3), 0.13) * step(abs(w.y - 0.55), 0.12), shelf = step(s1, 0.25) * step(w.y, 0.7) * step(0.25, fract(w.y * 6.0)); c = wallC * down; c = mix(c, vec3(0.16, 0.20, 0.26) * (0.5 + s3), pic); c *= 1.0 - 0.6 * shelf * step(0.4, fract(w.x * 9.0 + s2)); }
        else c = wallC * 0.82 * down;
        ${shop ? `if (th == t3.y && rd.y < 0.0) c = vec3(0.34, 0.24, 0.16) * (0.75 + 0.25 * hr(vec3(floor(h.x * 5.0), floor(h.z * 0.8 + hr(vec3(floor(h.x * 5.0))) * 3.0), 2.0)));
        if (th == t3.y && rd.y > 0.0) c = vec3(0.35) + 5.0 * step(length(fract(h.xz * 0.9) - 0.5), 0.13);
        if (th != t3.y) { float along = th == t3.z ? h.x : h.z + 40.0, lev = h.y / 0.52, lf = fract(lev); vec2 it = vec2(floor(along * 5.5), floor(lev)); float r1 = hr(vec3(it, s1 * 90.0)), r2 = hr(vec3(it.yx, s2 * 70.0)); float up = step(0.4, h.y) * step(h.y, 3.1);
          vec3 goods = mix(mix(vec3(0.75, 0.70, 0.62), vec3(0.30, 0.20, 0.14), r1), mix(vec3(0.16, 0.24, 0.34), vec3(0.62, 0.22, 0.14), step(0.5, r1)), step(0.62, r2)) * (0.55 + 0.6 * r2); float has = step(lf, 0.30 + 0.45 * r2) * step(0.1, fract(along * 5.5)) * step(0.14, r1);
          vec3 sh = mix(vec3(0.10, 0.08, 0.065) * (0.6 + lf), goods * (0.7 + 0.5 * lf), has); sh = mix(sh, vec3(0.9, 0.78, 0.6), step(0.93, lf)); c = mix(vec3(0.42, 0.38, 0.33) * down, sh, up); if (h.y > 3.1) c *= 1.25; }` : ''}
        c *= deep; float tf = (1.2 + s2) / rd.z; vec3 k = o + rd * tf; ${shop ? `tf = 2.2 / rd.z; k = o + rd * tf; if (tf < th) { float tb = step(abs(k.x - sz.x * 0.5), 1.1), top = step(abs(k.y - 0.82), 0.05) * tb, leg = step(abs(abs(k.x - sz.x * 0.5) - 1.0), 0.04) * step(k.y, 0.82), bx = floor((k.x - sz.x * 0.5) * 3.2), bh = 0.16 + 0.34 * hr(vec3(bx, s1, 4.0)); float good = tb * step(0.87, k.y) * step(k.y, 0.87 + bh) * step(0.16, fract((k.x - sz.x * 0.5) * 3.2)); c = mix(c, vec3(0.16, 0.10, 0.06), max(top, leg)); c = mix(c, mix(vec3(0.7, 0.66, 0.6), vec3(0.24, 0.32, 0.36), hr(vec3(bx, s2, 9.0))) * 0.8, good); } if (false) {` : 'if (tf < th) {'} vec2 w = k.xy / sz.xy; float desk = step(w.y, 0.20 + 0.06 * s3) * step(0.12, w.x) * step(w.x, 0.85), scr = step(abs(w.x - 0.35 - 0.3 * s1), 0.09) * step(abs(w.y - 0.31), 0.07), pl = step(length((w - vec2(0.8, 0.30)) * vec2(1.0, 0.7)), 0.09) * step(0.5, s3), who = step(0.75, s2) * max(step(length((w - vec2(0.55, 0.42)) * sz.xy), 0.13), step(abs(w.x - 0.55) * sz.x, 0.24) * step(w.y, 0.375)); c = mix(c, vec3(0.05, 0.045, 0.04), max(desk, max(who, pl))); c = mix(c, vec3(0.5, 0.8, 1.2), scr * step(0.6, s1 * 2.0) * 0.7); }
        float bl = ${shop ? '0.0' : '1.0'} * step(1.0 - 0.75 * s3 * step(0.45, s2), (q.y - lo.y) / (hi.y - lo.y)); c = mix(c, vec3(0.55, 0.52, 0.47) * (0.55 + 0.45 * step(0.3, fract(q.y * 34.0))), bl * 0.9);
        float mull = step(abs(q.x - 0.5) * cell.x, 0.035) + ${shop ? '0.0' : 'step(abs(q.y - 0.62) * cell.y, 0.03)'};
        vec3 room = c * lamp * mix(0.012, 1.0, on), avg = lamp * 0.42 * on; room = mix(room, avg, farK); gl = mix(gl, 1.0, farK); mull = min(mull, 1.0) * (1.0 - farK);
        ${skin ? `vec4 pane = textureGrad(map, mix((id + q) / vec2(${cols.toFixed(1)}, 4.0), vMapUv, farK), dFdx(vMapUv), dFdy(vMapUv)); vec3 jamb = textureGrad(map, vec2((id.x + 0.06) / ${cols.toFixed(1)}, vMapUv.y), dFdx(vMapUv), dFdy(vMapUv)).rgb * 0.5; glassK = win * gl * (1.0 - pane.a); roomE = room * glassK; diffuseColor.rgb = mix(diffuseColor.rgb, mix(jamb, pane.rgb, gl) * diffuse, win); }` : `glassK = win * gl * (1.0 - mull); roomE = room * glassK; vec3 side = diffuseColor.rgb; // reveal: the thickness of the wall round the glass
        vec3 wallTex = texture2D(map, vec2(floor(vMapUv.x * ${cols.toFixed(1)}) / ${cols.toFixed(1)} + 0.004, vMapUv.y)).rgb * diffuse; diffuseColor.rgb = mix(diffuseColor.rgb, mix(wallTex * 0.55, vec3(0.012, 0.016, 0.022), max(glassK, 0.0)), win); if (mull > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), win * gl * mull); }`}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.05, glassK);').replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = ${metal.toFixed(2)} * (1.0 - glassK);`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= roomE;'); };
  m.customProgramCacheKey = () => `f${seed},${cols},${lit},${warm},${shop},${key}`; return m;
}
const skinned = (name, skin, o) => once('k' + name + JSON.stringify(o), () => makeFacade({ ...o, skin, key: name }));
// Everything the Blender buildings are made of (blender/facades.py). Openings must match that file
export async function buildingSkins({ blue, warm, lit = 1, more = {} }) {
  const [stone, brick, curtain, fins, trim] = await Promise.all(['stone', 'brick', 'curtain', 'fins', 'trim'].map(n => Promise.all(['color', 'normal', 'orm'].map((k, i) => tex(`assets/core/${n}_${k}.webp`, { srgb: !i })))));
  return {
    stone: skinned('stone', stone, { seed: 1, cols: 4, lo: [0.22, 0.2], hi: [0.78, 0.8], lit: 0.4 * lit, warm: 0.7, power: 1.25, tint: 0xb3aa9f }), brick: skinned('brick', brick, { seed: 2, cols: 4, lo: [0.24, 0.22], hi: [0.76, 0.8], lit: 0.44 * lit, warm: 0.85, power: 1.25, tint: 0xc9bdb6 }),
    curtain: skinned('curtain', curtain, { seed: 3, cols: 8, lo: [0.04, 0.25], hi: [0.96, 0.97], lit: 0.36 * lit, warm: 0.4, power: 1.1, metal: 0.5 }), fins: skinned('fins', fins, { seed: 4, cols: 8, lo: [0.16, 0.12], hi: [0.84, 0.9], lit: 0.38 * lit, warm: 0.6, power: 1.2 }),
    trim: new THREE.MeshStandardMaterial({ map: trim[0], normalMap: trim[1], roughnessMap: trim[2] }), metal: new THREE.MeshStandardMaterial({ color: 0x9aa4b4, metalness: 0.85, roughness: 0.38 }), dark: new THREE.MeshStandardMaterial({ color: 0x232a36, metalness: 0.7, roughness: 0.45 }), blue, warm, ...more
  };
}
// one named piece of a Blender file, wearing the skins above; swap = { brick: 'stone' } changes one for another
export function partOf(gltf, skins) {
  if (!gltf.flipped) { gltf.flipped = true; gltf.scene.traverse(o => { if (!o.isMesh) return; o.kind = o.material.name; if (!skins[o.kind]) return; const u = o.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }); }
  return (n, swap = {}) => { const g = gltf.scene.getObjectByName(n), scene = new THREE.Group(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh) scene.add(new THREE.Mesh(o.geometry, skins[swap[o.kind] || o.kind])); }); scene.updateMatrixWorld(true); return { scene }; };
}
// light from the street below, fading as a wall rises
export function streetGlow(m, color, height = 10) {
  if (m.userData.street) return m; m.userData.street = true; const c = new THREE.Color(color), was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `{ float up = cameraPosition.y - (transpose(mat3(viewMatrix)) * vViewPosition).y; totalEmissiveRadiance += diffuseColor.rgb * vec3(${c.toArray().map(x => x.toFixed(4))}) * exp(-max(up, 0.0) / ${height.toFixed(1)}); }\n#include <lights_physical_fragment>`); };
  m.customProgramCacheKey = () => key + 'street' + color + height; return m;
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
  build(parent, { shadow = true, mirror = true } = {}) { for (const [mat, gs] of this.m) { const list = gs.map(g => { const o = g.index ? g.toNonIndexed() : g; for (const k in o.attributes) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; }); const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.userData.still = true; mesh.castShadow = shadow && !mat.isMeshBasicMaterial; mesh.receiveShadow = !mat.isMeshBasicMaterial; if (!mirror) mesh.layers.set(1); parent.add(mesh); } this.m.clear(); }
}

/* ---------- scanned models, many copies ---------- */
const trisOf = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
export function scatter(parent, gltf, places, o = {}) { // split into 64 m squares, so only what is in view gets drawn; light things are cheaper left whole
  let heavy = 0; if (!o.whole && places.length > 6) gltf.scene.traverse(q => { if (q.isMesh) heavy += trisOf(q.geometry) * places.length; });
  if (heavy > 40000) { const cells = new Map(); for (const p of places) { const k = Math.floor(p.x / 64) + ',' + Math.floor(p.z / 64); (cells.get(k) || cells.set(k, []).get(k)).push(p); } return [...cells.values()].flatMap(c => copies(parent, gltf, c, o)); }
  return copies(parent, gltf, places, o);
}
function copies(parent, gltf, places, { shadow = true, mirror = true, tint = null, wind = null, env = 1, soft = false } = {}) {
  const out = []; if (!places.length) return out; const P = new THREE.Matrix4(), R = new THREE.Matrix4(), s = new THREE.Vector3();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return; let mat = o.material;
    if (mat.transparent || mat.alphaTest || tint || wind) { mat = mat.clone(); if (o.material.transparent || o.material.alphaTest) { mat.transparent = false; mat.alphaTest = 0.4; mat.depthWrite = true; mat.side = THREE.DoubleSide; mat.alphaToCoverage = Q.msaa > 0; } if (tint) mat.color.multiply(new THREE.Color(tint)); if (wind) sway(mat, wind, soft); }
    mat.envMapIntensity = env;
    if (mat === o.material && !mat.transparent && trisOf(o.geometry) * places.length <= 4000) { // small still pieces: joined with everything else that wears the same material
      const names = ['position', 'normal', 'uv'].filter(k => o.geometry.attributes[k]), key = [mat.uuid, shadow, mirror, names, !!o.geometry.index].join(); let by = loose.get(parent); if (!by) loose.set(parent, by = new Map()); if (!by.has(key)) by.set(key, { mat, shadow, mirror, list: [] });
      for (const p of places) { const g = new THREE.BufferGeometry(); for (const k of names) g.setAttribute(k, o.geometry.attributes[k].clone()); if (o.geometry.index) g.setIndex(o.geometry.index.clone()); P.compose(PV.set(p.x, p.y || 0, p.z), QN.setFromEuler(E.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ')), s.setScalar(p.s || 1)); R.multiplyMatrices(P, o.matrixWorld); if (mat.userData.lights) { const u = g.attributes.uv, w = (v, k) => { const q = Math.fround(Math.fround(v) * Math.fround(k)); return Math.floor((q - Math.floor(q)) * 40); }, a = w(R.elements[12], 0.137), b = w(R.elements[14], 0.219); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + a, u.getY(i) + b); } by.get(key).list.push(g.applyMatrix4(R)); } return; // the same rooms stay lit
    }
    const im = new THREE.InstancedMesh(o.geometry, mat, places.length); im.userData.keep = im.userData.still = true;
    places.forEach((p, i) => { P.compose(PV.set(p.x, p.y || 0, p.z), QN.setFromEuler(E.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ')), s.setScalar(p.s || 1)); im.setMatrixAt(i, R.multiplyMatrices(P, o.matrixWorld)); });
    im.castShadow = shadow; im.receiveShadow = true; if (!mirror) im.layers.set(1); im.computeBoundingSphere(); parent.add(im); out.push(im);
  });
  return out;
}
const loose = new Map(); // parent -> small still pieces waiting to be joined
export function joinLoose() { // call once a world is built: one mesh for each material
  for (const [parent, by] of loose) for (const { mat, shadow, mirror, list } of by.values()) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.userData.still = true; m.castShadow = shadow; m.receiveShadow = true; if (!mirror) m.layers.set(1); parent.add(m); } loose.clear();
}
export const windTime = { value: 0 };
// rock detail laid on from three sides, so steep faces don't stretch; crag3 keeps only its light and dark
export const triplanar = 'vec3 tri3(sampler2D s, vec3 p, vec3 n, float b){ vec3 a = pow(abs(n), vec3(3.0)); a /= a.x + a.y + a.z; return texture2D(s, p.zy, b).rgb * a.x + texture2D(s, p.xz, b).rgb * a.y + texture2D(s, p.xy, b).rgb * a.z; } vec3 crag3(sampler2D s, vec3 p, vec3 n){ vec3 d = tri3(s, p * 0.11, n, 0.0) / (tri3(s, p * 0.11, n, 12.0) + 0.02), e = tri3(s, p * 0.023, n, 0.0) / (tri3(s, p * 0.023, n, 12.0) + 0.02); return mix(vec3(1.0), d, 0.55) * mix(vec3(1.0), e, 0.5); }';
function sway(mat, k, soft) { mat.customProgramCacheKey = () => `sway${k}${soft}`; mat.onBeforeCompile = s => { if (soft) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); // both sides of a leaf card are lit like the tree it belongs to
  s.uniforms.uT = windTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <project_vertex>', `
  #ifdef USE_INSTANCING
    vec3 ip = instanceMatrix[3].xyz; float bend = max(transformed.y, 0.0) * ${k.toFixed(3)};
    transformed.x += sin(uT * 1.7 + ip.x * 0.35 + ip.z * 0.2 + transformed.y) * bend; transformed.z += cos(uT * 1.3 + ip.z * 0.4) * bend * 0.6;
  #endif
  #include <project_vertex>`); }; }

/* ---------- grass: tufts of curved blades that follow the player ---------- */
export function meadow(parent, { count, span = 60, height, density, tint = 0x666c42 }) {
  const R = seeded(31), P = [], C = [], I = []; for (let b = 0; b < 16; b++) { // sixteen blades in a tuft, each bending outward
    const a = R() * TAU, r = Math.sqrt(R()) * 0.3, x = Math.cos(a) * r, z = Math.sin(a) * r, f = R() * TAU, h = 0.16 + R() * 0.3, w = 0.006 + R() * 0.006, lean = 0.05 + R() * 0.2, l = 0.75 + R() * 0.45, dry = R() < 0.2, o = P.length / 3;
    for (let i = 0; i < 4; i++) { const u = i / 3, off = lean * u * u, W = w * (1 - u * u) + 0.0008; for (const s of [-1, 1]) { P.push(x + Math.cos(f) * off - Math.sin(f) * W * s, h * u * (1 - lean * u * 0.6), z + Math.sin(f) * off + Math.cos(f) * W * s); const k = (0.3 + 0.85 * u) * l; C.push(k * (dry ? 1.5 : 1), k * (dry ? 1.15 : 1), k * (dry ? 1.1 : 1)); } if (i) { const q = o + i * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ color: tint, vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.8 }); sway(mat, 0.2); mat.customProgramCacheKey = () => 'meadow'; const wind = mat.onBeforeCompile; mat.onBeforeCompile = s => { wind(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }; // light the blades like the ground they stand on
  const TILE = 10, ROW = Math.ceil(span / TILE), tiles = Array.from({ length: ROW * ROW }, () => { const m = new THREE.InstancedMesh(g, mat, Math.ceil(count / ROW / ROW * 1.6)); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); parent.add(m); return m; }), G = Array.from({ length: count }, () => [R() * span, R() * span, 0.7 + R() * 0.9, R() * TAU]), col = new THREE.Color(), O = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0); let last = null;
  const shades = G.map(() => col.setHSL(0.15 + R() * 0.08, 0.14 + R() * 0.16, 0.42 + R() * 0.26).multiplyScalar(1.2).clone()), lo = [], hi = [];
  return (px, pz) => { if (last && Math.hypot(px - last[0], pz - last[1]) < 3) return; last = [px, pz]; let n = 0; tiles.forEach((m, i) => { m.count = 0; lo[i] = 1e9; hi[i] = -1e9; }); // 10 m tiles, so grass behind you is not drawn
    for (const g of G) { const x = px - span / 2 + (((g[0] - px + span / 2) % span) + span) % span, z = pz - span / 2 + (((g[1] - pz + span / 2) % span) + span) % span, d = Math.hypot(x - px, z - pz), k = density(x, z); if (d > span / 2 || k < 0.05) continue; const e = g[2] * k * clamp((span / 2 - d) / 10, 0, 1); if (e < 0.08) continue; const i = Math.min(ROW - 1, (x - px + span / 2) / TILE | 0) + ROW * Math.min(ROW - 1, (z - pz + span / 2) / TILE | 0), m = tiles[i], y = height(x, z) - 0.02; if (m.count >= m.instanceMatrix.count) continue; m.setMatrixAt(m.count, O.compose(v.set(x, y, z), q.setFromAxisAngle(Y, g[3]), s.set(0.8 + e * 0.4, e, 0.8 + e * 0.4))); m.setColorAt(m.count++, shades[n++]); lo[i] = Math.min(lo[i], y); hi[i] = Math.max(hi[i], y); }
    tiles.forEach((m, i) => { m.visible = m.count > 0; if (!m.count) return; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.boundingSphere.center.set(px - span / 2 + (i % ROW + 0.5) * TILE, (lo[i] + hi[i]) / 2 + 0.4, pz - span / 2 + ((i / ROW | 0) + 0.5) * TILE); m.boundingSphere.radius = TILE * 0.71 + (hi[i] - lo[i]) / 2 + 1.2; }); };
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

/* ---------- walking into things ---------- */
// solid plan of a scanned building: its surface is sampled into columns, each from its lowest to its highest point
export function solidFrom(solids, gltf, pl, ground, cell = 1) {
  const P = new THREE.Matrix4().compose(new THREE.Vector3(pl.x, pl.y, pl.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pl.ry, 0)), new THREE.Vector3().setScalar(pl.s)), cols = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), M = new THREE.Matrix4();
  gltf.scene.traverse(m => {
    if (!m.isMesh) return; M.multiplyMatrices(P, m.matrixWorld); const pos = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : pos.count, v = (o, i) => o.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(M);
    for (let t = 0; t < n; t += 3) { v(a, t); v(b, t + 1); v(c, t + 2); const k = clamp(Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (cell * 0.6)), 1, 40);
      for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) { p.copy(a).multiplyScalar(1 - (i + j) / k).addScaledVector(b, i / k).addScaledVector(c, j / k); const g = ground(p.x, p.z); if (p.y < g + 0.4) continue; const key = Math.floor(p.x / cell) + ',' + Math.floor(p.z / cell), e = cols.get(key); if (e) { e[0] = Math.min(e[0], p.y); e[1] = Math.max(e[1], p.y); } else cols.set(key, [p.y, p.y]); } }
  });
  for (const [k, [y0, y1]] of cols) { const [i, j] = k.split(',').map(Number), x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (y0 > ground(x, z) + 2.2) continue; solids.box(x, z, cell, cell, y1, { y0: y0 < ground(x, z) + 1.9 ? -50 : y0 }); }
  return cols.size;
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
