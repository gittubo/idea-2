"""Six furnished shops for The Core's plaza, lit in Blender, with that light saved into one texture.
Run: blender -b -P shops.py -- <blend folder> <output folder>. Each is 7.2 m wide, 6.5 m deep, open at the front (-Y)."""
import bpy, bmesh, sys, os, random
from math import sin, cos, pi, tau, radians
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); random.seed(12); U, pick = random.uniform, random.choice; SIZE, GAP = 2048, 12
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; W, D, H = 7.2, 6.5, 4.15; mats = {}; C = lambda *v: (*[(x / 255) ** 2.2 for x in v], 1)
def mat(col, rough=0.6, emit=0, wood=False):
    k = (col, rough, emit, wood)
    if k in mats: return mats[k]
    m = bpy.data.materials.new('m%d' % len(mats)); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = C(*col); p.inputs['Roughness'].default_value = rough
    if emit: p.inputs['Emission Color'].default_value = C(*col); p.inputs['Emission Strength'].default_value = emit
    if wood:
        t = m.node_tree; g = t.nodes.new('ShaderNodeNewGeometry'); s = t.nodes.new('ShaderNodeVectorMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = (7, 0.9, 7); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.6; n.inputs['Detail'].default_value = 5; r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = C(*[x * 0.62 for x in col]); r.color_ramp.elements[1].color = C(*[min(255, x * 1.18) for x in col]); r.color_ramp.elements[0].position = 0.3; r.color_ramp.elements[1].position = 0.7
        t.links.new(g.outputs['Position'], s.inputs[0]); t.links.new(s.outputs[0], n.inputs['Vector']); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], p.inputs['Base Color'])
    mats[k] = m; return m
