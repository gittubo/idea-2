// Veladara: a wooded valley of scanned trees, rock and ruins. Find the five relics and carry their light home.
import * as THREE from 'three';
import { TAU, clamp, Q, Solids, model, tex, surface, setSky, setBloom, look, hemi } from './engine.js';
import { fbm, noise, seeded, terrain, scatter, meadow, gate, glow, windTime, Sparks, dispose } from './kit.js';

// solid plan of a scanned building: its surface is sampled into columns, each from its lowest to its highest point
function solidFrom(solids, gltf, pl, ground, cell = 1) {
  const P = new THREE.Matrix4().compose(new THREE.Vector3(pl.x, pl.y, pl.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pl.ry, 0)), new THREE.Vector3().setScalar(pl.s)), cols = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), M = new THREE.Matrix4();
  gltf.scene.traverse(m => {
    if (!m.isMesh) return; M.multiplyMatrices(P, m.matrixWorld); const pos = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : pos.count, v = (o, i) => o.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(M);
    for (let t = 0; t < n; t += 3) { v(a, t); v(b, t + 1); v(c, t + 2); const k = clamp(Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (cell * 0.6)), 1, 40);
      for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) { p.copy(a).multiplyScalar(1 - (i + j) / k).addScaledVector(b, i / k).addScaledVector(c, j / k); const g = ground(p.x, p.z); if (p.y < g + 0.4) continue; const key = Math.floor(p.x / cell) + ',' + Math.floor(p.z / cell), e = cols.get(key); if (e) { e[0] = Math.min(e[0], p.y); e[1] = Math.max(e[1], p.y); } else cols.set(key, [p.y, p.y]); } }
  });
  for (const [k, [y0, y1]] of cols) { const [i, j] = k.split(',').map(Number), x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (y0 > ground(x, z) + 2.2) continue; solids.box(x, z, cell, cell, y1, { y0: y0 < ground(x, z) + 1.3 ? -50 : y0 }); }
  return cols.size;
}

