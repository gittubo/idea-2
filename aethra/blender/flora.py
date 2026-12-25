"""Pines and wildflowers for Veladara. A real fir branch and real flowers are modelled, photographed flat with
transparency, and those pictures are placed on light cards. Run: blender -b -P flora.py -- <blend folder> <output folder>"""
import bpy, sys, os, random
import numpy as np
from math import sin, cos, pi, tau, radians
from mathutils import Vector, Matrix, noise as mn
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); random.seed(3); U = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 24; S.cycles.use_denoising = False; S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'; S.cycles.max_bounces = 0
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; cam = bpy.data.objects.new('Shot', bpy.data.cameras.new('Shot')); cam.data.type = 'ORTHO'; S.collection.objects.link(cam); S.camera = cam

class Paint:  # triangles with their own colours, shown exactly as painted
    def __init__(s): s.v, s.f, s.c = [], [], []
    def tri(s, pts, col): o = len(s.v); s.v += pts; s.f.append(tuple(range(o, o + len(pts)))); s.c.append(col)
    def blade(s, a, b, w, col, n=Vector((0, -1, 0))): d = (b - a); k = d.cross(n).normalized() * w; m = a + d * 0.55; s.tri([a - k * 0.6, a + k * 0.6, m + k, b, m - k], col)
    def tube(s, a, b, r0, r1, col, n=Vector((0, -1, 0))): k = (b - a).cross(n).normalized(); s.tri([a - k * r0, a + k * r0, b + k * r1, b - k * r1], col)
    def shoot(s, name, size, center, res, look='FRONT'):
        me = bpy.data.meshes.new(name + ' model'); me.from_pydata([tuple(v) for v in s.v], [], s.f); at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); d = []
        for f, c in zip(s.f, s.c): d += [*c, 1] * len(f)
        at.data.foreach_set('color', d); ob = bpy.data.objects.new(name + ' model', me); S.collection.objects.link(ob); m = bpy.data.materials.new(name + ' model'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(a.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], o.inputs[0]); me.materials.append(m)
        others = [o for o in S.collection.objects if o.type == 'MESH' and o != ob and not o.hide_render]
        for o in others: o.hide_render = True
        img = photo(name, size, center, res); ob.hide_render = True
        for o in others: o.hide_render = False
        return img
def photo(name, size, center, res):
    cam.location = Vector(center) + Vector((0, -50, 0)); cam.rotation_euler = (pi / 2, 0, 0); cam.data.ortho_scale = max(size); cam.data.clip_end = 200; S.render.resolution_x, S.render.resolution_y = res; S.render.filepath = f'{OUT}/_{name}.png'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(S.render.filepath); a = np.empty(res[0] * res[1] * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); os.remove(S.render.filepath); return a.reshape(res[1], res[0], 4)  # bottom row first
def fill(a):  # spread leaf colour under the see-through part, so edges stay clean
    rgb, w = a[..., :3] * (a[..., 3:] > 0.35), (a[..., 3:] > 0.35).astype(np.float32); out, have = rgb.copy(), w > 0; c, q = rgb, w; H = a.shape[0]
    while min(c.shape[:2]) > 1:
        c = c[::2, ::2] + c[1::2, ::2] + c[::2, 1::2] + c[1::2, 1::2]; q = q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]; r = H // c.shape[0]; C = np.repeat(np.repeat(np.where(q > 0, c / np.maximum(q, 1e-6), 0), r, 0), r, 1); Qk = np.repeat(np.repeat(q > 0, r, 0), r, 1); out = np.where(have, out, C); have = have | Qk
    return np.dstack([out, a[..., 3]])
