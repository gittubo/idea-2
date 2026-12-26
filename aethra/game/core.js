// The Core: the Arrival Plaza at dusk. Safe zone, social hub and the way to every other world.
import * as THREE from 'three';
import { TAU, rand, pick, Q, Solids, model, surface, setSky, setBloom, look, reflective, useMirror, tex, sun, hemi } from './engine.js';
import { Batch, boxG, taper, arcG, sweep, hull, glow, facade, skinned, sign, gate, emblem, scatter, seeded, windTime, Sparks, dispose, dot } from './kit.js';
import { Crowd, CAST, loadPerson } from './people.js';

export const GATES = {
  veladara: { name: 'Veladara', sub: 'Light the five relics', color: 0xffb84a, image: 'assets/gates/veladara.jpg' },
  velocity: { name: 'Velocity', sub: 'Race three rivals', color: 0xff3348, image: 'assets/gates/velocity.jpg' },
  oblivion: { name: 'Oblivion', sub: 'Defeat the Warden', color: 0x9a5cff, image: 'assets/gates/oblivion.jpg' }
};
const at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r]; // angle 0 is toward the arrivals terrace, turning to the right-hand side

export async function buildCore(G) {
  const root = new THREE.Group(), solids = new Solids(), R = seeded(11), things = [];
  const img = p => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = p; });
  const need = Math.min(CAST.length, Q.name === 'low' ? 5 : Q.name === 'medium' ? 8 : CAST.length);
  const wallTex = n => Promise.all(['color', 'normal', 'orm'].map((k, i) => tex(`assets/core/${n}_${k}.webp`, { srgb: !i }))), v = n => model(n, `assets/core/${n}.js`);
  const [flora, city, shopKit, wStone, wBrick, wCurtain, wFins, wTrim, floorM, tree, docks, gatesArt, earth, folk, cafe, planter, cart] = await Promise.all([
    model('flora', 'assets/veladara/flora.js'), v('city'), v('shops'), ...['stone', 'brick', 'curtain', 'fins', 'trim'].map(wallTex),
    surface('granite_tile', 1, { color: 0x3b404c, metalness: 0, roughness: 0.85, envMapIntensity: 0.3 }), model('tree_mid'), img('world/space-docks.jpg'), img('world/world-gates.jpg'),
    tex('planets/2k_earth_daymap.jpg'), Promise.all(Array.from({ length: need }, (_, i) => loadPerson(i))),
    model('cafe'), model('planter'), model('cart')
  ]);
  await setSky('dusk', { gain: 0.46, env: 0.66, haze: 0x4e4f66, hazeH: 0.05, sunI: 1.5, sunC: 0xffb27a, fog: 0.0013, turn: 0.36, minEl: 0.2 });
  setBloom(0.28, 0.65, 1.15); look.tint.value.set(0.95, 0.98, 1.1); look.sat.value = 1.0; hemi.color.set(0x8fa6d8); hemi.groundColor.set(0x2a2430); hemi.intensity = 0.55;

  const steel = hull(0x8d96a8), dark = hull(0x3a4150), pale = hull(0xc3cad6, { metalness: 0.55 }), blue = glow(0x4fa8ff, 3.2), warm = glow(0xffb870, 2.6), violet = glow(0x9a5cff, 3), glass = new THREE.MeshStandardMaterial({ color: 0x9fc4ff, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  for (const m of [steel, dark, pale]) m.side = THREE.DoubleSide;
  const wins = [1, 2, 3].map(s => facade({ seed: s, lit: [0.5, 0.36, 0.42][s - 1], warm: [0.7, 0.45, 0.6][s - 1], cols: [10, 14, 8][s - 1], wall: ['#5d5a57', '#7a6f62', '#4a5058'][s - 1] })); wins.forEach(m => { m.side = THREE.DoubleSide; });
  /* walls, towers and shops modelled in Blender (blender/facades.py, city.py, shops.py) */
  const skins = { // openings must match blender/facades.py
    stone: skinned('stone', wStone, { seed: 1, cols: 4, lo: [0.22, 0.2], hi: [0.78, 0.8], lit: 0.4, warm: 0.7, power: 1.25, tint: 0xb3aa9f }), brick: skinned('brick', wBrick, { seed: 2, cols: 4, lo: [0.24, 0.22], hi: [0.76, 0.8], lit: 0.44, warm: 0.85, power: 1.25, tint: 0xc9bdb6 }),
    curtain: skinned('curtain', wCurtain, { seed: 3, cols: 8, lo: [0.04, 0.25], hi: [0.96, 0.97], lit: 0.36, warm: 0.4, power: 1.1, metal: 0.5 }), fins: skinned('fins', wFins, { seed: 4, cols: 8, lo: [0.16, 0.12], hi: [0.84, 0.9], lit: 0.38, warm: 0.6, power: 1.2 }),
    trim: new THREE.MeshStandardMaterial({ map: wTrim[0], normalMap: wTrim[1], roughnessMap: wTrim[2] }), metal: new THREE.MeshStandardMaterial({ color: 0x9aa4b4, metalness: 0.85, roughness: 0.38 }), dark: new THREE.MeshStandardMaterial({ color: 0x232a36, metalness: 0.7, roughness: 0.45 }), blue, warm };
  if (!city.flipped) { city.flipped = true; city.scene.traverse(o => { if (!o.isMesh) return; o.kind = o.material.name; const u = o.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }); }
  const part = (n, swap = {}) => { const g = city.scene.getObjectByName(n), scene = new THREE.Group(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry, skins[swap[o.kind] || o.kind]); scene.add(m); } }); scene.updateMatrixWorld(true); return { scene }; };
  const B = new Batch(), Far = new Batch();

  /* ground */
  const fg = new THREE.CircleGeometry(96, 96).rotateX(-Math.PI / 2), fu = fg.attributes.uv, fp = fg.attributes.position; for (let i = 0; i < fu.count; i++) fu.setXY(i, fp.getX(i) / 4.2, fp.getZ(i) / 4.2);
  const floor = new THREE.Mesh(fg, reflective(floorM, 1)); floor.receiveShadow = true; root.add(floor); useMirror(0, [floor]);
  const inlay = new Batch(); for (const r of [11.6, 12.2, 34, 56]) inlay.add(r === 11.6 ? warm : blue, arcG(r, r + 0.09, 0, TAU, 0.001, 0.012));
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU + 0.13, [x, z] = at(a, 23.1); inlay.add(k % 3 ? steel : blue, boxG(0.09, 0.012, 21.6), x, 0.008, z, a); }
  inlay.build(root, { shadow: false, mirror: false });
  const crest = document.createElement('canvas'); crest.width = crest.height = 512; { const g = crest.getContext('2d'); g.strokeStyle = 'rgba(200,220,255,.8)'; g.lineWidth = 5; g.beginPath(); g.arc(256, 256, 246, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(256, 256, 226, 0, TAU); g.stroke(); emblem(g, 256, 252, 142, '#dfe9ff'); }
  const cm = new THREE.Mesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(crest), transparent: true, opacity: 0.85, depthWrite: false })); cm.material.map.colorSpace = THREE.SRGBColorSpace; cm.position.set(0, 0.015, 20); cm.layers.set(1); root.add(cm);

  /* the tower */
  const tz = -104;
  scatter(root, part('core'), [{ x: 0, z: tz }], { whole: true, env: 0.75 });
  // entrance: nested arches round a violet light
  const arch = (w, h, t, d, mat, z) => { const s = new THREE.Shape(), o = (k, p) => { p.moveTo(-w / 2 - k, 0); p.lineTo(-w / 2 - k, h * 0.55 + k * 0.4); p.lineTo(-w / 4 - k * 0.4, h + k); p.lineTo(w / 4 + k * 0.4, h + k); p.lineTo(w / 2 + k, h * 0.55 + k * 0.4); p.lineTo(w / 2 + k, 0); }; o(t, s); s.closePath(); const q = new THREE.Path(); o(0, q); q.closePath(); s.holes.push(q); const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), u = e.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 8, u.getY(i) / 8); B.add(mat, e, 0, 0, z); };
  for (let k = 0; k < 6; k++) { arch(19 - k * 1.7, 19 - k * 1.5, 1.5, 1.6, k % 2 ? dark : steel, -51.5 - k * 1.25); arch(18.9 - k * 1.7, 18.95 - k * 1.5, 0.16, 0.2, k % 2 ? violet : blue, -49.85 - k * 1.25); }
  B.add(dark, taper(9, 14, 5, 9, 25, 8), -17, 0, -62); B.add(dark, taper(9, 14, 5, 9, 25, 8), 17, 0, -62); for (const s of [-1, 1]) B.add(blue, boxG(0.25, 20, 0.2), s * 15.6, 11.5, -56.2);
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 11.5), new THREE.ShaderMaterial({ transparent: true, uniforms: { t: windTime }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float t; varying vec2 u; void main(){ vec2 p = u - vec2(0.5, 0.4); float r = length(p * vec2(1.0, 0.8)); float w = 0.5 + 0.5 * sin(r * 46.0 - t * 2.2); vec3 c = mix(vec3(0.35, 0.18, 1.3), vec3(1.6, 1.0, 2.6), exp(-r * 6.0)) * (0.55 + w * 0.5) + vec3(1.8) * exp(-r * 13.0); gl_FragColor = vec4(c, 1.0); }' })); portal.position.set(0, 5.75, -58.4); root.add(portal);
  const crestSign = new THREE.Mesh(new THREE.PlaneGeometry(17, 21), sign(['THE CORE'], { w: 17, h: 21, logo: true, px: 50, color: '#58a8ff', bg: 'rgba(6,14,38,1)', power: 1.5 })); crestSign.position.set(0, 35, -69); root.add(crestSign); B.add(dark, boxG(19, 23, 2.4), 0, 35, -70.4); B.add(steel, boxG(3, 24, 3), -10, 35, -70); B.add(steel, boxG(3, 24, 3), 10, 35, -70); B.add(dark, taper(20, 14, 18, 6, 9, 8), 0, 19, -73);
  const beamM = new THREE.MeshBasicMaterial({ color: 0x3f8cff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); for (const x of [-9, 9]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 700, 12, 1, true), beamM); b.position.set(x, 380, tz + 12); b.layers.set(1); root.add(b); }
  solids.box(0, -78, 48, 36, 40); for (const s of [-1, 1]) solids.box(s * 9.4, -55, 6, 11, 20); solids.box(0, -58.6, 14, 2.6, 20);
  things.push({ x: 0, z: -54, r: 5, label: 'The tower', fn: () => G.toast('The tower is not open yet') });

  /* sky roads sweeping round the tower */
  const road = [[-3.2, 0], [-2.6, 1.3], [2.6, 1.3], [3.2, 0], [2.2, -1.5], [-2.2, -1.5], [-3.2, 0]], ribbon = (pts, closed) => { const c = new THREE.CatmullRomCurve3(pts, closed); B.add(steel, sweep(c, 220, road, 8, closed)); for (const s of [-1, 1]) B.add(s > 0 ? blue : warm, sweep(c, 220, [[s * 3.24, 0.02], [s * 3.24, 0.32]], 8, closed)); B.add(wins[0], sweep(c, 220, [[2.24, -1.52], [3.22, -0.06]], 32, closed)); B.add(wins[0], sweep(c, 220, [[-3.22, -0.06], [-2.24, -1.52]], 32, closed)); };
  ribbon(Array.from({ length: 30 }, (_, i) => { const u = i / 29, a = u * TAU * 1.35 + 2.4, r = 62 + u * 42; return new THREE.Vector3(Math.sin(a) * r, 58 + u * 46, tz + Math.cos(a) * r * 0.86); }));
  ribbon(Array.from({ length: 26 }, (_, i) => { const u = i / 25, a = -u * TAU * 1.05 - 0.6, r = 118 - u * 34; return new THREE.Vector3(Math.sin(a) * r, 44 + u * 70, tz - 10 + Math.cos(a) * r * 0.8); }));

  /* curved buildings on both sides */
  const pane = new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.04, transparent: true, opacity: 0.1, envMapIntensity: 0.6, depthWrite: false });
  const stalls = [[], [], [], [], [], []];
  for (const s of [-1, 1]) {
    const c0 = s * 1.7; scatter(root, part('plaza', s < 0 ? { stone: 'brick' } : {}), [{ x: 0, z: 0, ry: c0 }], { whole: true, env: 0.7 });
    const g1 = new THREE.Mesh(arcG(62.25, 62.28, c0 - 0.72, c0 + 0.72, 0.45, 4.15), pane); g1.layers.set(1); root.add(g1);
    for (let k = 0; k < 12; k++) { const a = c0 + (k - 5.5) * 0.12, [x, z] = at(a, 62.36); (stalls[(k * 5 + (s > 0 ? 2 : 0) + (k > 5) * 3) % 6]).push({ x, z, y: 0.12, ry: a + Math.PI }); }
    solids.bound ||= null;
    // big curved screens
    const mid = s * 1.62, sg = arcG(62.6, 62.9, mid - 0.3, mid + 0.3, 14.2, 25.2, 1), su = sg.attributes.uv, sp = sg.attributes.position; for (let i = 0; i < su.count; i++) { const a = Math.atan2(sp.getX(i), sp.getZ(i)); su.setXY(i, 1 - (a - (mid - 0.3)) / 0.6, (sp.getY(i) - 14.2) / 11); }
    const scr = sign(s < 0 ? ['EXPLORE', 'FIGHT', 'RACE', 'DISCOVER'] : ['YOUR', 'JOURNEY', 'BEGINS HERE'], { w: 37, h: 11, px: 42, img: s < 0 ? docks : gatesArt, crop: s < 0 ? [0.18, 0.2, 0.42, 0.24] : [0.36, 0.03, 0.42, 0.25], logo: s > 0, power: 1.25 }); scr.side = THREE.DoubleSide; const sm = new THREE.Mesh(sg, scr); root.add(sm); B.add(dark, arcG(63, 64.8, mid - 0.32, mid + 0.32, 13.6, 25.8));
    const name = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.5), sign([s < 0 ? 'THE VIRTUAL UNIVERSE' : 'WORLD GATES'], { w: 15, h: 1.5, px: 64, bg: 'rgba(5,9,20,1)', power: 1.5 })); const [nx, nz] = at(mid, 60.7); name.position.set(nx, 7.7, nz); B.add(dark, boxG(15.4, 1.9, 0.3), ...(([x, z]) => [x, 7.7, z])(at(mid, 60.9)), mid); name.rotation.y = mid + Math.PI; root.add(name);
  }
  { const shopM = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); ['coffee', 'wear', 'books', 'florist', 'arcade', 'shoes'].forEach((n, i) => { const o = shopKit.scene.getObjectByName('shop_' + n); shopM.map = o.material.map; const scene = new THREE.Group(); scene.add(new THREE.Mesh(o.geometry, shopM)); scene.updateMatrixWorld(true); for (const d of [-1, 1]) scatter(root, { scene }, stalls[i].filter(q => q.x * d > 0), { whole: true, shadow: false, mirror: Q.name === 'high' }); }); } // their light is already in the picture
  solids.bound = (p, r) => { const d = Math.hypot(p.x, p.z), a = Math.abs(Math.atan2(p.x, p.z)), k = THREE.MathUtils.smoothstep(a, 0.98, 1.05) * (1 - THREE.MathUtils.smoothstep(a, 2.35, 2.42)), lim = 57.4 + 3.7 * k - r; if (d <= lim) return false; p.x *= lim / d; p.z *= lim / d; return true; };

  /* arrivals terrace behind you: a rail over the city */
  B.add(steel, arcG(57.6, 63, -0.98, 0.98, -3, 0.35)); { const g1 = new THREE.Mesh(arcG(58, 58.05, -0.98, 0.98, 0.35, 1.2), glass); g1.layers.set(1); root.add(g1); } B.add(pale, arcG(57.9, 58.15, -0.98, 0.98, 1.2, 1.3)); B.add(blue, arcG(57.5, 57.6, -0.98, 0.98, 0.12, 0.2)); B.add(dark, arcG(0, 96, 0, TAU, -30, -0.05));
  for (const s of [-1, 1]) { B.add(pale, arcG(52, 52.2, s < 0 ? -2.95 : 2.5, s < 0 ? -2.5 : 2.95, 0, 0.9)); solids.post(...at(s * 2.6, 52), 1.2, 1); solids.post(...at(s * 2.75, 52), 1.6, 1); }

  /* golden globe in its pool */
  const [gx, gz] = [19, -13]; B.add(dark, arcG(0, 9.4, 0, TAU, 0, 0.45), gx, 0, gz); B.add(steel, arcG(8.9, 9.5, 0, TAU, 0.45, 0.62), gx, 0, gz); B.add(blue, arcG(9.5, 9.56, 0, TAU, 0.2, 0.3), gx, 0, gz); B.add(steel, arcG(0, 4.2, 0, TAU, 0.4, 1.3, 8, 3.2), gx, 0, gz); B.add(warm, arcG(3.95, 4.05, 0, TAU, 0.72, 0.8), gx, 0, gz); solids.post(gx, gz, 9.5, 1);
  const water = new THREE.Mesh(new THREE.CircleGeometry(8.9, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a2036, roughness: 0.3, metalness: 0.2 })); water.position.set(gx, 0.52, gz); root.add(water);
  const goldM = new THREE.MeshStandardMaterial({ color: 0xe0a13a, metalness: 1, roughness: 0.24, bumpMap: earth, bumpScale: 9, roughnessMap: null }), gold = new THREE.Mesh(new THREE.SphereGeometry(4.2, 72, 48), goldM); gold.castShadow = true; gold.position.set(gx, 6.6, gz); root.add(gold);
  const cage = new THREE.Group(); cage.position.copy(gold.position); const gm = new THREE.MeshStandardMaterial({ color: 0xc98f3a, metalness: 1, roughness: 0.2 }); [[5, 0, 0.4], [5.2, 1.2, 0], [5.1, 0.6, 1.4]].forEach(([r, a, b]) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 10, 96), gm); m.rotation.set(a, b, 0); m.castShadow = true; cage.add(m); }); const orb = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.11, 10, 128), blue); orb.rotation.x = 1.35; cage.add(orb); root.add(cage);
  for (let k = 0; k < 5; k++) B.add(gm, taper(0.7, 0.7, 0.3, 0.3, 2.4, 4, 0), gx + Math.sin(k * 1.257) * 1.3, 1.2, gz + Math.cos(k * 1.257) * 1.3, k * 1.257);

  /* fountain in front of the entrance */
  const fz = -36; B.add(dark, boxG(19, 0.7, 6.4), -14, 0.35, fz); B.add(steel, boxG(19.6, 0.18, 7), -14, 0.72, fz); solids.box(-14, fz, 19.6, 7, 1); const pool = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 5.8).rotateX(-Math.PI / 2), water.material); pool.position.set(-14, 0.83, fz); root.add(pool);
  const spray = new Sparks(root, 1400);

  /* trees, benches, lamps */
  const spots = [[-0.62, 40], [0.62, 40], [-2.28, 45], [2.72, 40], [-1.0, 50], [1.0, 52], [2.25, 50], [-2.72, 42]].map(([a, r]) => at(a, r)); spots.forEach(([x, z], i) => { B.add(dark, arcG(0, 2.1, 0, TAU, 0, 0.62), x, 0, z); B.add(steel, arcG(1.9, 2.5, 0, TAU, 0.4, 0.56), x, 0, z); B.add(i % 2 ? warm : blue, arcG(2.1, 2.14, 0, TAU, 0.1, 0.16), x, 0, z); solids.post(x, z, 2.5, 5); });
  scatter(root, tree, spots.map(([x, z], i) => ({ x, y: 0.55, z, s: 1.55 + R() * 0.5, ry: i * 1.9 })), { mirror: Q.name === 'high', wind: 0.012, tint: 0xd8e0d0 });
  for (let k = 0; k < 10; k++) { const [x, z] = at(k / 10 * TAU + 0.31, 30.5); const la = (k / 10 * TAU + 0.31) % TAU; if ((la > 0.85 && la < 2.3) || Math.hypot(x - gx, z - gz) < 13 || (z < -28 && x < 0 && x > -28)) continue; B.add(dark, taper(0.36, 0.36, 0.16, 0.16, 6), x, 0, z); B.add(steel, new THREE.TorusGeometry(0.75, 0.09, 8, 28), x, 6.3, z, k); B.add(k % 2 ? blue : warm, new THREE.TorusGeometry(0.62, 0.05, 8, 28), x, 6.3, z, k); solids.post(x, z, 0.28, 6); }

  /* the World Gates */
  const gateList = []; let gi = 0;
  for (const id in GATES) { const g = GATES[id], a = [1.98, 1.6, 1.22][gi++], [x, z] = at(a, 47), m = await gate({ color: g.color, image: g.image }); m.position.set(x, 0, z); m.rotation.y = a + Math.PI; root.add(m); const l = new THREE.PointLight(g.color, 90, 26, 1.8); const [lx, lz] = at(a, 42); l.position.set(lx, 4, lz); root.add(l);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.7), sign([g.name.toUpperCase(), [g.sub, 0.55]], { w: 5.6, h: 1.7, color: '#' + new THREE.Color(g.color).lerp(new THREE.Color(0xffffff), 0.35).getHexString() })); const [sx, sz] = at(a, 46); s.position.set(sx, 11.3, sz); s.rotation.y = a + Math.PI; root.add(s); { const [bx, bz] = at(a, 46.3); B.add(dark, boxG(6, 2, 0.4), bx, 11.3, bz, a); B.add(steel, boxG(1.2, 1.6, 0.8), bx, 9.9, bz, a); }
    const c = Math.cos(a), sn = Math.sin(a); for (const k of [-1, 1]) solids.box(x + c * 5 * k, z - sn * 5 * k, 1.7, 3.2, 9, { ry: a }); gateList.push({ id, x, z }); things.push({ x, z, r: 5, label: `Enter ${g.name}`, fn: () => G.gate(id) }); }

  /* street life outside the shops: cafe tables, planters, a coffee cart */
  { const party = at(-1.5, 40), free = (x, z, r) => !gateList.some(g => Math.hypot(g.x - x, g.z - z) < 7 + r) && !spots.some(([a, b]) => Math.hypot(a - x, b - z) < 3.4 + r) && Math.hypot(party[0] - x, party[1] - z) > 12 + r, tables = [], pots = [];
    for (const s of [-1, 1]) for (let k = 0; k < 13; k++) { const a = s * (1.06 + k * 0.105), [x, z] = at(a, 55.2 + (k % 2) * 0.9); if (k % 3 === 2 ? free(x, z, 0) : free(x, z, 0.8)) { if (k % 3 === 2) { const [u, v] = at(a, 57); pots.push({ x: u, z: v, ry: a, s: 1.35 }); solids.box(u, v, 1.7, 0.65, 0.8, { ry: a }); } else { tables.push({ x, z, ry: a + 1.2 + R() * 1.4, s: 1.06 }); solids.post(x, z, 0.75, 0.8); } } }
    scatter(root, cafe, tables); scatter(root, planter, pots); scatter(root, { scene: flora.scene.getObjectByName('shrub') }, pots.flatMap(p => [-0.4, 0.4].map(k => ({ x: p.x + Math.cos(p.ry) * k, z: p.z - Math.sin(p.ry) * k, y: 0.42, s: 0.62, ry: p.x + k * 3 }))), { whole: true, wind: 0.03, soft: true, tint: 0x9a9c7c }); for (const a of [1.28, -1.9]) { const [x, z] = at(a, 50.5); if (free(x, z, 1.2)) { scatter(root, cart, [{ x, z, ry: a + 0.35, s: 1.1 }]); solids.box(x, z, 2.5, 1.2, 1.9, { ry: a + 0.35 }); } } }

  /* party corner */
  const [px, pz] = at(-1.5, 40), tiles = new THREE.InstancedMesh(boxG(1.44, 0.1, 1.44), new THREE.MeshBasicMaterial(), 64), tm = new THREE.Matrix4(), tc = new THREE.Color(); for (let i = 0; i < 64; i++) tiles.setMatrixAt(i, tm.makeTranslation(px + (i % 8 - 3.5) * 1.5, 0.04, pz + ((i >> 3) - 3.5) * 1.5)); for (let i = 0; i < 64; i++) tiles.setColorAt(i, tc.set(0)); root.add(tiles);
  B.add(dark, boxG(3.6, 1.15, 1.1), px - 8.4, 0.58, pz, Math.PI / 2); B.add(violet, boxG(3.4, 0.08, 0.06), px - 7.83, 0.95, pz, Math.PI / 2); B.add(blue, boxG(3.4, 0.08, 0.06), px - 7.83, 0.35, pz, Math.PI / 2); solids.box(px - 8.4, pz, 1.2, 3.8, 1.3); for (const s of [-1, 1]) { B.add(dark, boxG(1.2, 2.6, 1.2), px - 8.2, 1.3, pz + s * 3.6); for (const y of [0.8, 1.9]) B.add(dark, new THREE.CylinderGeometry(0.42, 0.42, 0.08, 24), px - 7.58, y, pz + s * 3.6, 0, 0, Math.PI / 2); solids.box(px - 8.2, pz + s * 3.6, 1.3, 1.3, 3); }
  const pl = [new THREE.PointLight(0xff3da8, 60, 22, 1.8), new THREE.PointLight(0x3da8ff, 60, 22, 1.8)]; pl.forEach((l, i) => { l.position.set(px - 3 + i * 5, 5, pz + (i ? 4 : -4)); root.add(l); });
  const doorL = new THREE.PointLight(0xa58cff, 170, 48, 1.7); doorL.position.set(0, 7, -46); root.add(doorL);

  /* station where Shards become power */
  const [ux, uz] = at(-0.42, 25); B.add(dark, taper(2.6, 1, 2.1, 0.7, 1.05), ux, 0, uz, -0.42); B.add(blue, boxG(2.2, 0.05, 0.05), ux - 0, 0.2, uz - 0.52, -0.42); solids.box(ux, uz, 2.6, 1.1, 1.4, { ry: -0.42 }); const us = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3), sign(['UPGRADES', ['Powers and car', 0.55]], { w: 2.4, h: 1.3, bg: 'rgba(8,30,70,.8)' })); us.position.set(ux, 1.95, uz); us.rotation.y = 0.4; root.add(us); const ub = us.clone(); ub.rotation.y += Math.PI; root.add(ub); things.push({ x: ux, z: uz, r: 2.8, label: 'Open upgrades', fn: () => G.upgrades() });

  /* the city beyond */
  { const kinds = ['t_deco', 't_slab', 't_brick', 't_round', 't_twin', 't_twist', 't_homes'], lots = kinds.map(() => []), taken = [];
    for (let i = 0; i < 4000 && taken.length < (Q.name === 'low' ? 110 : 210); i++) { const a = R() * TAU, r = 185 + Math.pow(R(), 0.8) * 600, [x, z] = at(a, r); if (Math.hypot(x, z - tz) < 150 || taken.some(q => Math.hypot(q[0] - x, q[1] - z) < 47)) continue; taken.push([x, z]); let k = Math.floor(R() * 7); if (r < 270 && R() < 0.7) k = 2 + 4 * (R() < 0.5); if (r > 420 && k === 2) k = 3; lots[k].push({ x, z, y: -60, s: 0.85 + R() * (r < 330 ? 0.15 : 0.5), ry: Math.floor(R() * 4) * Math.PI / 2 + 0.22 }); }
    kinds.forEach((n, i) => { const m = part(n); for (const d of [-1, 1]) scatter(root, m, lots[i].filter(q => q.z * d > 0), { whole: true, shadow: false, env: 0.7, mirror: Q.name !== 'low' }); }); } // two halves, so the half behind you costs nothing
  Far.add(new THREE.MeshStandardMaterial({ color: 0x141a28, roughness: 0.35, metalness: 0.5 }), new THREE.CircleGeometry(1500, 48).rotateX(-Math.PI / 2), 0, -61, 0);
  B.build(root); Far.build(root, { shadow: false });

  /* ships passing overhead */
  const ships = [], sb = new Batch(), sg = new THREE.Group();
  { const pts = [[0, -11], [0.7, -10], [1.6, -6], [2.3, 0], [2.5, 5], [1.7, 8.5], [1.2, 9]].map(p => new THREE.Vector2(...p)), l = new THREE.LatheGeometry(pts, 14).rotateX(-Math.PI / 2).scale(1.5, 0.55, 1), uvs = l.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 2, uvs.getY(i) * 2.5); sb.add(steel, l); sb.add(dark, taper(7, 11, 3, 5, 1.1), 0, 0.5, 1.5); for (const s of [-1, 1]) { sb.add(pale, taper(9, 6, 5, 3, 0.45, 8, 1.5), s * 6, -0.4, 3); sb.add(dark, new THREE.CylinderGeometry(0.95, 0.8, 6, 14).rotateX(Math.PI / 2), s * 6.6, 0, 4.5); sb.add(blue, new THREE.CylinderGeometry(0.7, 0.7, 0.1, 14).rotateX(Math.PI / 2), s * 6.6, 0, 7.6); sb.add(warm, boxG(0.12, 0.12, 5), s * 3.4, 0.2, -3); } sb.build(sg, { shadow: false }); }
  for (let k = 0; k < 9; k++) { const s = k ? sg.clone() : sg; s.userData = { a: R() * TAU, r: 95 + R() * 210, y: 38 + R() * 95, v: (R() < 0.5 ? 1 : -1) * (7 + R() * 9), c: (R() - 0.5) * 60 }; s.scale.setScalar(0.7 + R() * 1.1); root.add(s); ships.push(s); }

  /* people */
  const crowd = new Crowd(root, solids), who = i => { let k = i % folk.length; if (k === G.save.who) k = (k + 1) % folk.length; return k; }, put = (i, x, z, yaw, o) => crowd.add(folk[who(i)], who(i), x, z, yaw, o);
  const guide = put(5, 4.6, 13, 0.25, { act: 'idle_neutral_01' }); things.push({ who: guide, r: 2.6, label: `Talk to ${guide.name}`, fn: () => G.guide(guide) });
  const seats = [[-9, 24, 1.9], [11, 27, -1.1], [-20, 10, 0.4], [30, 6, 2.6], [-6, -24, 0.8], [12, 38, 2.9]];
  const chat = [['gestic_talk_neutral_01', 'gestic_listen_neutral_01'], ['gestic_talk_excited_01', 'gestic_laugh_low'], ['gestic_talk_relaxed_01', 'gestic_listen_neutral_01']], lines = ['First time in The Core? Walk into a gate when you are ready.', 'Velocity pays best if you put Shards on the race and win it.', 'The Warden in Oblivion hates ice. Freeze it, then hit it.', 'There are relics hidden all over Veladara. Look for the light.', 'The music corner never closes. Press G and dance with us.', 'I spend my Shards on lightning. No regrets.', 'Look up. I never get tired of those ships.'];
  let n = 1, pi = 1; const talker = p => things.push({ who: p, r: 1.9, label: `Talk to ${p.name}`, fn: () => G.chat(p, pick(lines)) });
  seats.forEach(([x, z, a], g) => { for (let j = 0; j < 2 && n < Q.people - 8; j++, n++) { const sgn = j ? 1 : -1, p = put(pi += 1, x + Math.cos(a) * 0.62 * sgn, z - Math.sin(a) * 0.62 * sgn, a - Math.PI / 2 * sgn, { act: chat[g % 3][j] }); if (!j) talker(p); } });
  const loops = [[[-30, 30], [-14, 6], [-2, -26], [6, -30], [34, 20], [10, 42]], [[36, 30], [40, 0], [30, -34], [4, -44], [-30, -30], [-26, 14], [0, 30]], [[-34, -20], [-20, -26], [0, -20], [6, 6], [-10, 34], [-34, 24]], [[14, 46], [30, 32], [34, 8], [6, 2], [-12, 18], [-10, 46]]];
  for (let k = 0; n < Q.people - 4; k++, n++) { const path = loops[k % 4], leg = k * 2 % path.length, [x, z] = path[leg]; const p = put(pi += 1, x + rand(-2, 2), z + rand(-2, 2), 0, { path, leg: (leg + 1) % path.length, speed: rand(0.95, 1.3) }); if (k % 2) talker(p); }
  for (let k = 0; n < Q.people; k++, n++) put(pi += 3, px + [-2.6, 1.6, -0.6, 3.2][k % 4], pz + [-1.8, 2.2, 0.4, -2.8][k % 4], [1.2, -2, 0.6, -1.4][k % 4], { act: k % 2 ? 'dancing_neutral' : 'dancing_cool' });

  let beat = 0;
  return {
    id: 'core', name: 'The Core', sub: 'Central hub · Safe zone', root, solids, things, crowd, sparks: spray, ground: () => 0, spawn: [0, 0, 37], yaw: Math.PI, shadow: 42, party: [px, pz], gates: gateList, map: { r: 62, marks: () => [...gateList.map(g => [g.x, g.z, GATES[g.id].color]), [guide.pos.x, guide.pos.z, 0x7fd0ff], [ux, uz, 0x9affc8], [px, pz, 0xff6ac0]] },
    update(dt, t, player, cam) {
      crowd.update(dt, player, cam); gold.rotation.y += dt * 0.12; cage.rotation.y -= dt * 0.18; cage.children[1].rotation.z += dt * 0.1;
      for (const s of ships) { const u = s.userData; u.a += u.v / u.r * dt; s.position.set(Math.sin(u.a) * u.r + u.c, u.y + Math.sin(t * 0.3 + u.r) * 2, -60 + Math.cos(u.a) * u.r); s.rotation.y = u.a + (u.v > 0 ? -Math.PI / 2 : Math.PI / 2); s.rotation.z = u.v > 0 ? 0.14 : -0.14; }
      beat += dt * 2; const step = Math.floor(beat); if (step !== this.step) { this.step = step; for (let i = 0; i < 64; i++) { const on = (i * 7 + (i >> 3) * 3 + step * 5) % 9; tiles.setColorAt(i, tc.setHSL(on < 3 ? 0.9 : on < 6 ? 0.58 : 0.74, 0.9, 0.5).multiplyScalar(on % 3 === 0 ? 1.9 : on % 3 === 1 ? 0.35 : 0.08)); } tiles.instanceColor.needsUpdate = true; pl[0].color.setHSL(0.9 + 0.08 * Math.sin(t), 1, 0.6); }
      for (let k = 0; k < Math.min(9, dt * 420); k++) { const x = -22 + Math.floor(Math.random() * 9) * 2; spray.emit(x + rand(-0.05, 0.05), 0.9, fz + rand(-0.05, 0.05), rand(-0.25, 0.25), rand(6, 7.6), rand(-0.25, 0.25), { color: 0x9fd0ff, power: 0.55, size: 0.2, life: 1.45, grav: 9.8 }); }
      for (const g of gateList) if (Math.hypot(player.x - g.x, player.z - g.z) < 1.5) return G.gate(g.id);
    },
    dispose() { useMirror(null); dispose(root); }
  };
}