export async function buildVeladara(G) {
  const root = new THREE.Group(), solids = new Solids(), R = seeded(4), things = [], rr = (a, b) => a + R() * (b - a), v = k => model(k, `assets/veladara/${k}.js`);
  const [near, far, boulder, fern, fort, cliffT, soil] = await Promise.all([model('tree_mid'), model('tree_lo'), model('rock'), model('fern_lo'), v('fort'), tex('assets/tex/dark_rock_02_diff.webp', { srgb: true }),
    surface('', 1, { path: 'assets/veladara/ground_', ext: ['diff.jpg', 'nor_gl.jpg', 'rough.jpg'], color: 0x9caa84, normalScale: new THREE.Vector2(2, 2), envMapIntensity: 0.7 })]);
  await setSky('day', { gain: 0.62, env: 0.75, haze: 0x9fb6cc, hazeH: 0.09, sunI: 4.4, sunC: 0xffe9c8, fog: 0.0019, minEl: 0.5 });
  setBloom(0.22, 0.6, 1.4); look.tint.value.set(1.02, 1.0, 0.95); look.sat.value = 1.08; hemi.color.set(0xbfd6ff); hemi.groundColor.set(0x59603a); hemi.intensity = 0.5;

  // break up the repeating ground picture with a second, larger scale of light and dark
  soil.onBeforeCompile = s => { s.uniforms.uRock = { value: cliffT }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWq, vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWq = position; vWn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRock; varying vec3 vWq, vWn; float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 far = texture2D(map, vMapUv * 0.137).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, far * diffuse, 0.42); vec2 vWp = vWq.xz; float q = ns(vWp * 0.06) * 0.6 + ns(vWp * 0.21) * 0.4; diffuseColor.rgb *= mix(vec3(0.5, 0.64, 0.42), vec3(1.12, 1.1, 0.98), q); vec3 wn = normalize(vWn); float st = smoothstep(0.9, 0.74, wn.y + (ns(vWp * 0.3) - 0.5) * 0.12); if (st > 0.0) { vec3 rk = (texture2D(uRock, vWq.xy * 0.12).rgb * abs(wn.z) + texture2D(uRock, vWq.zy * 0.12).rgb * abs(wn.x)) / (abs(wn.x) + abs(wn.z)); diffuseColor.rgb = mix(diffuseColor.rgb, rk * vec3(1.75, 1.7, 1.6), st); }'); };
  const F = { x: 8, z: -92 }, flat = (x, z, cx, cz, r0, r1) => clamp((Math.hypot(x - cx, z - cz) - r0) / (r1 - r0), 0, 1), path = (x, z) => Math.abs(x - 6 * Math.sin(z * 0.045));
  const h = (x, z) => { const k = Math.min(flat(x, z, F.x, F.z, 34, 62), flat(x, z, 0, 42, 7, 26)), p = clamp(path(x, z) / 14, 0, 1), rim = Math.max(0, Math.hypot(x, z) - 165); return (fbm(x * 0.017 + 5, z * 0.017 + 2) - 0.48) * 19 * k * k * (0.35 + 0.65 * p) + (noise(x * 0.16, z * 0.16) - 0.5) * 0.5 * k + rim * (0.1 + 0.9 * Math.pow(fbm(x * 0.024 + 40, z * 0.024), 1.6)) + rim * rim * 0.0012 + Math.max(0, fbm(x * 0.05 + 7, z * 0.05) - 0.5) * Math.min(rim, 40) * 0.9; };
  const T = terrain(h, 520, 230, soil, 3.4), gy = T.at; root.add(T.mesh);

  const ruin = { x: F.x, z: F.z, y: gy(F.x, F.z) - 0.12, ry: 0.35, s: 1 }; scatter(root, fort, [ruin], { env: 0.8 }); solidFrom(solids, fort, ruin, gy);
  const clear = (x, z, o) => Math.hypot(x - F.x, z - F.z) > 47 + o && Math.hypot(x, z - 42) > 11 + o && path(x, z) > 3 + o;
  const trees = []; for (let i = 0; i < 2600 && trees.length < { low: 90, medium: 190, high: 280 }[Q.name]; i++) { const a = rr(0, TAU), r = Math.sqrt(rr(200, 228 * 228)), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!clear(x, z, 2) || noise(x * 0.03 + 9, z * 0.03) < 0.34 || trees.some(t => Math.hypot(t.x - x, t.z - z) < 6)) continue; trees.push({ x, z, y: gy(x, z) - 0.12, s: rr(1.9, 3.5), ry: rr(0, TAU) }); }
  trees.forEach(t => solids.post(t.x, t.z, 0.27 * t.s, t.y + 5 * t.s));
  const sortD = trees.map(t => ({ t, d: Math.min(path(t.x, t.z) + (Math.abs(t.z) > 90 ? 40 : 0), Math.hypot(t.x, t.z - 42)) })).sort((a, b) => a.d - b.d), cut = Q.name === 'high' ? 26 : 8; // the best model stands along the path; lighter ones fill the woods
  scatter(root, near, sortD.slice(0, cut).map(o => o.t), { wind: 0.012, env: 1.5 }); scatter(root, far, sortD.slice(cut).map(o => o.t), { wind: 0.012, env: 1.5 });
  const rocks = []; for (let i = 0; i < 300 && rocks.length < 44; i++) { const a = rr(0, TAU), r = Math.sqrt(rr(60, 180 * 180)), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!clear(x, z, 1)) continue; const s = rr(0.4, 0.9) * rr(0.6, 2.4); rocks.push({ x, z, s, y: gy(x, z) - 0.22 * s, ry: rr(0, TAU) }); } scatter(root, boulder, rocks, { tint: 0xd9d4c8 }); rocks.forEach(r => solids.post(r.x, r.z, 1.02 * r.s, r.y + 1.4 * r.s));

  /* undergrowth */
  const ferns = []; for (const t of trees) for (let j = 0; j < 3; j++) { const x = t.x + rr(-5, 5), z = t.z + rr(-5, 5); if (clear(x, z, -1)) ferns.push({ x, z, y: gy(x, z) - 0.04, s: rr(0.8, 1.7), ry: rr(0, TAU) }); } scatter(root, fern, ferns, { shadow: false, wind: 0.05 });
  const plant = meadow(root, { count: Q.grass, height: gy, density: (x, z) => clamp(path(x, z) - 1.1, 0, 1) * clamp((Math.hypot(x - F.x, z - F.z) - 26) / 10, 0.35, 1) * clamp(noise(x * 0.13, z * 0.13) * 2.4 - 0.35, 0, 1) });

  /* relics */
  const sparks = new Sparks(root, 900), lit = glow(0xffc25a, 3.5), core = new THREE.OctahedronGeometry(0.2, 1), brass = new THREE.MeshStandardMaterial({ color: 0xd8a044, metalness: 1, roughness: 0.22 }), relics = [[-46, 6], [52, -22], [-64, -78], [70, -112], [F.x - 3, F.z + 2]].map(([x, z], i) => { let bx = x, bz = z; const p = new THREE.Vector3(x, 0, z); solids.collide(p.setY(gy(x, z)), 1.4); bx = p.x; bz = p.z; const g = new THREE.Group(); g.position.set(bx, gy(bx, bz), bz); const m = new THREE.Mesh(core, lit), ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.035, 10, 48), brass); ring.rotation.x = 1.2; m.add(ring); const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 70, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb84a, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), l = i < 5 ? new THREE.PointLight(0xffb040, 22, 13, 1.8) : null; m.position.y = l.position.y = 1.35; beam.position.y = 35; beam.layers.set(1); g.add(m, beam, l); root.add(g); return { g, m, beam, l, x: bx, z: bz, got: false }; });
  const home = await gate({ color: 0x5fb4ff, r: 3.2 }); home.position.set(0, gy(0, 52) - 0.1, 52); home.rotation.y = Math.PI; root.add(home); for (const s of [-1, 1]) solids.box(4 * s, 52, 1.6, 2.6, 8); let armed = false, found = 0;
  G.goal('Find the five relics', () => `${found} of 5 found`);
  return {
    id: 'veladara', name: 'Veladara', sub: 'Fantasy realm', root, solids, things, sparks, ground: gy, spawn: [0, gy(0, 40), 40], yaw: Math.PI, shadow: 38, relics, home, grassy: true,
    map: { r: 215, marks: () => [...relics.filter(r => !r.got).map(r => [r.x, r.z, 0xffb84a]), [0, 52, 0x5fb4ff]] },
    update(dt, t, p) {
      plant(p.x, p.z);
      for (const r of relics) { if (r.got) continue; r.m.rotation.y += dt * 1.4; r.m.position.y = 1.35 + Math.sin(t * 1.6 + r.x) * 0.12; if (Math.random() < dt * 14) sparks.emit(r.x + (Math.random() - 0.5), r.g.position.y + 0.3, r.z + (Math.random() - 0.5), 0, 0.9, 0, { color: 0xffc060, power: 1.6, size: 0.09, life: 1.6 });
        if (Math.hypot(p.x - r.x, p.z - r.z) < 1.6) { r.got = true; found++; r.g.visible = false; sparks.burst(new THREE.Vector3(r.x, r.g.position.y + 1.3, r.z), 90, 5, { color: 0xffc060, power: 2.4, size: 0.18, life: 1.3 }); G.sound('chime', found); G.save.shards += 30; G.toast(found < 5 ? `Relic ${found} of 5. +30 Shards` : 'All five relics found. Return through the gate.'); if (found === 5) { G.finish('veladara', 150); G.goal('Return to The Core', () => 'Walk through the gate'); } } }
      const d = Math.hypot(p.x, p.z - 52); if (d > 5) armed = true; if (armed && d < 1.4) return G.gate('core');
    },
    dispose() { dispose(root); }
  };
}