OAK, WAL, DARKW = mat((170, 128, 84), 0.5, 0, True), mat((98, 64, 42), 0.5, 0, True), mat((58, 42, 32), 0.5, 0, True); BLACK, WHITE, STEEL = mat((26, 26, 28), 0.4), mat((226, 222, 214), 0.7), mat((120, 122, 126), 0.35); LAMP, SPOT = mat((255, 214, 160), 0.5, 16), mat((255, 238, 214), 0.5, 22); GREEN = [mat((44, 84, 36)), mat((66, 108, 46)), mat((34, 66, 34))]
class Shop:
    def __init__(s, i, name, sign, wall, floor, accent):
        s.i, s.name, s.v, s.f, s.m, s.mats, s.words = i, name, [], [], [], [], sign; s.wall, s.accent = wall, accent
        s.quad([(-W / 2, 0, 0), (W / 2, 0, 0), (W / 2, D, 0), (-W / 2, D, 0)], floor); s.quad([(-W / 2, D, 0), (W / 2, D, 0), (W / 2, D, H), (-W / 2, D, H)], wall); s.quad([(-W / 2, 0, 0), (-W / 2, D, 0), (-W / 2, D, H), (-W / 2, 0, H)], wall); s.quad([(W / 2, D, 0), (W / 2, 0, 0), (W / 2, 0, H), (W / 2, D, H)], wall); s.quad([(-W / 2, D, H), (W / 2, D, H), (W / 2, 0, H), (-W / 2, 0, H)], mat((74, 72, 72), 0.8))
        for y in (1.4, 3.4, 5.4): s.box(0, y, H - 0.10, W, 0.10, 0.10, BLACK)  # track lights
        for y in (1.4, 3.4, 5.4):
            for x in (-2.6, -0.9, 0.9, 2.6): s.box(x, y, H - 0.32, 0.13, 0.13, 0.2, BLACK); s.box(x, y, H - 0.34, 0.11, 0.11, 0.03, SPOT)
        s.box(0, 0.05, H + 0.02, W, 0.16, 1.05, mat((30, 30, 33), 0.5)); s.box(0, -0.06, H + 0.02, W, 0.08, 0.05, accent); s.box(0, -0.06, H + 1.02, W, 0.08, 0.05, accent)  # sign board
        for x in (-W / 2 + 0.05, 1.2, 2.55, W / 2 - 0.05): s.box(x, 0.02, 0, 0.09, 0.10, H, BLACK)  # window bars and door
        s.box(-1.2, 0.02, 0, 4.8, 0.14, 0.42, BLACK); s.box(0, 0.02, 2.75, W, 0.10, 0.08, BLACK); s.box(1.42, -0.06, 0.95, 0.04, 0.05, 0.7, STEEL)
    def mi(s, m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def quad(s, p, m): o = len(s.v); s.v += p; s.f.append(tuple(range(o, o + len(p)))); s.m.append(s.mi(m))
    def box(s, x, y, z, w, d, h, m, r=0, bottom=False):
        c, n = cos(r), sin(r); P = [(x + a * w / 2 * c - b * d / 2 * n, y + a * w / 2 * n + b * d / 2 * c) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; o = len(s.v); s.v += [(*p, z) for p in P] + [(*p, z + h) for p in P]; F = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
        if bottom or z > 1.9: F.append((3, 2, 1, 0))
        for f in F: s.f.append(tuple(o + i for i in f)); s.m.append(s.mi(m))
    def tube(s, x, y, prof, m, seg=8):  # profile of (radius, height)
        o = len(s.v); s.v += [(x + cos(k / seg * tau) * r, y + sin(k / seg * tau) * r, z) for r, z in prof for k in range(seg)]
        for i in range(len(prof) - 1):
            for k in range(seg): s.f.append((o + i * seg + k, o + i * seg + (k + 1) % seg, o + (i + 1) * seg + (k + 1) % seg, o + (i + 1) * seg + k)); s.m.append(s.mi(m))
        s.f.append(tuple(o + (len(prof) - 1) * seg + k for k in range(seg))); s.m.append(s.mi(m))
    def pendant(s, x, y, z=2.6): s.box(x, y, z + 0.3, 0.02, 0.02, H - z - 0.3, BLACK); s.tube(x, y, [(0.24, z), (0.20, z + 0.12), (0.05, z + 0.3)], BLACK); s.tube(x, y, [(0.10, z - 0.04), (0.10, z + 0.03)], LAMP, 6)
    def shelf(s, x, y, w, m, side=0, levels=(0.35, 0.85, 1.35, 1.85, 2.35), fill=None, d=0.4):  # side: 0 back wall, -1 left wall, 1 right wall
        r = side * -pi / 2; put = lambda a, b, z, ww, dd, h, mm: s.box(x + a * cos(r) - b * sin(r), y + a * sin(r) + b * cos(r), z, ww, dd, h, mm, r)
        for a in (-w / 2, w / 2): put(a, 0, 0, 0.05, d, levels[-1] + 0.5, m)
        put(0, d / 2 - 0.02, 0, w, 0.03, levels[-1] + 0.5, m)
        for z in (0.05, *levels, levels[-1] + 0.46): put(0, 0, z, w, d, 0.04, m)
        if fill:
            for z in (0.09, *[l + 0.04 for l in levels]):
                a = -w / 2 + 0.08
                while a < w / 2 - 0.1: ww, hh, dd, mm = fill(z); (a + ww < w / 2 - 0.03) and put(a + ww / 2, -0.03 + U(-0.03, 0.03), z, ww * 0.94, dd, hh, mm); a += ww + (U(0.02, 0.2) if U(0, 1) < 0.25 else 0)
    def plant(s, x, y, z=0, k=1.0, pot=None):
        s.tube(x, y, [(0.13 * k, z), (0.19 * k, z + 0.32 * k)], pot or mat((170, 150, 130), 0.8))
        for i in range(22): a, l, e = U(0, tau), U(0.3, 0.75) * k, U(0.5, 1.4); t = Vector((x, y, z + 0.3 * k)); d = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e))); n = Vector((-sin(a), cos(a), 0)) * 0.055 * k; m = t + d * l * 0.6; s.quad([tuple(t), tuple(m + n), tuple(t + d * l - Vector((0, 0, 0.1 * k))), tuple(m - n)], pick(GREEN))
    def done(s):
        me = bpy.data.meshes.new(s.name); me.from_pydata([(x + s.i * GAP, y, z) for x, y, z in s.v], [], s.f); me.polygons.foreach_set('material_index', s.m); [me.materials.append(m) for m in s.mats]; me.update(); ob = bpy.data.objects.new(s.name, me); S.collection.objects.link(ob)
        cu = bpy.data.curves.new(s.name + ' sign', 'FONT'); cu.body = s.words; cu.size = 0.62; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 2; cu.extrude = 0.0; cu.space_character = 1.12; t = bpy.data.objects.new('t', cu); S.collection.objects.link(t); bpy.context.view_layer.update(); tm = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t)
        k = min(1, 6.4 / max(1e-3, max(v.co.x for v in tm.vertices) * 2)); tm.transform(Matrix.Translation((s.i * GAP, -0.045, H + 0.54)) @ Matrix.Rotation(pi / 2, 4, 'X') @ Matrix.Scale(k, 4)); tm.materials.clear(); tm.materials.append(mat((255, 236, 208), 0.5, 3)); to = bpy.data.objects.new('t', tm); S.collection.objects.link(to)
        bpy.ops.object.select_all(action='DESELECT'); to.select_set(True); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.join(); L = bpy.data.lights.new('fill', 'AREA'); L.energy = 170; L.size = 5; L.color = (1, 0.88, 0.72); lo = bpy.data.objects.new('fill', L); lo.location = (s.i * GAP, 3.2, H - 0.4); S.collection.objects.link(lo); shops.append(ob); print('TRIS', s.name, sum(len(p.vertices) - 2 for p in me.polygons), flush=True)