def image(name, a): im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True); im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(a.astype(np.float32).ravel()); im.pack(); return im
def material(name, im):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = 0.85; a = t.nodes.new('ShaderNodeTexImage'); a.image = im; t.links.new(a.outputs[0], p.inputs['Base Color']); g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = 0.4; t.links.new(a.outputs[1], g.inputs[0]); t.links.new(g.outputs[0], p.inputs['Alpha']); return m
def mesh(name, v, f, uv, nrm, mat, x=0):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', [c for q in f for i in q for c in uv[i]]); me.shade_smooth(); me.normals_split_custom_set_from_vertices([tuple(Vector(n).normalized()) for n in nrm]); me.materials.append(mat); ob = bpy.data.objects.new(name, me); ob.location.x = x; S.collection.objects.link(ob); print('TRIS', name, sum(len(q) - 2 for q in f), flush=True); return ob

# ---------- a fir branch, 1 m wide and 2 m long, growing up the picture ----------
P = Paint(); green = lambda k: (0.024 * k + U(0, 0.012), 0.052 * k + U(-0.008, 0.012), 0.019 * k + U(0, 0.006))
def twig(a, d, L, k, n):
    b = a + d * L; P.tube(a, b, 0.006, 0.003, (0.055, 0.032, 0.018)); side = Vector((d.z, 0, -d.x))
    for i in range(n):
        t = (i + U(0, 1)) / n; s = 1 if i % 2 else -1; q = a + d * L * t; nl = U(0.045, 0.07) * (1 - 0.35 * t); e = q + (side * s * U(0.55, 1.0) + d * U(0.5, 0.9)).normalized() * nl; q = q + Vector((0, U(-0.02, 0.02), 0)); P.blade(q, e, 0.0036, green(k * U(0.6, 1.25) * (0.75 + 0.55 * t)))
stem = lambda t: Vector((0.03 * sin(t * 5), 0, 0.02 + 1.95 * t))
for i in range(20): P.tube(stem(i / 20), stem((i + 1) / 20), 0.014 * (1 - i / 22), 0.014 * (1 - (i + 1) / 22), (0.06, 0.036, 0.02))
twig(stem(0.8), Vector((0, 0, 1)), 0.38, 1.3, 90)
for i in range(34):
    t = 0.05 + 0.90 * i / 34; s = 1 if i % 2 else -1; L = (0.47 * (1 - t) ** 0.62 * min(1, 0.45 + t * 3.2) + 0.05) * U(0.82, 1.08); d = Vector((s * U(0.72, 0.9), 0, U(0.45, 0.72))).normalized(); a = stem(t); twig(a, d, L, 1.0, int(30 + L * 150))
    for j in range(int(L * 6)): u = 0.3 + 0.6 * j / max(1, int(L * 6)); s2 = 1 if j % 2 else -1; e = (d + Vector((d.z, 0, -d.x)) * s2 * 0.8).normalized(); twig(a + d * L * u, e, L * 0.34 * (1 - u * 0.6), 1.25, 17)
branch = fill(P.shoot('branch', (1, 2), (0, 0, 1), (1024, 2048)))
bark = np.ones((1024, 1024, 4), np.float32); yy, xx = np.mgrid[0:1024, 0:1024] / 1024
b = np.array([[mn.fractal(Vector((x * 14, y * 3, 0)), 0.8, 2.1, 4) for x in np.linspace(0, 1, 128)] for y in np.linspace(0, 1, 128)]); b = np.repeat(np.repeat(b, 8, 0), 8, 1); b = np.clip(0.55 + b * 0.55, 0.12, 1.1); bark[..., :3] = b[..., None] * np.array([0.30, 0.245, 0.20])
atlas = np.zeros((2048, 2048, 4), np.float32); atlas[:, :1024] = branch; atlas[:1024, 1024:] = bark; atlas[1024:, 1024:] = bark; M = material('Pine', image('pine', atlas))

