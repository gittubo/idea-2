"""Oblivion's land: a crater with a flat arena and a moat, worn walls, four volcanoes and the lava that runs down into the basin.
Run: blender -b -P volcano.py -- <blend folder> <output folder>
Writes volcano.blend, volcano.glb (the land beyond the basin), basin.bin (heights in the basin) and volcano.png."""
import bpy, sys, os, time
import numpy as np
from math import radians
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from land import *
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); T0 = time.time()
N, HALF, NEAR = 512, 560.0, 176.0; dx = 2 * HALF / (N - 1); idx = np.arange(N * N).reshape(N, N)  # game axes: x right, z towards the gate
ax = np.linspace(-HALF, HALF, N); X, Z = np.meshgrid(ax, ax); rad, ang = np.hypot(X, Z), np.arctan2(X, Z)
CONES = ((-140, -350, 315, 300), (330, -190, 175, 215), (-370, 150, 120, 210), (190, 380, 130, 220))  # x, z, height, foot radius

# ---------- first shape: crater wall, broken plain, volcanoes ----------
big, mid, fin = fbm(N, 5, 4, 11), fbm(N, 14, 4, 21), fbm(N, 40, 4, 31); wob = (fbm(N, 9, 4, 41) - 0.5) * 34
toward = lambda x, z, w: np.exp(-(np.angle(np.exp(1j * (ang - np.arctan2(x, z)))) / w) ** 2); top = (15 + 40 * sm(0.36, 0.68, fbm(N, 7, 3, 51))) * (1 - 0.72 * toward(-140, -350, 0.42)) * (1 - 0.6 * toward(330, -190, 0.3));  # lower where the volcanoes stand behind it
r = rad + wob; wall = top * (0.42 * sm(90, 102, r) + 0.58 * sm(108, 132, r)) * (1 - 0.55 * sm(140, 230, r))
h = wall + sm(120, 220, rad) * (np.abs(mid - 0.5) * 30 + (big - 0.45) * 46) + (fin - 0.5) * 7 * sm(88, 110, rad)
for x, z, H, R in CONES: d = np.hypot(X - x, Z - z) * (1 + (mid - 0.5) * 0.35); h += H * np.clip(1 - d / R, 0, 1) ** 1.75
fixed = (rad < 88) | (abs(X) >= HALF) | (abs(Z) >= HALF); h = np.where(rad < 88, 0, np.maximum(h, 0.2)); h, A_ = erode(h, np.zeros_like(h), fixed, dx, 14, cut=0.011, rest=3.2); flow = np.log2(A_.reshape(N, N)); print('ERODED', round(time.time() - T0), 's, highest', h.max(), flush=True)
for x, z, H, R in CONES: d = np.hypot(X - x, Z - z) * (1 + (mid - 0.5) * 0.5); lip = H * (1 - 26 / R) ** 1.75; h = np.where(d < 34, np.minimum(h, lip - (1 - np.minimum(d / 26, 1.0) ** 2) * 20 + np.clip(d - 26, 0, 9)), h)  # a bowl at each summit