shops = []; hue = lambda *l: lambda: mat(pick(l), 0.7); tile, plank = mat((176, 172, 164), 0.35), OAK
def stool(s, x, y): s.tube(x, y, [(0.17, 0.70), (0.17, 0.75)], WAL); [s.box(x + a * 0.11, y + b * 0.11, 0, 0.03, 0.03, 0.7, BLACK) for a in (-1, 1) for b in (-1, 1)]
def table(s, x, y): s.tube(x, y, [(0.36, 0.72), (0.36, 0.76)], WAL, 14); s.box(x, y, 0, 0.06, 0.06, 0.72, BLACK); s.tube(x, y, [(0.22, 0), (0.2, 0.03)], BLACK, 10); s.tube(x + 0.12, y, [(0.035, 0.76), (0.045, 0.84)], WHITE); [s.box(x + a * 0.62, y, 0.42, 0.40, 0.40, 0.05, OAK) or s.box(x + a * 0.82, y, 0.45, 0.04, 0.38, 0.45, OAK) or [s.box(x + a * 0.62 + p * 0.16, y + q * 0.16, 0, 0.03, 0.03, 0.42, BLACK) for p in (-1, 1) for q in (-1, 1)] for a in (-1, 1)]

s = Shop(0, 'coffee', 'NOVA COFFEE', mat((92, 104, 92), 0.8), plank, mat((255, 190, 110), 0.5, 5))
s.box(0.3, 4.3, 0, 4.6, 0.7, 1.05, DARKW); s.box(0.3, 4.28, 1.05, 4.8, 0.85, 0.06, mat((206, 202, 196), 0.3)); s.box(-1.2, 4.3, 1.11, 0.8, 0.5, 0.45, STEEL); s.box(-1.2, 4.08, 1.2, 0.6, 0.1, 0.12, BLACK); s.box(1.3, 4.2, 1.11, 1.1, 0.5, 0.40, mat((210, 214, 216), 0.1)); [s.box(0.9 + i * 0.16, 4.1, 1.13, 0.11, 0.13, 0.08, mat(pick(((190, 130, 70), (150, 90, 46), (220, 180, 120))))) for i in range(6)]; [s.tube(-0.4 + i * 0.1, 4.3, [(0.04, 1.11), (0.045, 1.21)], WHITE, 6) for i in range(5)]
s.shelf(0.2, 6.2, 5.6, WAL, 0, (1.25, 1.75, 2.25), lambda z: (U(0.09, 0.2), U(0.14, 0.34), 0.16, mat(pick(((222, 214, 200), (120, 74, 44), (60, 60, 58), (180, 140, 90), (84, 110, 96)))))); [s.box(-1.5 + i * 1.5, 6.42, 3.0, 1.2, 0.04, 0.8, mat((34, 36, 36))) or [s.box(-1.7 + i * 1.5 + U(0, 0.2), 6.39, 3.14 + j * 0.13, U(0.3, 0.7), 0.01, 0.04, WHITE) for j in range(5)] for i in range(3)]
[table(s, x, y) for x, y in ((-2.5, 1.2), (-0.6, 1.5), (-2.4, 2.8))]; [stool(s, -0.8 + i * 0.75, 3.6) for i in range(4)]; [s.pendant(x, 4.1) for x in (-1.3, 0.2, 1.7)]; s.pendant(-2.5, 1.2, 2.3); s.plant(3.1, 1.0, 0, 1.6); s.plant(-3.2, 4.6, 0, 1.5); s.done()