# ---------- the pine: 10 m tall ----------
def pine(seed, x):
    random.seed(seed); v, f, uv, nr = [], [], [], []; H = 10; ax = lambda z: Vector((0.10 * sin(z * 0.5 + seed), 0.10 * cos(z * 0.37 + seed), z))
    for i in range(7):
        t = i / 6; r = 0.19 * (1 - t) ** 0.9 + 0.012 + (0.10 if i == 0 else 0); z = -0.3 + t * H
        for j in range(8): a = j / 7 * tau; n = Vector((cos(a), sin(a), 0)); v.append(tuple(ax(z) + n * r)); uv.append((0.52 + 0.46 * j / 7, (0.02 + t * 3) % 0.96)); nr.append(n)
        if i: f += [((i - 1) * 8 + j, (i - 1) * 8 + j + 1, i * 8 + j + 1, i * 8 + j) for j in range(7)]
    n = 176; ga = 2.39996
    for i in range(n):
        t = (i / n) ** 0.88; z = 0.075 * H + t * 0.91 * H; L = (2.45 * (1 - t) ** 0.72 + 0.20) * U(0.50, 1.18) * (0.72 + 0.28 * min(1, t * 7)); a = i * ga + U(-0.25, 0.25); out = Vector((cos(a), sin(a), 0)); side = Vector((-sin(a), cos(a), 0)); rise = 0.62 * t + 0.02 + U(-0.12, 0.10) - 0.36 * (1 - t); W = L * 0.36 + 0.13; o = len(v); base = ax(z)
        for r in range(4):
            u = r / 3; sag = -0.30 * L * u * u * (1 - t) + 0.13 * L * u ** 3; c = base + out * L * u * 0.97 + Vector((0, 0, rise * L * u + sag))
            for s in (-1, 0, 1): v.append(tuple(c + side * s * W - Vector((0, 0, abs(s) * W * 0.62)))); uv.append((0.25 + s * 0.244, 0.006 + u * 0.986)); nr.append(out * (0.35 + 0.5 * u) + side * s * 0.35 + Vector((0, 0, 0.75)))
            if r: q = o + r * 3; f += [(q - 3, q - 2, q + 1, q), (q - 2, q - 1, q + 2, q + 1)]
    return mesh(f'pine{seed}', v, f, uv, nr, M, x)
pines = [pine(1, 0), pine(2, 6)]
# far away: photographs of the same trees on three crossed cards
for l in list(M.node_tree.links):
    if l.to_socket.name == 'Surface': M.node_tree.links.remove(l)
