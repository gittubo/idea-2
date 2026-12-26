"""Veladara's mountains: land is pushed up around a flat valley while simulated rivers cut it down.
Run: blender -b -P mountains.py -- <blend folder> <output folder>
Writes mountains.blend, mountains.glb (the far ring), valley.bin (heights near the valley) and mountains.png."""
import bpy, sys, os, time
import numpy as np
from math import radians
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from land import *
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); rng = np.random.default_rng(7)
N, HALF, TOP = 512, 700.0, 235.0; dx = 2 * HALF / (N - 1); T0 = time.time(); idx = np.arange(N * N).reshape(N, N)

ax = np.linspace(-HALF, HALF, N); X, Z = np.meshgrid(ax, ax); rad = np.hypot(X, Z); wob = (fbm(N, 7, 4, 50) - 0.5) * 110
lift = sm(176, 480, rad + wob * sm(150, 260, rad)) ** 1.15 * (0.10 + 2.6 * fbm(N, 6, 3, 80) ** 2.2 + 0.5 * fbm(N, 16, 3, 90)); fixed = (rad + wob * 0.35 < 172) | (X <= -HALF) | (X >= HALF) | (Z <= -HALF) | (Z >= HALF); lift[fixed] = 0
h = (fbm(N, 24, 5, 10) * 7 + lift * 6); h[fixed] = 0; h, A_ = erode(h, lift, fixed, dx, 46)
print('ERODED', round(time.time() - T0), 's, highest', h.max(), flush=True)
h *= TOP / np.percentile(h, 99.9); h = np.where(h > TOP, TOP + (h - TOP) * 0.4, h); flow = np.log2(A_.reshape(N, N)); h = 0.75 * h + 0.25 * blur(h, 1); h[rad < 165] = 0

# ---------- picture and fine relief, twice as sharp as the shape ----------
S = 2048; px = 2 * HALF / S; B = up(h, S); B = np.maximum(B, 0); gz, gx = np.gradient(blur(B, 2), px); slope = np.hypot(gx, gz); fl = up(flow, S); x2, z2 = np.meshgrid(np.linspace(-HALF, HALF, S), np.linspace(-HALF, HALF, S)); r2 = np.hypot(x2, z2)
n1, n2, n3 = fbm(S, 40, 5, 200, 0.6), fbm(S, 180, 4, 300, 0.65), fbm(S, 9, 4, 400); rocky = sm(0.55, 0.88, slope + (n1 - 0.5) * 0.7 + (n3 - 0.5) * 0.35); bed = B * 0.045 + x2 * 0.006 + z2 * 0.003 + n3 * 5 + n1 * 1.6  # tilted layers of rock
layer = np.interp((bed % 1), [0, 0.12, 0.5, 0.62, 1], [0.15, 0.9, 1.0, 0.35, 0.15]); lay2 = np.sin(bed * 17) * 0.5 + 0.5; ridg = 1 - np.abs(2 * n2 - 1)
D = (n1 - 0.5) * 3.2 + (ridg - 0.6) * 3.4 * rocky + layer * 1.5 * rocky * n3 * 1.6 + lay2 * 0.12 * rocky + (n2 - 0.5) * 0.9; D *= sm(0, 14, B); dz, dxg = np.gradient(D, px)
nrm = np.dstack([-dxg, dz, np.ones_like(D)]); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
c = lambda *v: np.array(v, float) / 255; g1 = mixc(np.broadcast_to(c(74, 84, 44), (S, S, 3)), c(112, 108, 62), sm(0.35, 0.7, n3)); g1 = mixc(g1, c(52, 66, 36), sm(0.55, 0.72, n1) * 0.7)
rk = mixc(np.broadcast_to(c(104, 100, 95), (S, S, 3)), c(142, 134, 122), layer * 0.4); rk = mixc(rk, c(86, 84, 84), sm(0.5, 0.75, n3) * 0.6); rk = mixc(rk, c(128, 108, 86), sm(0.62, 0.8, n1) * 0.35); rk *= (0.72 + 0.5 * n2 + 0.05 * lay2)[..., None]
scree = c(126, 120, 110) * (0.8 + 0.4 * n2)[..., None]; col = mixc(g1 * (0.75 + 0.5 * n2)[..., None], scree, sm(105, 165, B + (n1 - 0.5) * 70)); col = mixc(col, scree * 0.95, sm(5.2, 8.5, fl) * sm(20, 60, B) * 0.75); col = mixc(col, rk, rocky)
snow = sm(112, 150, B + (n1 - 0.5) * 60 + (n3 - 0.5) * 40) * (1 - sm(0.72, 1.12, slope + (n2 - 0.5) * 0.5 - sm(190, 250, B) * 0.25)); col = mixc(col, c(236, 240, 246), snow)
occ = np.clip(1 + (B - blur(B, 14)) * 0.018, 0.45, 1.12) * np.clip(1 + (D - blur(D, 3)) * 0.10, 0.65, 1.15); col = np.clip(col * mixc(occ[..., None] * np.ones(3), np.ones(3), snow * 0.6), 0, 1)
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; IC, IN = image('mountains_color', col), image('mountains_normal', nrm * 0.5 + 0.5, True)

