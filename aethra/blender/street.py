"""Velocity's streets: six street blocks, light versions of the shops, the grandstand, gantry, lamp, fence post, railway and train.
Run: blender -b -P street.py -- <blend folder> <output folder>. Needs the pictures from facades.py and shops.glb from shops.py in the output folder.
Every piece stands with its middle at the origin and its front facing -Y."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import *
from mathutils import Matrix
random.seed(31); W, D, H = 7.2, 6.5, 4.15; KINDS = ['coffee', 'wear', 'books', 'florist', 'arcade', 'shoes']; CAM = Vector((0, -9, 1.75))

# ---------- shops: photograph each full model from the street, then project the photo on a plain room, so it keeps its depth ----------
bpy.ops.import_scene.gltf(filepath=f'{OUT}/shops.glb'); full = {k: bpy.data.objects['shop_' + k] for k in KINDS}; m = full['coffee'].data.materials[0]; t = m.node_tree; em = t.nodes.new('ShaderNodeEmission'); t.links.new(next(n for n in t.nodes if n.type == 'TEX_IMAGE').outputs[0], em.inputs[0]); t.links.new(em.outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); S.collection.objects.link(cam); S.camera = cam; S.render.engine = 'CYCLES'; S.cycles.samples = 12; S.cycles.use_denoising = False; S.view_settings.view_transform = 'Standard'; S.render.image_settings.file_format = 'PNG'; cam.rotation_euler = (pi / 2, 0, 0); cam.data.sensor_width = 36; cam.data.sensor_fit = 'HORIZONTAL'
import numpy as np
AT = np.zeros((2048, 2048, 4), np.float32); AT[..., 3] = 1; IW, IH, SW, SH = 1024, 590, 682, 100
def shot(w, h):
    S.render.resolution_x, S.render.resolution_y = w, h; S.render.filepath = f'{OUT}/_shot.png'; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(S.render.filepath); a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); bpy.data.images.remove(i); return a.reshape(h, w, 4)
for i, k in enumerate(KINDS):
    for o in full.values(): o.hide_render = o is not full[k]
    c = cam.data; cam.location = CAM; c.type = 'PERSP'; c.lens = 36 * -CAM.y / W; c.shift_y = (H / 2 - CAM.z) / W; c.clip_start = -CAM.y + 0.16; c.clip_end = 100; a = shot(IW, IH); AT[(i // 2) * IH:(i // 2 + 1) * IH, (i % 2) * IW:(i % 2 + 1) * IW, :3] = a[..., :3]
    c.type = 'ORTHO'; c.ortho_scale = W; c.shift_y = 0; c.clip_start = 0.1; cam.location = (0, -3, H + 0.02 + 0.525); a = shot(SW, SH); y, x = 3 * IH + (i // 3) * SH, (i % 3) * SW; AT[y:y + SH, x:x + SW, :3] = a[..., :3]
os.remove(f'{OUT}/_shot.png'); img = bpy.data.images.new('rooms', 2048, 2048); img.pixels.foreach_set(AT.ravel()); img.pack(); [bpy.data.objects.remove(o) for o in full.values()]; print('SHOPS', flush=True)
RM = bpy.data.materials.new('rooms'); RM.use_nodes = True; t = RM.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = img; t.links.new(n.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); obs = []
for i, k in enumerate(KINDS):
    v, f, uv = [], [], []
    def uvp(p): s = -CAM.y / (p[1] - CAM.y); x, z = CAM.x + (p[0] - CAM.x) * s, CAM.z + (p[2] - CAM.z) * s; return ((i % 2 + min(.998, max(.002, x / W + 0.5))) * IW / 2048, (i // 2 + min(.998, max(.002, z / H))) * IH / 2048)
    def grid(o, a, b, na, nb):
        o, a, b = Vector(o), Vector(a), Vector(b)
        for p in range(na):
            for q in range(nb): c = [o + a * (p + x) / na + b * (q + y) / nb for x, y in ((0, 0), (1, 0), (1, 1), (0, 1))]; f.append(tuple(range(len(v), len(v) + 4))); v.extend(map(tuple, c)); uv.extend(map(uvp, c))
    grid((-W / 2, D, 0), (W, 0, 0), (0, 0, H), 1, 1); grid((-W / 2, 0, 0), (W, 0, 0), (0, D, 0), 1, 7); grid((-W / 2, D, H), (W, 0, 0), (0, -D, 0), 1, 7); grid((-W / 2, 0, 0), (0, D, 0), (0, 0, H), 7, 2); grid((W / 2, D, 0), (0, -D, 0), (0, 0, H), 7, 2)
    x, y = (i % 3) * SW / 2048, (3 * IH + (i // 3) * SH) / 2048; f.append(tuple(range(len(v), len(v) + 4))); v += [(-W / 2, -0.04, H + .02), (W / 2, -0.04, H + .02), (W / 2, -0.04, H + 1.07), (-W / 2, -0.04, H + 1.07)]; uv += [(x + a * SW / 2048, y + b * SH / 2048) for a, b in ((.002, .01), (.998, .01), (.998, .99), (.002, .99))]
    me = bpy.data.meshes.new('room_' + k); me.from_pydata(v, [], f); me.uv_layers.new(name='UVMap').data.foreach_set('uv', [c for q in uv for c in q]); me.materials.append(RM); o = bpy.data.objects.new('room_' + k, me); S.collection.objects.link(o); o.location = (i * 9 - 200, 0, 0); obs.append(o)

# ---------- street blocks ----------
def words(b, s, M, size, m):  # letters as flat shapes
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.align_x = cu.align_y = 'CENTER'; cu.resolution_u = 2; o = bpy.data.objects.new('t', cu); S.collection.objects.link(o); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    for p in me.polygons: b.face([tuple(M @ me.vertices[i].co) for i in p.vertices], [(0, 0)] * len(p.vertices), m)
FRONT = Matrix.Rotation(pi / 2, 4, 'X'); at = lambda x, y, z, r=0: Matrix.Translation((x, y, z)) @ Matrix.Rotation(r, 4, 'Z') @ FRONT
def blade(b, s, x, z, m, k=1.5):  # upright neon sign, read from both ways along the street
    h = len(s) * k * 1.12 + 0.8; b.box(x, -1.5, z, 0.36, 1.9, h, 'dark'); [b.box(x, -0.3, z + q * h, 0.12, 0.7, 0.12, 'metal') for q in (0.15, 0.85)]
    for e in (-1, 1):
        [words(b, c, at(x + e * 0.2, -1.5, z + h - 0.4 - (i + 0.5) * k * 1.12, e * pi / 2), k * 1.25, m) for i, c in enumerate(s)]; X = x + e * 0.19
        for q in ((-2.4, z + .1), (-0.62, z + .1)): b.box(X, q[0], q[1], 0.05, 0.05, h - .2, m)
        for q in (z + 0.08, z + h - 0.13): b.box(X, -1.5, q, 0.05, 1.8, 0.05, m)
def ground(b, d, awn=()):  # three shop bays; the game puts a shop in each
    b.wall((12, 0), (12, d), 0, 6, 'trim'); b.wall((12, d), (-12, d), 0, 6, 'trim'); b.wall((-12, d), (-12, 0), 0, 6, 'trim'); b.box(0, 3.6, 0, 24, 7.2, 0.12, 'trim'); b.box(0, 0.15, 5.32, 24, 0.9, 0.68, 'trim'); b.box(0, -0.1, 5.86, 24.3, 1.0, 0.18, 'trim'); b.box(0, -0.31, 5.34, 23.4, 0.05, 0.06, 'warm')
    for x in (-12, -4, 4, 12): q = max(-11.6, min(11.6, x)); b.box(q, 0.1, 0, 0.95, 1.0, 0.6, 'trim'); b.box(q, 0.12, 0.6, 0.78, 0.8, 4.4, 'trim'); b.box(q, 0.1, 5.0, 0.95, 1.0, 0.35, 'trim')
    for x in (-8, 0, 8):
        for q in (-3.55, 1.2, 2.55, 3.55): b.box(x + q, 0.34, 0.12, 0.09, 0.1, H, 'dark')
        b.box(x - 1.2, 0.34, 0.12, 4.8, 0.14, 0.42, 'dark'); b.box(x, 0.34, 2.87, W, 0.1, 0.08, 'dark')
        if x in awn:
            f = [(x - 3.5, 0.05, 4.2), (x - 3.5, -1.75, 3.45), (x + 3.5, -1.75, 3.45), (x + 3.5, 0.05, 4.2)]; b.face(f, [(0, 0), (0, 1), (1, 1), (1, 0)], 'awning'); b.face([(x - 3.5, -1.75, 3.15), (x + 3.5, -1.75, 3.15), (x + 3.5, -1.75, 3.45), (x - 3.5, -1.75, 3.45)], [(0, 0), (1, 0), (1, .2), (0, .2)], 'awning')
def cornice(b, p, z, k=1.0): b.ring(p, z - 0.9 * k, 0.4, 0.25); b.ring(p, z - 0.5 * k, 0.5, 0.7 * k); b.ring(p, z, 0.35, 1.0 * k); b.rail(p, z + 0.35, h=0.9, out=0.2)
def tank(b, x, y, z): f = lambda r: [(x + p, y + q) for p, q in ngon(12, r)]; b.prism(f(1.9), z + 3.4, z + 7, 'dark', None); b.prism(f(2.05), z + 7, z + 8.4, 'metal', None, f(0.1)); [b.box(x + p * 1.3, y + q * 1.3, z, 0.18, 0.18, 3.4, 'metal') for p in (-1, 1) for q in (-1, 1)]; [b.beam((x - 1.3, y + q * 1.3, z), (x + 1.3, y + q * 1.3, z + 3.4), 0.1, 'metal') for q in (-1, 1)]
def balcony(b, x, z, w=3.2): b.box(x, -0.55, z, w, 1.1, 0.16, 'trim'); b.box(x, -1.07, z + 1.0, w, 0.06, 0.07, 'dark'); [b.box(x + s * (w / 2 - 0.03), -0.55, z + 1.0, 0.06, 1.1, 0.07, 'dark') for s in (-1, 1)]; n = 9; [b.box(x - w / 2 + 0.05 + (w - 0.1) * i / (n - 1), -1.07, z + 0.16, 0.035, 0.035, 0.85, 'dark') for i in range(n)]
units = lambda b, w, d, y, z, n=5: [b.box(U(-w, w), y + U(-d, d), z, U(1.2, 2.8), U(1.2, 2.2), U(0.9, 1.9), pick(('metal', 'metal', 'dark', 'trim'))) for _ in range(n)]
B = []; b = Build('b_brick'); ground(b, 18, (-8, 8)); p = rect(24, 18, 0, 9); b.prism(p, 6, 30, 'brick'); b.ring(p, 13.8, 0.35, 0.2); cornice(b, p, 30)
for f in range(1, 6):  # fire escape
    z = 6 + f * 4 + 0.15; b.box(6, -0.75, z, 6.4, 1.3, 0.08, 'metal'); b.box(6, -1.38, z + 0.95, 6.4, 0.05, 0.05, 'dark'); b.box(6, -1.38, z + 0.5, 6.4, 0.04, 0.04, 'dark'); [b.box(6 + x, -1.38, z, 0.05, 0.05, 1.0, 'dark') for x in (-3.2, -1.6, 0, 1.6, 3.2)]
    if f > 1: s = 1 if f % 2 else -1; [b.beam((6 - s * 2.6, y, z - 4), (6 + s * 1.6, y, z), 0.09, 'metal') for y in (-1.25, -0.55)]; [b.box(6 - s * 2.6 + s * 4.2 * (i + .5) / 9, -0.9, z - 4 + 4 * (i + .5) / 9, 0.28, 0.66, 0.04, 'metal') for i in range(9)]
tank(b, -5, 11, 30.2); units(b, 9, 5, 9, 30.1); b.box(5, 13, 30, 4, 4, 3, 'brick'); blade(b, 'NOODLES', -11.2, 11, 'pink', 1.25); B.append(b)
b = Build('b_stone'); ground(b, 18); p = rect(24, 18, 0, 9); b.prism(p, 6, 34, 'stone'); b.ring(p, 13.8, 0.4, 0.3); [b.box(x, -0.12, 14.2, 0.9, 0.55, 18.6, 'trim') for x in (-11.5, -4, 4, 11.5)]; cornice(b, p, 34, 1.3); q = rect(20, 13, 0, 10); b.prism(q, 34, 42, 'curtain'); b.ring(q, 42, 0.5, 0.9, 'metal'); b.ring(q, 42.05, 0.12, 0.95, 'warm'); [balcony(b, x, 14 + f * 4 + 0.2) for f in (0, 2, 4) for x in (-7.9, 0, 7.9)]; units(b, 7, 4, 10, 42.5, 4); B.append(b)
b = Build('b_glass'); ground(b, 20); p = rect(24, 20, 0, 10); b.prism(p, 6, 54, 'curtain'); [b.box(x, -0.3, 6, 0.22, 0.6, 50, 'metal') for x in range(-12, 13, 4)]; [b.ring(p, z, 0.5, 0.35, 'metal') for z in (21.8, 37.8, 53.8)]; [b.ring(p, z + 0.18, 0.12, 0.4, 'blue') for z in (21.8, 37.8, 53.8)]; q = rect(18, 14, 0, 10); b.prism(q, 54.3, 58.3, 'metal'); units(b, 6, 4, 10, 58.3, 4); b.box(3, 10, 58.3, 0.2, 0.2, 11, 'metal'); B.append(b)
b = Build('b_hotel'); ground(b, 18); p = rect(24, 18, 0, 9); b.prism(p, 6, 46, 'fins'); [b.ring(p, z, 0.4, 0.3) for z in (13.8, 45.6)]; q = rect(16, 14, 0, 9); b.prism(q, 46, 58, 'fins'); b.ring(q, 57.6, 0.6, 0.7); b.ring(q, 57.8, 0.14, 0.75, 'pink'); b.rail(p, 46, h=1.0); blade(b, 'HOTEL', 10.6, 16, 'red', 2.4)
b.box(0, -2.0, 5.5, 8.4, 4.2, 0.5, 'dark'); b.box(0, -4.13, 5.62, 8.2, 0.05, 0.1, 'warm'); [b.box(x, y, 5.46, 0.22, 0.22, 0.05, 'warm') for x in range(-3, 4) for y in (-3.4, -2.4, -1.4)]; [b.beam((x, -3.8, 6), (x, 0, 8.4), 0.08, 'metal') for x in (-3.8, 3.8)]; [words(b, 'THE METEOR', at(0, -4.2, 6.5), 1.15, 'warm')]; units(b, 6, 4, 9, 58.2, 4); B.append(b)
b = Build('b_park')  # car park: open decks
for f in range(6):
    z = f * 3.3; f and (b.box(0, 10, z - 0.35, 24, 20, 0.35, 'trim'), b.box(0, 0.1, z, 24, 0.2, 0.95, 'trim'), [b.box(s * 11.9, 10, z, 0.2, 20, 0.95, 'trim') for s in (-1, 1)]); [b.box(x, y, z, 0.6, 0.6, 3.0, 'trim') for x in (-11.6, -4, 4, 11.6) for y in (0.4, 9.5, 19.5)]; [b.box(x, 6, z + 2.86, 0.16, 7, 0.06, 'blue' if f % 2 else 'warm') for x in (-7.8, 0, 7.8)]
    for x in range(-10, 11, 3):
        if abs(x) != 4 and U(0, 1) < 0.62: b.box(x, 3.2, z + 0.3, 1.8, 4.2, 0.6, pick(('dark', 'metal', 'awning', 'seat'))); b.prism(rect(1.6, 2.2, x, 3.4), z + 0.9, z + 1.4, 'dark', 'dark', rect(1.3, 1.5, x, 3.5)); [b.box(x + e, 1.08, z + 0.6, 0.35, 0.04, 0.14, 'red') for e in (-0.6, 0.6)]
b.box(0, 19.8, 0, 24, 0.4, 19, 'dark'); b.box(0, 10, 19.45, 24, 20, 0.35, 'trim'); b.box(0, 0.1, 19.8, 24, 0.2, 1.0, 'trim'); b.box(9, 15, 19.8, 5, 6, 3.6, 'fins'); b.box(-9.5, -0.3, 6, 3.2, 0.5, 13, 'dark'); words(b, 'P', at(-9.5, -0.6, 16.4), 4.2, 'blue'); [b.box(-9.5, -0.57, 7 + i * 1.3, 2.4, 0.06, 0.5, 'blue') for i in range(5)]; B.append(b)
b = Build('b_low'); ground(b, 16, (0,)); p = rect(24, 16, 0, 8); b.prism(p, 6, 14, 'brick'); cornice(b, p, 14, 0.8); units(b, 9, 3, 11, 14.1, 6)
[b.beam((x, 3, 14), (x, 3, 25.4), 0.3, 'metal') or b.beam((x, 7.5, 14), (x, 3.2, 22), 0.22, 'metal') for x in (-8, -2.7, 2.7, 8)]; b.box(0, 2.9, 17.4, 19.4, 0.5, 8.4, 'dark'); b.face([(-9.4, 2.6, 17.7), (9.4, 2.6, 17.7), (9.4, 2.6, 25.5), (-9.4, 2.6, 25.5)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'ad'); b.box(0, 1.9, 17.0, 19, 1.2, 0.08, 'metal'); [b.beam((x, 2.7, 17.1), (x, 1.2, 17.0), 0.09, 'metal') or b.box(x, 1.2, 17.0, 1.2, 0.2, 0.14, 'warm') for x in (-7, -2.4, 2.4, 7)]; B.append(b)
obs += [q.done(i * 34) for i, q in enumerate(B)]; T = []

# ---------- the track ----------
b = Build('stand'); L = 25.4  # five rows; row r stands at y = r * 2.2, height 1.1 + r * 1.05
for r in range(5):
    z = 1.1 + r * 1.05; b.box(0, r * 2.2, 0 if r == 0 else z - 1.25, L, 2.2, z if r == 0 else 1.25, 'trim'); b.box(0, r * 2.2 - 1.08, z - 0.02, L, 0.06, 0.04, 'warm' if r % 2 else 'blue')
    for i in range(40):
        x = -L / 2 + 0.6 + i * 0.62
        if abs(abs(x) - 4.2) > 0.75: b.box(x, r * 2.2 + 0.72, z + 0.4, 0.5, 0.42, 0.06, 'seat'); b.box(x, r * 2.2 + 0.95, z + 0.42, 0.5, 0.06, 0.46, 'seat')
    for x in (-4.2, 4.2): r and b.box(x, r * 2.2 - 1.3, z - 1.05, 1.2, 0.5, 0.52, 'trim')
b.box(0, -1.3, 0, L, 0.14, 2.0, 'dark'); b.face([(-L / 2, -1.39, .15), (L / 2, -1.39, .15), (L / 2, -1.39, 1.85), (-L / 2, -1.39, 1.85)], [(0, 0), (3, 0), (3, 1), (0, 1)], 'ad'); b.box(0, 10.1, 0, L, 0.3, 9.6, 'dark')
for s in (-1, 1): b.face([(s * L / 2, y, z) for y, z in ((-1.1, 0), (10, 0), (10, 6.4), (8.9, 6.4), (-1.1, 1.9))][::s], [(0, 0), (.7, 0), (.7, .4), (.6, .4), (0, .1)], 'dark')
for x in (-12, -4, 4, 12):  # roof frames reach out over the seats
    b.box(x, 10.4, 0, 0.45, 0.45, 11.6, 'metal'); a, c = (x, 10.4, 11.4), (x, -2.6, 13.0); b.beam(a, c, 0.3, 'metal'); b.beam((x, 10.4, 9.4), (x, -2.6, 12.5), 0.24, 'metal'); b.beam((x, 13.4, 0), (x, 10.4, 9.6), 0.26, 'metal')
    for i in range(6): y0, y1 = 10.4 - i * 13 / 6, 10.4 - (i + 1) * 13 / 6; lo = lambda y: 9.4 + (10.4 - y) / 13 * 3.1; hi = lambda y: 11.4 + (10.4 - y) / 13 * 1.6; b.beam((x, y0, lo(y0)), (x, y1, hi(y1)), 0.12, 'metal')
b.face([(-L / 2 - .4, 11, 11.65), (-L / 2 - .4, -3.2, 13.35), (L / 2 + .4, -3.2, 13.35), (L / 2 + .4, 11, 11.65)][::-1], [(0, 0), (0, 1), (1.6, 1), (1.6, 0)], 'metal'); b.face([(-L / 2 - .4, 11, 11.5), (-L / 2 - .4, -3.2, 13.2), (L / 2 + .4, -3.2, 13.2), (L / 2 + .4, 11, 11.5)], [(0, 0), (0, 1), (1.6, 1), (1.6, 0)], 'dark'); b.box(0, -3.2, 13.0, L + .8, 0.12, 0.5, 'dark'); b.box(0, -3.28, 13.2, L + .8, 0.05, 0.08, 'blue'); [b.box(x, y, 12.7 - y * .11, 3.2, 0.14, 0.08, 'warm') for x in (-8, 0, 8) for y in (0, 5)]; T.append(b)
b = Build('gantry'); X = 10.9  # lattice arch over the road
def lattice(a, c, w, n, m='metal'):
    a, c = Vector(a), Vector(c); d = (c - a).normalized(); u = Vector((0, 1, 0)); v = d.cross(u); q = [u * i * w / 2 + v * j * w / 2 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; [b.beam(a + k, c + k, 0.16, m) for k in q]
    for i in range(n):
        for k in range(4): p0, p1 = a + (c - a) * i / n, a + (c - a) * (i + 1) / n; e = (k + i % 2) % 4; b.beam(p0 + q[k], p1 + q[(k + 1) % 4], 0.07, m)
for s in (-1, 1): b.box(s * X, 0, 0, 1.4, 2.2, 0.9, 'trim'); lattice((s * X, 0, 0.9), (s * X, 0, 10.4), 1.2, 7); b.box(s * (X - 0.68), 0, 1.2, 0.08, 0.16, 7.4, 'blue')
lattice((-X - .6, 0, 9.7), (X + .6, 0, 9.7), 1.4, 16); b.box(0, 0, 8.86, X * 2 - 2, 1.5, 0.08, 'dark'); [b.box(0, y, 8.84, X * 2 - 1.6, 0.08, 0.1, 'blue') for y in (-0.8, 0.8)]
[b.box(x, -0.95, 8.5, 0.7, 0.3, 0.5, 'dark') or b.box(x, -1.12, 8.56, 0.54, 0.05, 0.36, 'warm') for x in (-8.5, -5.6, 5.6, 8.5)]; T.append(b)
b = Build('lamp'); pts = [(0, 0, 0.7), (0, 0, 7.2), (0, -0.25, 8.2), (0, -0.95, 8.85), (0, -2.1, 9.1), (0, -4.2, 9.2)]; b.prism(ngon(8, 0.3), 0, 0.7, 'dark'); [b.beam(p, q, w, 'metal') for p, q, w in zip(pts, pts[1:], (0.2, 0.17, 0.15, 0.13, 0.11))]; b.box(0, -3.5, 9.12, 0.42, 1.7, 0.14, 'dark'); b.box(0, -3.5, 9.08, 0.3, 1.45, 0.04, 'warm'); b.box(0, -0.18, 3.6, 0.9, 0.05, 1.6, 'seat'); T.append(b)
b = Build('post'); b.box(0, 0, 0.9, 0.12, 0.14, 2.3, 'metal'); b.beam((0, 0, 3.2), (0, -0.55, 3.9), 0.1, 'metal'); b.box(0, 0.12, 0.86, 0.3, 0.4, 0.08, 'dark'); T.append(b)
b = Build('rail'); L = 26  # one 26 m span of elevated railway, running along Y
b.prism(ngon(12, 1.1), 0, 7.6, 'trim'); b.prism(rect(3.4, 2.2), 6.2, 8.2, 'trim', 'trim', rect(8.6, 2.4), True); T.append(b); b = Build('span')
b.box(0, 0, 9.5, 9.6, L, 0.5, 'trim'); [b.box(x, 0, 8.2, 0.9, L, 1.35, 'metal') for x in (-3.2, 3.2)]; [b.box(0, y, 8.6, 5.6, 0.3, 0.8, 'metal') for y in (-10.4, -5.2, 0, 5.2, 10.4)]; [b.box(s * 4.72, 0, 10, 0.16, L, 1.0, 'trim') for s in (-1, 1)]; [b.box(s * 4.84, 0, 9.62, 0.06, L, 0.1, 'blue') for s in (-1, 1)]; [b.box(s * 2.2 + e * 0.75, 0, 10, 0.1, L, 0.16, 'metal') for s in (-1, 1) for e in (-1, 1)]
for y in (-9, 9): b.box(0, y, 10, 0.16, 0.16, 6.2, 'metal'); b.box(0, y, 15.9, 5.6, 0.12, 0.12, 'metal')
T.append(b); b = Build('train'); sec = [(-1.45, 0.5), (1.45, 0.5), (1.5, 1.5), (1.45, 2.9), (1.0, 3.55), (-1.0, 3.55), (-1.45, 2.9), (-1.5, 1.5)]; l = 19.4  # one carriage along Y, rails at 0
for i in range(8): (x0, z0), (x1, z1) = sec[i], sec[(i + 1) % 8]; b.face([(x0, l / 2, z0), (x0, -l / 2, z0), (x1, -l / 2, z1), (x1, l / 2, z1)][::-1], [(0, 0), (1.2, 0), (1.2, .1), (0, .1)], 'dark' if i in (0, 4) else 'metal')
for y in (-l / 2, l / 2): p = [(x, y, z) for x, z in sec]; b.face(p if y < 0 else p[::-1], [(0, 0)] * 8, 'dark'); b.box(0, y * 1.004, 1.7, 2.3, 0.05, 1.1, 'warm'); [b.box(x, y * 1.006, 0.8, 0.4, 0.05, 0.2, 'red') for x in (-1, 1)]
for s in (-1, 1): [b.box(s * 1.485, y, 1.68, 0.05, 1.9, 1.05, 'warm') for y in (-7.9, -5.6, -2.3, 0, 2.3, 5.6, 7.9)]; [b.box(s * 1.49, y, 0.65, 0.07, 1.1, 2.2, 'dark') or b.box(s * 1.51, y, 1.7, 0.06, 0.8, 0.95, 'warm') for y in (-4, 4)]; b.box(s * 1.5, 0, 1.4, 0.04, l, 0.12, 'blue')
b.box(0, 0, 3.55, 1.6, 8, 0.3, 'metal'); [b.box(0, y, 0, 2.1, 3, 0.5, 'dark') for y in (-6.4, 6.4)]; T.append(b); obs += [q.done(230 + i * 34) for i, q in enumerate(T)]

# ---------- save ----------
bpy.ops.object.select_all(action='DESELECT'); xs = [o.location.x for o in obs]
for o in obs: o.select_set(True); o.location.x = 0
bpy.context.view_layer.objects.active = obs[0]
for m in MAT.values():
    for l in list(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].links): m['img'] = l.from_node.name; m.node_tree.links.remove(l)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/street.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=86)
for m in MAT.values():
    if 'img' in m: m.node_tree.links.new(m.node_tree.nodes[m['img']].outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
for o, x in zip(obs, xs): o.location.x = x
c = cam.data; c.type = 'PERSP'; c.shift_y = 0; c.clip_start = 0.1; c.clip_end = 3000; c.lens = 30; sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (radians(52), 0, radians(35)); S.collection.objects.link(sun); w = bpy.data.worlds.new('Sky'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.4, 0.5, 0.7, 1)
S.cycles.samples = 6; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; [i.pack() for i in bpy.data.images if i.source == 'FILE']; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/street.blend', compress=True)
for nm, loc, r, (x, y) in (('street', (85, -150, 24), 90, (1500, 560)), ('street2', (315, -95, 10), 91, (1500, 420)), ('street3', (-177.5, -40, 3), 90, (1500, 260))): cam.location = loc; cam.rotation_euler = (radians(r), 0, 0); S.render.resolution_x, S.render.resolution_y = x, y; S.render.filepath = f'{OUT}/{nm}.png'; bpy.ops.render.render(write_still=True)
print('DONE', flush=True)