# ---------- the same land four times sharper, with the arena, the moat and the lava streams cut in ----------
S = 2048; px = 2 * HALF / S; k = np.linspace(-HALF, HALF, S); x2, z2 = np.meshgrid(k, k); r2, a2 = np.hypot(x2, z2), np.arctan2(x2, z2); B = up(h, S); fl = up(flow, S)
n0, n1, n2, n3 = fbm(S, 9, 4, 400), fbm(S, 60, 5, 200, 0.6), fbm(S, 230, 4, 300, 0.65), fbm(S, 26, 3, 500)
at = lambda f, x, z: f[np.clip(((np.asarray(z) + HALF) / px).astype(int), 0, S - 1), np.clip(((np.asarray(x) + HALF) / px).astype(int), 0, S - 1)]
floor = (n1 - 0.5) * 1.7 * sm(4, 30, r2) + (n3 - 0.5) * 1.1 * sm(20, 45, r2); mr = 57.5 + (n3 - 0.5) * 11; mw = 8.6 + (n0 - 0.5) * 6 + (n1 - 0.5) * 5; pit = sm(1, 0.35, np.abs(r2 - mr) / mw)
for b in (0.95, -1.25, 2.55): off = np.abs((a2 - b + np.pi) % (2 * np.pi) - np.pi) * r2 + (n1 - 0.5) * 7; pit *= sm(2.6, 7.5, off)  # three rock bridges
floor += sm(66, 88, r2) * (1.2 + 5 * n1) - pit * 5.6; mixr = sm(80, 92, r2); crag = 1 - np.abs(2 * fbm(S, 34, 4, 600, 0.55) - 1); B = B + ((crag - 0.62) * 15 + (n1 - 0.5) * 7) * sm(96, 122, r2) * sm(1, 9, B)  # broken edges
B = floor * (1 - mixr) + np.maximum(B + 1.2 + 5 * n1 * (1 - sm(90, 150, r2)), 0.6) * mixr
STREAMS = [((-140, -350), (-128, -300), (-96, -232), (-78, -176), (-44, -134), (-36, -100), (-26, -58)), ((330, -190), (278, -160), (206, -128), (150, -62), (112, -52), (86, -36), (50, -24))]
def spline(p, step=0.5):
    p = np.array(p, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]): t = np.linspace(0, 1, max(2, int(np.hypot(*(c - b)) / step)), endpoint=False)[:, None]; o.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack(o)
near = np.full((S, S), 99.0); level = np.zeros((S, S)); width = np.ones((S, S)); rng = np.random.default_rng(3)
def stamp(P, y, w, reach):  # distance to a stream, and the height of the stream at its nearest point
    m = int(reach / px) + 1
    for (x, z), yy, ww in zip(P, y, w):
        i, j = int((z + HALF) / px), int((x + HALF) / px); s = np.s_[max(i - m, 0):i + m + 1, max(j - m, 0):j + m + 1]; d = np.hypot(x2[s] - x, z2[s] - z); c = d < near[s]; near[s][c] = d[c]; level[s][c] = yy; width[s][c] = ww
for p in STREAMS:
    P = spline(p); t = np.arange(len(P)) * 0.5; P = P + np.stack([np.interp(t, t[::18], rng.normal(0, 1, len(t[::18]))), np.interp(t, t[::18], rng.normal(0, 1, len(t[::18])))], -1) * np.minimum(1, t[::-1, None] / 40) * 1.6
    y = np.minimum.accumulate(at(blur(B, 3), P[:, 0], P[:, 1])); R = np.hypot(P[:, 0], P[:, 1]); y = np.where(R < 92, np.minimum(y, np.interp(R, [66, 92], [-4.6, 2.5])), y); y = np.convolve(np.pad(y, 9, 'edge'), np.ones(19) / 19, 'valid'); y = np.minimum.accumulate(y); stamp(P, y, 2.6 + 1.9 * np.interp(t, [0, t[-1]], [0.2, 1]) + 0.5 * np.sin(t * 0.13), 26)
bank = near + (n1 - 0.5) * 5; cut = sm(17, 3.2, bank); B = np.minimum(B, B * (1 - cut) + (level + sm(3.0, 5.5, near) * 1.3) * cut); main = sm(1.15, 0.55, (near + (n2 - 0.5) * 2.4) / width)
near = np.full((S, S), 99.0); sB = blur(B, 2); gz, gx = np.gradient(sB, px)
for x, z, H, R in CONES:  # thin rivulets that find their own way down each volcano
    for i in range(9 if H > 200 else 5):
        a = rng.uniform(0, 6.3); p = np.array([x + np.sin(a) * 30, z + np.cos(a) * 30]); P = []; v = np.array([np.sin(a), np.cos(a)])
        for _ in range(int(rng.uniform(0.25, 0.75) * R / 0.8)):
            g = -np.array([at(gx, *p), at(gz, *p)]); v = v * 0.8 + g / (np.hypot(*g) + 1e-3) * 0.2 + rng.normal(0, 0.05, 2); v /= np.hypot(*v); p = p + v * 0.8; P.append(p)
            if max(abs(p)) > HALF - 8 or np.hypot(*p) < 200: break
        w = np.linspace(1.7, 0.6, len(P)); stamp(P, w * 0, w, 5)