s = Shop(1, 'wear', 'ORBIT WEAR', mat((214, 208, 198), 0.85), tile, mat((150, 200, 255), 0.5, 5)); CL = hue((40, 46, 60), (92, 98, 104), (170, 150, 122), (120, 50, 44), (210, 204, 192), (58, 74, 58), (24, 24, 28), (90, 108, 140))
def rail(x, y, r, n, l):
    c, q = cos(r), sin(r); s.box(x, y, 1.62, l, 0.03, 0.03, STEEL, r, True); [s.box(x + a * l / 2 * c, y + a * l / 2 * q, 0, 0.03, 0.03, 1.62, STEEL, r) for a in (-1, 1)]
    for i in range(n): a = -l / 2 + 0.1 + (l - 0.2) * i / (n - 1); h = U(0.65, 0.95); s.box(x + a * c, y + a * q, 1.56 - h, 0.06, 0.44, h, CL(), r + U(-0.08, 0.08), True)
rail(-2.95, 2.0, pi / 2, 20, 2.4); rail(-2.95, 4.8, pi / 2, 20, 2.4); rail(2.95, 4.4, pi / 2, 24, 3.0); rail(-0.4, 5.6, 0, 26, 3.4)
def folk(x, y, t, l):  # shop dummy
    m = mat((228, 222, 214), 0.5); s.tube(x, y, [(0.2, 0), (0.2, 0.05)], STEEL, 12); [s.tube(x + a * 0.09, y, [(0.05, 0.05), (0.06, 0.45), (0.095, 0.88)], l) for a in (-1, 1)]; s.tube(x, y, [(0.15, 0.82), (0.13, 1.05), (0.17, 1.32), (0.16, 1.45), (0.05, 1.52)], t, 10); [s.tube(x + a * 0.21, y, [(0.035, 0.80), (0.045, 1.1), (0.055, 1.42)], t) for a in (-1, 1)]; s.tube(x, y, [(0.045, 1.5), (0.05, 1.56), (0.09, 1.64), (0.09, 1.74), (0.04, 1.81)], m)
