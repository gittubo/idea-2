// Stores a packed model's geometry as 16-bit differences, then deflates it. The game rebuilds an ordinary GLB (engine.js: unsqueeze).
// Positions keep 1/65535 of each mesh's size, directions and weights 1/4095. Usage: node squeeze.mjs [--try] <file.js>...
import fs from 'fs'; import zlib from 'zlib';
const dry = process.argv.includes('--try'), SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }; let A = 0, B = 0, C = 0;
for (const file of process.argv.slice(2).filter(a => a !== '--try')) {
  const src = fs.readFileSync(file, 'utf8'), m = src.match(/^([\s\S]*?=\s*")([^"]+)(";?\s*)$/), glb = m && Buffer.from(m[2], 'base64'); if (!glb || glb.readUInt32LE(0) !== 0x46546c67) { console.log(file, 'skipped'); continue; }
  const jl = glb.readUInt32LE(12), J = JSON.parse(glb.subarray(20, 20 + jl)), bin = 28 + jl, segs = [], streams = [], hole = Buffer.from(glb), done = new Set(), cover = [];
  const add = (i, bits) => {
    if (i == null || done.has(i)) return; done.add(i); const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = N[a.type], s = SIZE[a.componentType], f = a.componentType === 5126, st = v.byteStride || n * s, off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), lo = [], step = [];
    for (let c = 0; c < n; c++) {
      const o = Buffer.alloc(a.count * (f ? 2 : s)); let p = 0, mn = Infinity, mx = -Infinity; if (f) { for (let k = 0; k < a.count; k++) { const x = glb.readFloatLE(off + k * st + c * 4); mn = Math.min(mn, x); mx = Math.max(mx, x); } lo.push(mn); step.push((mx - mn) / (2 ** bits - 1) || 1); }
      const w = f ? 2 : s; for (let k = 0; k < a.count; k++) { const q = off + k * st + c * s, x = f ? Math.round((glb.readFloatLE(q) - mn) / step[c]) : glb.readUIntLE(q, s), z = 2 ** (w * 8); let d = (x - p + z) % z; d = d >= z / 2 ? (z - d) * 2 - 1 : d * 2; p = x; for (let b = 0; b < w; b++) o[b * a.count + k] = Math.floor(d / 256 ** b) & 255; hole.fill(0, q, q + s); }
      streams.push(o);
    }
    segs.push([off, st, a.count, n, f ? 0 : s, lo, step]);
  };
  for (const e of J.meshes || []) for (const p of e.primitives) { add(p.indices); for (const [k, i] of Object.entries(p.attributes)) add(i, /POSITION|TEXCOORD/.test(k) ? 16 : 12); for (const t of p.targets || []) for (const i of Object.values(t)) add(i, 14); }
  // the emptied GLB: runs of zeros cost nothing once deflated; pictures inside are already compressed
  const head = Buffer.from(JSON.stringify(segs)), h = Buffer.alloc(8); h.writeUInt32LE(0x315a5156, 0); h.writeUInt32LE(head.length, 4);
  const pack = Buffer.concat([h, zlib.deflateRawSync(Buffer.concat([head, ...streams, hole]), { level: 9 })]), out = m[1] + pack.toString('base64') + m[3];
  A += src.length; B += out.length; C++; if (!dry) fs.writeFileSync(file, out); if (process.argv.length < 14 || src.length - out.length > 4e5) console.log(file, (src.length / 1e6).toFixed(2), '->', (out.length / 1e6).toFixed(2), 'MB');
}
console.log(`${C} files, ${(A / 1e6).toFixed(1)} -> ${(B / 1e6).toFixed(1)} MB`);