t = M.node_tree; tx = [n for n in t.nodes if n.type == 'TEX_IMAGE'][0]; em = t.nodes.new('ShaderNodeEmission'); tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); ge = t.nodes.new('ShaderNodeNewGeometry'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); mr = t.nodes.new('ShaderNodeMapRange'); mu = t.nodes.new('ShaderNodeVectorMath'); mu.operation = 'SCALE'; ob_ = t.nodes.new('ShaderNodeTexCoord'); sp2 = t.nodes.new('ShaderNodeVectorMath'); sp2.operation = 'LENGTH'; ml = t.nodes.new('ShaderNodeVectorMath'); ml.operation = 'MULTIPLY'; ml.inputs[1].default_value = (0.55, 0.55, 0); t.links.new(ob_.outputs['Object'], ml.inputs[0]); t.links.new(ml.outputs[0], sp2.inputs[0]); mr.inputs[1].default_value = 0; mr.inputs[2].default_value = 0.9; mr.inputs[3].default_value = 0.30; mr.inputs[4].default_value = 1.15  # darker towards the trunk
t.links.new(sp2.outputs['Value'], mr.inputs[0]); t.links.new(tx.outputs[0], mu.inputs[0]); t.links.new(mr.outputs[0], mu.inputs['Scale']); t.links.new(mu.outputs[0], em.inputs[0]); gt = [n for n in t.nodes if n.type == 'MATH'][0]; t.links.new(gt.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); mo = [n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'][0]; t.links.new(mx.outputs[0], mo.inputs[0]); S.cycles.transparent_max_bounces = 64
far = np.zeros((1024, 1024, 4), np.float32)
for i, p in enumerate(pines): far[:, i * 512:(i + 1) * 512] = photo(f'far{i}', (5.4, 10.8), (p.location.x, 0, 5.1), (512, 1024))
far = fill(far); F = material('Far pine', image('pine_far', far)); v, f, uv, nr = [], [], [], []
for k in range(3):
    a = k / 3 * pi; s = Vector((cos(a), sin(a), 0)); o = len(v); u0 = 0.5 * (k % 2)
    for z, w in ((-0.3, 0.0), (10.5, 1.0)):
        for e in (-1, 1): v.append(tuple(s * e * 2.7 + Vector((0, 0, z)))); uv.append((u0 + 0.25 + e * 0.25, w)); nr.append(s * e * 0.7 + Vector((0, 0, 0.5 + 0.4 * w)))
    f.append((o, o + 1, o + 3, o + 2))
farp = mesh('pinefar', v, f, uv, nr, F, 12); t.links.new([n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'][0].outputs[0], mo.inputs[0])

# ---------- wildflowers: daisies, lupins, poppies, a leafy shrub ----------
random.seed(9); tiles = []; leafg = lambda k=1: (0.050 * k * U(0.7, 1.3), 0.105 * k * U(0.75, 1.25), 0.022 * k * U(0.6, 1.4))
def grassy(P, n, h):
    for _ in range(n): a = Vector((U(-0.32, 0.32), U(-0.05, 0.05), 0)); b = a + Vector((U(-0.16, 0.16), 0, U(0.4, 1) * h)); P.blade(a, b, U(0.004, 0.008), leafg(U(0.6, 1.1)))
def head(P, c, r, n, col, mid, tilt):
    for ring in (0, 1):
        for i in range(n): a = (i + ring * 0.5) / n * tau; d = Vector((cos(a), 0, sin(a) * tilt)); P.blade(c + d * r * 0.2 + Vector((0, -0.01 - ring * 0.002, 0)), c + d * r + Vector((0, -0.01 - ring * 0.002, 0)), r * 0.17, tuple(x * U(0.8, 1.05) * (0.8 + 0.2 * ring) for x in col))
    P.tri([c + Vector((cos(i / 12 * tau) * r * 0.27, -0.02, sin(i / 12 * tau) * r * 0.27 * tilt)) for i in range(12)], mid)
P = Paint(); grassy(P, 80, 0.42)
for i in range(17): a = Vector((U(-0.25, 0.25), 0.02, 0)); b = a + Vector((U(-0.14, 0.14), 0, U(0.42, 0.88))); P.tube(a, b, 0.005, 0.004, leafg()); head(P, b, U(0.040, 0.058), 13, (0.56, 0.56, 0.52), (0.46, 0.25, 0.02), U(0.45, 0.95))
tiles.append(P.shoot('daisy', (1, 1), (0, 0, 0.5), (512, 512)))
P = Paint(); grassy(P, 60, 0.4)
for i in range(9):
    a = Vector((U(-0.25, 0.25), 0.02, 0)); b = a + Vector((U(-0.10, 0.10), 0, U(0.62, 0.95))); P.tube(a, b, 0.007, 0.004, leafg())
    for j in range(46): t = 0.42 + 0.58 * j / 46; q = a.lerp(b, t); w = 0.050 * (1 - ((t - 0.42) / 0.58) ** 1.6) + 0.007; an = U(0, tau); e = q + Vector((cos(an) * w, -0.02 * U(0, 1), abs(sin(an)) * w * 0.7)); k = U(0.65, 1.2); P.blade(q, e, 0.013, (0.13 * k, 0.07 * k, 0.33 * k) if U(0, 1) < 0.8 else (0.30 * k, 0.17 * k, 0.38 * k))
    for j in range(9): an = j / 9 * tau; q = a.lerp(b, U(0.1, 0.35)); P.blade(q, q + Vector((cos(an) * 0.11, -0.01, sin(an) * 0.05 + 0.03)), 0.011, leafg(0.9))
tiles.append(P.shoot('lupin', (1, 1), (0, 0, 0.5), (512, 512)))
P = Paint(); grassy(P, 90, 0.5)
for i in range(11): a = Vector((U(-0.27, 0.27), 0.02, 0)); b = a + Vector((U(-0.14, 0.14), 0, U(0.45, 0.85))); P.tube(a, b, 0.005, 0.004, leafg()); [P.tri([b + Vector((cos(q) * r * w, -0.01 - k * 0.002, sin(q) * r * 0.72 + r * 0.25)) for q in np.linspace(0, tau, 11)[:-1] for w in [U(0.85, 1.1)]], (0.40 * s, 0.030 * s, 0.014 * s)) for k, (r, s) in enumerate(((0.056, 0.7), (0.046, 1.0), (0.030, 1.25)))]; P.tri([b + Vector((cos(q) * 0.011, -0.03, sin(q) * 0.011 + 0.014)) for q in np.linspace(0, tau, 9)[:-1]], (0.02, 0.015, 0.015))
tiles.append(P.shoot('poppy', (1, 1), (0, 0, 0.5), (512, 512)))
P = Paint()
for i in range(26):
    a = Vector((U(-0.05, 0.05), 0.05, 0)); an = U(0.25, pi - 0.25); b = a + Vector((cos(an) * 0.42, 0, sin(an) * U(0.55, 0.92))); P.tube(a, b, 0.008, 0.003, (0.07, 0.045, 0.028))
    for j in range(34): q = a.lerp(b, U(0.25, 1.02)); q2 = U(0, tau); d = Vector((cos(q2), 0, sin(q2) * 0.9 + 0.25)).normalized(); q = q + Vector((0, -U(0, 0.1), 0)); P.blade(q, q + d * U(0.045, 0.075), U(0.014, 0.021), leafg(U(0.45, 1.25)))
tiles.append(P.shoot('shrub', (1, 1), (0, 0, 0.5), (512, 512)))
at = np.zeros((1024, 1024, 4), np.float32)
for i, q in enumerate(tiles): at[512 * (i // 2):512 * (i // 2 + 1), 512 * (i % 2):512 * (i % 2 + 1)] = fill(q)
W = material('Flowers', image('flowers', at)); fl = []
for i, name in enumerate(('daisy', 'lupin', 'poppy', 'shrub')):
    v, f, uv, nr = [], [], [], []; w, h, cards = (0.75, 1.25, 4) if name == 'shrub' else (0.36, 0.62, 3)
    for k in range(cards):
        a = k / cards * pi + 0.3; s = Vector((cos(a), sin(a), 0)); o = len(v); off = Vector((-sin(a), cos(a), 0)) * U(-0.06, 0.06)
        for z in (0, 1):
            for e in (-1, 1): v.append(tuple(s * e * w + off + Vector((0, 0, z * h - 0.03)))); uv.append((0.5 * (i % 2) + 0.25 + e * 0.247, 0.5 * (i // 2) + 0.004 + z * 0.49)); nr.append((0, 0, 1))
        f.append((o, o + 1, o + 3, o + 2))
    fl.append(mesh(name, v, f, uv, nr, W, 18 + i * 2))
for o in S.collection.objects:
    if o.hide_render and o.type == 'MESH': o.hide_set(True)
def export(name, obs):
    bpy.ops.object.select_all(action='DESELECT'); keep = [o.location.x for o in obs]
    for o in obs: o.select_set(True); o.location.x = 0
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88)
    for o, x in zip(obs, keep): o.location.x = x
export('flora', [*pines, farp, *fl])
# a daylight picture of everything
S.render.film_transparent = False; S.cycles.max_bounces = 4; S.cycles.samples = 24; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; cam.data.type = 'PERSP'; cam.data.lens = 42; cam.location = (11, -24, 3.6); cam.rotation_euler = (radians(92.5), 0, 0); sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 4.5; sun.rotation_euler = (radians(50), 0, radians(35)); S.collection.objects.link(sun); w = bpy.data.worlds.new('Sky'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.6, 0.85, 1)
S.render.resolution_x, S.render.resolution_y = 1300, 640; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/flora.blend', compress=True); S.render.filepath = f'{OUT}/flora.png'; bpy.ops.render.render(write_still=True); print('DONE', flush=True)