thin = sm(1.2, 0.5, (near + (n2 - 0.5) * 1.6) / width) * (np.where(near < 90, 1, 0)); pool = sum(sm(17, 9, np.hypot(x2 - x, z2 - z) + (n1 - 0.5) * 9) for x, z, H, R in CONES)

# ---------- picture, fine relief and glow ----------
gz, gx = np.gradient(blur(B, 2), px); slope = np.hypot(gx, gz); rocky = sm(0.5, 0.95, slope + (n1 - 0.5) * 0.6); bed = B * 0.085 + n0 * 7 + n3 * 2.2 + n1 * 1.3; layer = 0.5 + (np.interp(bed % 1, [0, 0.1, 0.55, 0.65, 1], [0.1, 0.95, 1, 0.3, 0.1]) - 0.5) * sm(0.35, 0.62, n3 * 0.6 + n0 * 0.4); ridg = 1 - np.abs(2 * n2 - 1); lava = np.clip(np.maximum(np.maximum(main, thin * 0.8), pool), 0, 1)
D = (n1 - 0.5) * 2.4 + (ridg - 0.6) * 2.6 * (0.4 + 0.6 * rocky) + layer * 1.5 * rocky + (n2 - 0.5) * 0.8; D *= 1 - lava; dz, dxg = np.gradient(D, px); nrm = np.dstack([-dxg, dz, np.ones_like(D)]); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
c = lambda *v: np.array(v, float) / 255; one = np.ones((S, S, 3)); peak = np.clip(sum(np.clip(1 - np.hypot(x2 - x, z2 - z) / (R * 0.62), 0, 1) for x, z, H, R in CONES), 0, 1)
col = mixc(one * c(74, 69, 66), c(104, 96, 90), sm(0.42, 0.66, n0)); col = mixc(col, c(50, 46, 46), sm(0.52, 0.7, n1) * 0.7); rk = mixc(one * c(66, 61, 60), c(98, 88, 82), layer * 0.6); rk = mixc(rk, c(112, 66, 48), sm(0.56, 0.76, n3) * 0.55); col = mixc(col, rk, rocky)
col = mixc(col, c(116, 62, 44), sm(0.15, 0.75, peak + (n1 - 0.5) * 0.5) * 0.55); col = mixc(col, c(158, 146, 134), sm(0.52, 0.66, n0 * 0.6 + n1 * 0.4) * (1 - rocky) * 0.5); col = mixc(col, c(170, 150, 84), sm(0.6, 0.8, n2 * 0.5 + n3 * 0.5) * sm(0.8, 0.97, peak) * 0.7)
col = mixc(col, c(30, 26, 26), np.clip(sm(0, 1, cut) * 0.75 + sm(4, 1.5, near) * 0.7, 0, 0.85)); occ = np.clip(1 + (B - blur(B, 10)) * 0.03, 0.4, 1.15) * np.clip(1 + (D - blur(D, 3)) * 0.13, 0.6, 1.2); col = np.clip(col * (0.76 + 0.48 * n2)[..., None] * occ[..., None], 0, 1)
crust = sm(0.50, 0.60, n2 * 0.65 + n1 * 0.35 + (1 - lava) * 0.16); heat = lava * (1 - crust * 0.93); halo = np.clip(blur(lava, 7) * 0.5, 0, 0.2) * (1 - lava); g = heat; glow = np.dstack([np.clip(g * 1.25 + halo, 0, 1), np.clip(g ** 1.6 * 0.5 + halo * 0.18, 0, 1), np.clip(g ** 3 * 0.12, 0, 1)]); col = mixc(col, c(24, 18, 18), lava)
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; IC, IN, IG = image('volcano_color', col), image('volcano_normal', nrm * 0.5 + 0.5, True), image('volcano_glow', glow)