s.box(-1.9, 1.0, 0, 2.8, 0.9, 0.16, WHITE); [folk(-2.7 + i * 0.8, 1.0, CL(), CL()) for i in range(3)]; s.box(0.3, 3.2, 0, 1.6, 0.9, 0.8, OAK); [s.box(-0.3 + (i % 5) * 0.3, 2.95 + (i // 5) * 0.45, 0.8, 0.26, 0.34, U(0.06, 0.22), CL()) for i in range(10)]; s.box(2.9, 1.9, 0, 0.7, 1.5, 1.0, WAL); s.box(0, 6.45, 2.5, 3.4, 0.04, 1.2, mat((110, 130, 150))); s.box(1.9, 6.42, 0.3, 0.9, 0.04, 2.0, mat((190, 200, 205), 0.05)); s.plant(3.2, 6.0, 0, 1.6); s.done()

s = Shop(2, 'books', 'PAGE ONE', mat((74, 58, 48), 0.8), plank, mat((255, 180, 90), 0.5, 5)); BK = hue((140, 44, 38), (38, 62, 96), (52, 88, 60), (206, 188, 150), (196, 130, 50), (90, 54, 88), (224, 218, 206), (40, 40, 44), (96, 130, 146)); bk = lambda z: (U(0.035, 0.075), U(0.24, 0.36), 0.26, BK())
s.shelf(0, 6.2, 6.6, WAL, 0, (0.5, 0.95, 1.4, 1.85, 2.3, 2.75), bk); s.shelf(-3.35, 3.4, 4.6, WAL, 1, (0.5, 0.95, 1.4, 1.85, 2.3, 2.75), bk); s.shelf(3.35, 4.2, 3.2, WAL, -1, (0.5, 0.95, 1.4, 1.85, 2.3), bk)
for x, y in ((-1.5, 1.3), (0.6, 3.6), (-1.3, 3.7)): s.box(x, y, 0, 1.5, 0.9, 0.7, OAK); [s.box(x - 0.55 + (i % 5) * 0.27, y - 0.22 + (i // 5) * 0.42, 0.7, 0.2, 0.29, U(0.05, 0.3), BK(), U(-0.1, 0.1)) for i in range(10)]
s.box(2.7, 1.6, 0.18, 0.8, 0.8, 0.28, mat((120, 62, 44), 0.8)); s.box(2.7, 1.95, 0.4, 0.8, 0.18, 0.6, mat((120, 62, 44), 0.8)); [s.pendant(x, y) for x, y in ((-1.5, 1.3), (0.6, 3.6), (-1.3, 3.7))]; s.plant(3.2, 0.7, 0, 1.3); s.done()

s = Shop(3, 'florist', 'FERN & CO', mat((206, 210, 196), 0.85), tile, mat((190, 255, 170), 0.5, 4)); FL = hue((214, 84, 110), (236, 190, 70), (230, 226, 216), (150, 90, 170), (222, 110, 60), (200, 40, 50))
def bunch(x, y, z, k=1.0):
    s.tube(x, y, [(0.10 * k, z), (0.14 * k, z + 0.32 * k)], pick((STEEL, mat((168, 104, 78), 0.8), WHITE))); c = FL()
    for i in range(16): a, r = U(0, tau), U(0, 0.2) * k; p = (x + cos(a) * r, y + sin(a) * r, z + U(0.5, 0.74) * k); s.tube(p[0], p[1], [(0.015, p[2]), (0.05 * k, p[2] + 0.04), (0.03 * k, p[2] + 0.07)], c, 5)
    for i in range(10): a = U(0, tau); q = Vector((x, y, z + 0.3 * k)); e = q + Vector((cos(a) * 0.2, sin(a) * 0.2, U(0.2, 0.36))) * k; n = Vector((-sin(a), cos(a), 0)) * 0.04; s.quad([tuple(q), tuple((q + e) / 2 + n), tuple(e), tuple((q + e) / 2 - n)], pick(GREEN))
for t, (y, z) in enumerate(((0.8, 0.45), (1.3, 0.8), (1.8, 1.15))): s.box(-1.7, y, 0, 3.4, 0.5, z, OAK); [bunch(-3.1 + i * 0.56, y, z, 0.95) for i in range(6)]
[bunch(-3.1 + i * 0.5, 4.2 + (i % 2) * 0.3, 0, 1.2) for i in range(5)]; s.box(1.0, 4.7, 0, 2.4, 0.7, 0.95, WAL); [bunch(x, 4.7, 0.95, 0.9) for x in (0.2, 1.8)]; s.shelf(0, 6.2, 6.4, OAK, 0, (0.7, 1.3, 1.9, 2.5), None); [s.plant(-2.9 + (i % 7) * 0.95, 6.15, (0.11, 0.74, 1.34, 1.94, 2.54)[i // 7], U(0.6, 0.85)) for i in range(28)]; [s.plant(x, y, 0, k) for x, y, k in ((3.1, 2.2, 2.3), (3.1, 3.6, 1.8), (3.0, 5.4, 2.4))]; [s.plant(x, y, 2.7, 0.8) or s.box(x, y, 2.95, 0.02, 0.02, H - 2.95, BLACK) for x, y in ((-2.2, 3.0), (0, 2.8), (2.0, 3.2))]; s.done()

s = Shop(4, 'arcade', 'SIGNAL', mat((44, 42, 56), 0.7), mat((56, 56, 64), 0.4), mat((190, 110, 255), 0.5, 7)); SC = [mat(c, 0.4, 3.5) for c in ((70, 150, 255), (255, 80, 150), (90, 230, 190), (255, 180, 70), (170, 100, 255))]
def cab(x, y, r):  # arcade machine
    c, q = cos(r), sin(r); f = lambda b: (x - b * -q, y - b * c); b = pick((mat((34, 38, 58)), mat((66, 30, 44)), mat((26, 56, 60)))); e = pick(SC); s.box(x, y, 0, 0.74, 0.8, 0.95, b, r); s.box(*f(-0.12), 0.95, 0.74, 0.56, 0.95, b, r); s.box(*f(0.165), 1.08, 0.58, 0.02, 0.46, e, r); s.box(*f(0.17), 1.66, 0.66, 0.03, 0.18, pick(SC), r); s.box(*f(0.28), 0.95, 0.66, 0.22, 0.05, BLACK, r); [s.box(x + i * 0.12 * c + 0.28 * q, y + i * 0.12 * q - 0.28 * c, 1.0, 0.05, 0.05, 0.03, pick(SC), r) for i in (-1, 0, 1)]
[cab(-2.7 + i * 0.92, 5.7, 0) for i in range(6)]; [cab(-3.1, 1.4 + i * 0.95, pi / 2) for i in range(4)]; [cab(3.1, 2.6 + i * 0.95, -pi / 2) for i in range(3)]; s.box(0.2, 3.0, 0.7, 2.2, 1.1, 0.12, mat((40, 40, 48))); s.box(0.2, 3.0, 0.83, 2.0, 0.95, 0.01, SC[0]); [s.box(0.2 + a * 0.95, 3.0 + b * 0.4, 0, 0.1, 0.1, 0.7, STEEL) for a in (-1, 1) for b in (-1, 1)]
[s.box(0, y, 3.5, 6.6, 0.05, 0.05, SC[i]) for i, y in enumerate((1.0, 2.6, 4.2, 5.8))]; s.box(0, 6.45, 2.5, 6.0, 0.04, 0.06, SC[4]); s.box(0, 6.45, 3.3, 6.0, 0.04, 0.06, SC[1]); s.done()

s = Shop(5, 'shoes', 'STRIDE', mat((190, 178, 160), 0.85), plank, mat((255, 130, 90), 0.5, 5)); SH = hue((220, 60, 44), (232, 230, 224), (40, 44, 54), (60, 120, 190), (236, 170, 60), (110, 150, 110))
def shoe(x, y, z, r):
    c, q = cos(r), sin(r); m = SH(); s.box(x, y, z, 0.27, 0.10, 0.03, WHITE, r); s.box(x, y, z + 0.03, 0.25, 0.09, 0.045, m, r); s.box(x - 0.06 * c, y - 0.06 * q, z + 0.075, 0.13, 0.085, 0.05, m, r)
for wx, r in ((-3.4, 0), (3.4, pi)):
    for z in (0.7, 1.15, 1.6, 2.05, 2.5): s.box(wx, 3.6, z, 0.32, 4.6, 0.03, WAL, 0, True); s.box(wx, 3.6, z - 0.02, 0.05, 4.6, 0.02, LAMP); [shoe(wx, 1.6 + i * 0.37, z + 0.03, r + U(-0.2, 0.2)) for i in range(12)]
s.shelf(0, 6.2, 5.4, OAK, 0, (0.6, 1.1, 1.6, 2.1, 2.6), lambda z: (0.34, U(0.12, 0.44), 0.3, mat(pick(((200, 90, 60), (226, 222, 214), (60, 66, 76), (178, 150, 116))), 0.8)))
for x, y, h in ((-1.9, 1.0, 0.5), (-1.0, 1.1, 0.9), (0, 1.0, 0.6)): s.box(x, y, 0, 0.6, 0.6, h, WHITE); shoe(x, y, h, U(-0.6, 0.6))
s.box(-0.3, 3.6, 0.28, 2.4, 0.7, 0.18, mat((72, 78, 84), 0.9)); s.box(-0.3, 3.6, 0, 2.0, 0.4, 0.28, BLACK); s.done()

bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in shops]; bpy.context.view_layer.objects.active = shops[0]
names = [o.name for o in shops]; [o.data.attributes.new('shop', 'INT', 'FACE').data.foreach_set('value', [i] * len(o.data.polygons)) for i, o in enumerate(shops)]; bpy.ops.object.join(); ob = bpy.context.object; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=radians(60), island_margin=0.0004); bpy.ops.object.mode_set(mode='OBJECT')
im = bpy.data.images.new('shops', SIZE, SIZE, float_buffer=True)
for m in ob.data.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
S.world = bpy.data.worlds.new('Dusk'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.12, 0.2, 1); S.render.engine = 'CYCLES'; S.cycles.samples = 14; S.cycles.max_bounces = 3; S.cycles.use_denoising = True; S.cycles.sample_clamp_indirect = 3; S.render.bake.margin = 3; bpy.ops.object.bake(type='COMBINED'); print('BAKED', flush=True)
import numpy as np
a = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(SIZE, SIZE, 4); x = np.maximum(a[..., :3], 0) * 1.0; print('LEVEL', np.percentile(x, 50), np.percentile(x, 90)); x = x * (0.30 / max(1e-4, np.percentile(x[a[..., 3] > 0], 75))); x = x / (1 + x * 0.55) * 1.25; x = np.clip(x, 0, 1); x = np.where(x < 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055); a[..., :3] = x; a[..., 3] = 1
i8 = bpy.data.images.new('shops_light', SIZE, SIZE); i8.pixels.foreach_set(a.ravel()); i8.pack()
f = bpy.data.materials.new('Shop light'); f.use_nodes = True; t = f.node_tree; p = t.nodes['Principled BSDF']; n = t.nodes.new('ShaderNodeTexImage'); n.image = i8; t.links.new(n.outputs[0], p.inputs['Base Color']); me = ob.data; parts = []; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/shops.blend', compress=True)
for i, nm in enumerate(names):
    q = me.copy(); b = bmesh.new(); b.from_mesh(q); l = b.faces.layers.int['shop']; bmesh.ops.delete(b, geom=[x for x in b.faces if x[l] != i], context='FACES'); b.transform(Matrix.Translation((-i * GAP, 0, 0))); b.to_mesh(q); b.free(); q.materials.clear(); q.materials.append(f); q.polygons.foreach_set('material_index', [0] * len(q.polygons)); o = bpy.data.objects.new('shop_' + nm, q); S.collection.objects.link(o); parts.append(o)
ob.hide_render = True; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in parts]; bpy.context.view_layer.objects.active = parts[0]; bpy.ops.export_scene.gltf(filepath=f'{OUT}/shops.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88, export_normals=False)
em = t.nodes.new('ShaderNodeEmission'); t.links.new(n.outputs[0], em.inputs[0]); t.links.new(em.outputs[0], [x for x in t.nodes if x.type == 'OUTPUT_MATERIAL'][0].inputs[0])
for i, o in enumerate(parts): o.location = ((i % 3 - 1) * 7.6, 0, (1 - i // 3) * 5.6)
for l in [o for o in S.collection.objects if o.type == 'LIGHT']: l.hide_render = True
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); S.collection.objects.link(cam); S.camera = cam; cam.location = (0, -17, 5); cam.rotation_euler = (pi / 2, 0, 0); cam.data.lens = 28; S.render.resolution_x, S.render.resolution_y = 1500, 800; S.cycles.samples = 8; S.view_settings.view_transform = 'Standard'; S.render.filepath = f'{OUT}/shops.png'; bpy.ops.render.render(write_still=True); print('DONE', flush=True)