# heights near the valley: a square of 16-bit numbers that the game's own ground follows
k = np.linspace(-460, 460, 341); ip = lambda q: (q + HALF) / dx; i = ip(k).astype(int); f = ip(k) - i; a = h[i][:, i] * (1 - f) + h[i][:, i + 1] * f; b = h[i + 1][:, i] * (1 - f) + h[i + 1][:, i + 1] * f; near = a * (1 - f[:, None]) + b * f[:, None]
np.clip(near * 100, 0, 65535).astype('<u2').tofile(f'{OUT}/valley.bin')

# ---------- the mesh ----------
skirt = np.where(np.maximum(abs(X), abs(Z)) < 259, h - 2.5, h); v = np.stack([X, -Z, skirt], -1).reshape(-1, 3); q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1); cen = np.maximum(abs(X[:-1, :-1] + dx / 2), abs(Z[:-1, :-1] + dx / 2)); q = q[(cen > 251) & (rad[:-1, :-1] < 700)].reshape(-1, 4)
me = bpy.data.meshes.new('Mountains'); me.from_pydata(v.tolist(), [], q.tolist()); me.update(); uv = me.uv_layers.new(name='UVMap'); li = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', li); uv.data.foreach_set('uv', np.stack([(v[li, 0] + HALF) / (2 * HALF), (v[li, 1] + HALF) / (2 * HALF)], -1).astype(np.float32).ravel())
ob = bpy.data.objects.new('Mountains', me); scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True); m = bpy.data.materials.new('Mountains'); m.use_nodes = True; t = m.node_tree; pr = t.nodes['Principled BSDF']; pr.inputs['Roughness'].default_value = 0.92
a = t.nodes.new('ShaderNodeTexImage'); a.image = IC; t.links.new(a.outputs[0], pr.inputs['Base Color']); a = t.nodes.new('ShaderNodeTexImage'); a.image = IN; n = t.nodes.new('ShaderNodeNormalMap'); t.links.new(a.outputs[0], n.inputs['Color']); t.links.new(n.outputs[0], pr.inputs['Normal']); me.materials.append(m)
d = ob.modifiers.new('Decimate', 'DECIMATE'); d.ratio = min(1, 100000 / (2 * len(me.polygons))); bpy.ops.object.modifier_apply(modifier='Decimate'); bpy.ops.object.shade_smooth(); print('TRIS', sum(len(p.vertices) - 2 for p in ob.data.polygons), flush=True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/mountains.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=86)
w_ = np.abs(k) < 262; kk, zz = np.meshgrid(k[w_], k[w_]); nk = int(w_.sum()); g = np.arange(nk * nk).reshape(nk, nk); vv = np.stack([kk, -zz, near[w_][:, w_]], -1).reshape(-1, 3); fl_ = bpy.data.meshes.new('Valley (the game makes this part itself)'); fl_.from_pydata(vv.tolist(), [], np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4).tolist()); uv = fl_.uv_layers.new(name='UVMap'); li = np.empty(len(fl_.loops), int); fl_.loops.foreach_get('vertex_index', li)
uv.data.foreach_set('uv', ((vv[li, :2] + HALF) / (2 * HALF)).astype(np.float32).ravel()); fl_.materials.append(m); fl_.shade_smooth(); scene.collection.objects.link(bpy.data.objects.new('Valley', fl_))
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); scene.collection.objects.link(cam); scene.camera = cam; cam.data.lens = 26; cam.data.clip_end = 3000; cam.location = (0, -60, 9); cam.rotation_euler = (radians(97), 0, 0)
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 4; sun.data.color = (1, 0.92, 0.8); sun.rotation_euler = (radians(52), 0, radians(-50)); scene.collection.objects.link(sun); w = bpy.data.worlds.new('Sky'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.42, 0.72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
scene.render.engine = 'CYCLES'; scene.cycles.samples = 16; scene.cycles.use_denoising = True; scene.render.resolution_x, scene.render.resolution_y = 1400, 560; scene.view_settings.view_transform = 'AgX'; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/mountains.blend', compress=True); scene.render.filepath = f'{OUT}/mountains.png'; bpy.ops.render.render(write_still=True); print('DONE', round(time.time() - T0), flush=True)