# heights in the basin, for the ground that the game walks on: centimetres above -30 m
q = np.linspace(-NEAR, NEAR, 321); ip = (q + HALF) / (2 * HALF) * (S - 1); i = ip.astype(int); f = ip - i; a = B[i][:, i] * (1 - f) + B[i][:, i + 1] * f; b = B[i + 1][:, i] * (1 - f) + B[i + 1][:, i + 1] * f; basin = a * (1 - f[:, None]) + b * f[:, None]; np.clip((basin + 30) * 100, 0, 65535).astype('<u2').tofile(f'{OUT}/basin.bin')

# ---------- the mesh ----------
m = bpy.data.materials.new('Volcano'); m.use_nodes = True; t = m.node_tree; pr = t.nodes['Principled BSDF']; pr.inputs['Roughness'].default_value = 0.93; pr.inputs['Emission Strength'].default_value = 1
for im, to in ((IC, 'Base Color'), (IG, 'Emission Color'), (IN, 'Normal')):
    a = t.nodes.new('ShaderNodeTexImage'); a.image = im; o = a.outputs[0]
    if to == 'Normal': n = t.nodes.new('ShaderNodeNormalMap'); t.links.new(o, n.inputs['Color']); o = n.outputs[0]
    t.links.new(o, pr.inputs[to])
def sheet(name, xs, H, keep):
    n = len(xs); xx, zz = np.meshgrid(xs, xs); g = np.arange(n * n).reshape(n, n); f = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1)[keep]; v = np.stack([xx, -zz, H], -1).reshape(-1, 3); me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], f.reshape(-1, 4).tolist()); li = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', li); uv = me.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', ((v[li, :2] + HALF) / (2 * HALF)).astype(np.float32).ravel()); me.materials.append(m); me.shade_smooth(); ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); return ob
mm = np.maximum(abs(X), abs(Z)); H = B[np.ix_(*[np.round((ax + HALF) / (2 * HALF) * (S - 1)).astype(int)] * 2)]; cen = np.maximum(abs(X[:-1, :-1] + dx / 2), abs(Z[:-1, :-1] + dx / 2)); ob = sheet('Volcano', ax, np.where(mm < NEAR + 1.5, H - 2, H), (cen > NEAR - 6) & (rad[:-1, :-1] < 560)); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
d = ob.modifiers.new('Decimate', 'DECIMATE'); d.ratio = min(1, 80000 / (2 * len(ob.data.polygons))); bpy.ops.object.modifier_apply(modifier='Decimate'); ob.data.shade_smooth(); print('TRIS', sum(len(p.vertices) - 2 for p in ob.data.polygons), flush=True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/volcano.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=84)
sheet('Basin (the game makes this part itself)', q, basin, np.ones((320, 320), bool)); lv = bpy.data.meshes.new('Lava'); lv.from_pydata([(-90, -90, -2.6), (90, -90, -2.6), (90, 90, -2.6), (-90, 90, -2.6)], [], [(0, 1, 2, 3)]); lo = bpy.data.objects.new('Lava', lv); scene.collection.objects.link(lo); lm = bpy.data.materials.new('Lava'); lm.use_nodes = True; p = lm.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (0.02, 0.01, 0.01, 1); p.inputs['Emission Color'].default_value = (1, 0.16, 0.02, 1); p.inputs['Emission Strength'].default_value = 5; lv.materials.append(lm)
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); scene.collection.objects.link(cam); scene.camera = cam; cam.data.lens = 22; cam.data.clip_end = 3000; cam.location = (20, -78, 26); cam.rotation_euler = (radians(86), 0, radians(8))
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 3; sun.data.color = (1, 0.72, 0.5); sun.rotation_euler = (radians(60), 0, radians(-60)); scene.collection.objects.link(sun); w = bpy.data.worlds.new('Sky'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.24, 0.2, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
scene.render.engine = 'CYCLES'; scene.cycles.samples = 16; scene.cycles.use_denoising = True; scene.render.resolution_x, scene.render.resolution_y = 1400, 640; scene.view_settings.view_transform = 'AgX'; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/volcano.blend', compress=True); scene.render.filepath = f'{OUT}/volcano.png'; bpy.ops.render.render(write_still=True); print('DONE', round(time.time() - T0), flush=True)
