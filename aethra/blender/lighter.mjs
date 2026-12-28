// Adds a lighter version of each mesh to a packed model: the same points, fewer triangles, appended to the index.
// `full` in the primitive's extras is where the full version ends. Usage: node lighter.mjs <metres of allowed error> <file.js> [mesh name filter]
// needs: @gltf-transform/core, @gltf-transform/extensions, meshoptimizer
import fs from 'fs'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready; S.useExperimentalFeatures = true;
const [err, file, only = '.'] = process.argv.slice(2), src = fs.readFileSync(file, 'utf8'), m = src.match(/^([\s\S]*?=")([^"]+)(";?\s*)$/), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(new Uint8Array(Buffer.from(m[2], 'base64'))), seen = new Set(); let a = 0, b = 0;
for (const node of doc.getRoot().listNodes()) {
  if (!node.getMesh() || !new RegExp(only).test(node.getMesh().getName() + ' ' + node.getName())) continue; const scale = Math.max(...node.getWorldScale());
  for (const p of node.getMesh().listPrimitives()) {
    if (seen.has(p) || p.getExtras().full) continue; seen.add(p); const pos = new Float32Array(p.getAttribute('POSITION').getArray()), n = pos.length / 3, N = p.getAttribute('NORMAL')?.getArray(), U = p.getAttribute('TEXCOORD_0')?.getArray();
    const ix = p.getIndices() ? Uint32Array.from(p.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i), at = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) { if (N) at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], i * 5); if (U) at.set([U[i * 2], U[i * 2 + 1]], i * 5 + 3); }
    const [lite] = S.simplifyWithAttributes(ix, pos, 3, at, 5, [0.3, 0.3, 0.3, 0.3, 0.3], null, 0, err / scale / S.getScale(pos, 3), []); if (ix.length < 900 || lite.length > ix.length * 0.75) continue;
    const all = new (n > 65535 ? Uint32Array : Uint16Array)(ix.length + lite.length); all.set(ix); all.set(lite, ix.length); a += ix.length / 3; b += lite.length / 3;
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(all).setBuffer(doc.getRoot().listBuffers()[0])); p.setExtras({ ...p.getExtras(), full: ix.length, off: +err });
  }
}
for (const x of doc.getRoot().listAccessors()) if (x.listParents().every(q => q.propertyType === 'Root')) x.dispose();
const out = m[1] + Buffer.from(await io.writeBinary(doc)).toString('base64') + m[3]; fs.writeFileSync(file, out); console.log(file, `${a} -> ${b} triangles, file ${(src.length / 1e6).toFixed(2)} -> ${(out.length / 1e6).toFixed(2)} MB`);
