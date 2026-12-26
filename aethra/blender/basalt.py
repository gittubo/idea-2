"""Rocks and wrecks for Oblivion: basalt columns, a rock spire, broken lava crust, boulders, rubble, a wrecked machine tower and a buried rib.
Run: blender -b -P basalt.py -- <blend folder> <output folder>"""
import bpy, bmesh, sys, os, random
from math import sin, cos, pi, tau, radians, hypot
from mathutils import Vector, Matrix, Euler, noise as mn
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); random.seed(11); U = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; ROCK, METAL = {}, {}; GAP = 34
def rough(bm, amp, sc, seed):
    bm.normal_update(); d = [(v, v.normal * (mn.fractal(v.co * sc + Vector((seed, 0, 0)), 0.9, 2.1, 3) * amp)) for v in bm.verts]
    for v, o in d: v.co += o
def place(bm, kit, name, at=(0, 0, 0), rot=(0, 0, 0)): bm.transform(Matrix.LocRotScale(Vector(at), Euler([radians(x) for x in rot]), None)); kit.setdefault(name, []).append(bm)

# ---------- rock ----------
def columns(name, w, d, r, top, seed, p=2):  # cooled lava splits into six-sided columns; neighbours share their (uneven) corners
    rnd = random.Random(seed); H = {}; ox, oy = r * 3 ** 0.5, r * 1.5
    for j in range(-int(d / oy) - 1, int(d / oy) + 2):
        for i in range(-int(w / ox) - 1, int(w / ox) + 2):
            x, y = (i + (j % 2) * 0.5) * ox, j * oy; q = abs(x / w * 2) ** p + abs(y / d * 2) ** p + (mn.noise(Vector((x * 0.35, y * 0.35, seed))) * 0.5)
            if q < 1: H[(i, j)] = max(0.25, top(x, y, q) * (1 + rnd.uniform(-0.16, 0.12)))
    bm = bmesh.new()
    for (i, j), h in H.items():
        x, y = (i + (j % 2) * 0.5) * ox, j * oy; o = j % 2; near = [(i + 1, j), (i + o, j + 1), (i - 1 + o, j + 1), (i - 1, j), (i - 1 + o, j - 1), (i + o, j - 1)]; low = [H.get(n, -1) for n in near]; c = []
        for k in range(6): a = radians(60 * k - 30); p = Vector((x + cos(a) * r, y + sin(a) * r, 0)); c.append(p + Vector((mn.noise(Vector((round(p.x, 2) * 3.1, round(p.y, 2) * 3.1, seed))), mn.noise(Vector((round(p.x, 2) * 3.1, round(p.y, 2) * 3.1, seed + 40))), 0)) * r * 0.42)
        m = sum(c, Vector()) / 6; c = [m + (p - m) * 0.965 for p in c]; n = max(1, round(h / (r * 2.6))); zs = [-1.2] + [h * t / n * (1 if t == n else rnd.uniform(0.94, 1.06)) for t in range(1, n)] + [h]; prev = None; tilt = Vector((rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12)))
        for q, z in enumerate(zs):
            s = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * r * 0.035; sc = rnd.uniform(0.965, 1.0); ring = [bm.verts.new(m + (p - m) * sc + s + Vector((0, 0, z + ((p - m).xy.dot(tilt) if q == len(zs) - 1 else 0)))) for p in c]
            if prev: [bm.faces.new((prev[k], prev[(k + 1) % 6], ring[(k + 1) % 6], ring[k])) for k in range(6) if low[k] < z - 0.05]
            prev = ring
        t = bm.verts.new(sum((v.co for v in prev), Vector()) / 6 + Vector((0, 0, r * rnd.uniform(-0.06, 0.08)))); [bm.faces.new((prev[k], prev[(k + 1) % 6], t)) for k in range(6)]
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); place(bm, ROCK, name)
columns('columnsa', 6.4, 4.4, 0.42, lambda x, y, q: 3.9 - 0.42 * abs(x + 0.6) - 0.55 * abs(y) - 0.9 * q, 3)
columns('columnsb', 5.4, 5.0, 0.40, lambda x, y, q: 1.7 - 0.5 * q + 0.22 * x, 8)
columns('cliffa', 21, 9, 0.86, lambda x, y, q: 12.5 + 1.7 * min(y, 1.5) - 1.35 * max(0, abs(x) - 4) + 5.5 * mn.noise(Vector((x * 0.16, y * 0.2, 1))), 5, 5)
columns('cliffb', 17, 10, 0.92, lambda x, y, q: 8.5 + 1.4 * min(y, 1.5) - 1.15 * max(0, abs(x + 1) - 3) + 4.5 * mn.noise(Vector((x * 0.18, y * 0.2, 6))), 9, 5)
def split(sx, sy, sz, n, seed, sub=5):  # a ball cut along flat planes, then weathered
    rnd = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); pl = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.7, 1))).normalized(), rnd.uniform(0.55, 0.85)) for _ in range(n)]
    for v in bm.verts:
        for a, d in pl:
            e = v.co.dot(a) - d
            if e > 0: v.co -= a * e * 0.95
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    return bm
for k, (sx, sy, sz) in enumerate(((1.3, 1.0, 0.9), (1.05, 1.35, 1.15), (1.5, 1.1, 0.7))): b = split(sx, sy, sz, 16, k + 3); rough(b, 0.15, 1.2, k * 9); rough(b, 0.05, 3.6, k * 5 + 2); place(b, ROCK, 'boulder' + 'abc'[k], (0, 0, sz * 0.4))
for k in range(4):  # leaning splinters around one tall spire
    t = ((0, 0, 9.5, 1.7), (1.5, 0.5, 5.6, 1.15), (-1.3, 0.8, 4.2, 1.1), (0.3, -1.6, 3.0, 1.2))[k]; b = split(1, 1, 1, 9, 30 + k, 4)
    for v in b.verts: z = (v.co.z + 1) / 2; f = (1 - z) ** 0.7 * 1.25 + 0.10; v.co = Vector((v.co.x * f * t[3], v.co.y * f * t[3] * 0.8, z * t[2] - 0.7))
    rough(b, 0.42, 0.7, k * 7); rough(b, 0.10, 2.6, k * 3); place(b, ROCK, 'spire', (t[0], t[1], 0), (U(-5, 5) - t[1] * 5, U(-4, 4) + t[0] * 7, U(0, 360)))
def shard(name, r, th, at, rot, seed):  # one broken plate of cooled crust: ropy on top, ragged below
    rnd = random.Random(seed); n = rnd.randint(5, 7); c = [Vector((cos((k + rnd.uniform(-0.3, 0.3)) / n * tau) * r * rnd.uniform(0.75, 1.15), sin((k + rnd.uniform(-0.3, 0.3)) / n * tau) * r * rnd.uniform(0.7, 1.05), 0)) for k in range(n)]; bm = bmesh.new()
    lo, hi = [bm.verts.new(p * 0.86 + Vector((0, 0, -th))) for p in c], [bm.verts.new(p) for p in c]; bm.faces.new(hi); bm.faces.new(lo[::-1]); [bm.faces.new((lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k])) for k in range(n)]
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.05, segments=1, affect='EDGES'); bmesh.ops.triangulate(bm, faces=bm.faces[:]); [bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.34], cuts=1, use_grid_fill=False) or bmesh.ops.triangulate(bm, faces=bm.faces[:]) for _ in range(3)]
    for v in bm.verts:
        if v.co.z > -0.03: v.co.z += 0.045 * sin(hypot(v.co.x - r, v.co.y * 1.3) * 9 + mn.noise(v.co * 1.5) * 4)
    rough(bm, 0.07, 1.8, seed); place(bm, ROCK, name, at, rot)
for k, (x, y, r, rx, ry) in enumerate(((0, 0, 1.7, 24, 6), (2.0, 0.7, 1.35, -14, 27), (-1.9, 0.8, 1.45, 10, -30), (0.5, 2.1, 1.3, -28, -4), (-0.6, -1.9, 1.2, 34, 12), (2.2, -1.5, 0.95, 12, 18))): shard('crust', r, U(0.32, 0.5), (x, y, 0.42 + 0.1 * (k == 0)), (rx, ry, U(0, 60)), 50 + k)
for k in range(17): a = U(0, tau); d = U(0.1, 1) ** 0.7 * 2.3; s = U(0.12, 0.46) * (1.25 - d / 3.4); b = split(s * U(0.8, 1.3), s, s * U(0.6, 0.95), 9, 80 + k, 2); rough(b, s * 0.12, 3, k); place(b, ROCK, 'rubble', (cos(a) * d, sin(a) * d, s * 0.25), (U(-30, 30), U(-30, 30), 0))

# ---------- machine wrecks ----------
def box(name, w, d, h, at, rot=(0, 0, 0), top=(1, 1), bev=0.03, bend=0, cuts=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: t = v.co.z + 0.5; v.co = Vector((v.co.x * w * (1 + (top[0] - 1) * t), v.co.y * d * (1 + (top[1] - 1) * t), t * h))
    if cuts: bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h * 0.5], cuts=cuts, use_grid_fill=True)
    for v in bm.verts: v.co.x += bend * (v.co.z / h) ** 2; v.co.y += bend * 0.4 * (v.co.z / h) ** 2
    if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.6], offset=bev, segments=1, affect='EDGES')
    place(bm, METAL, name, at, rot)
def pipe(name, pts, r, seg=8):
    P = [Vector(p) for p in pts]; bm = bmesh.new(); prev = None
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = t.orthogonal().normalized(); a = (Vector((0, 0, 1)) - t * t.z).normalized() if abs(t.z) < 0.9 else (Vector((1, 0, 0)) - t * t.x).normalized(); b = t.cross(a); ring = [bm.verts.new(p + (a * cos(k / seg * tau) + b * sin(k / seg * tau)) * r) for k in range(seg)]
        if prev: [bm.faces.new((prev[k], prev[(k + 1) % seg], ring[(k + 1) % seg], ring[k])) for k in range(seg)]
        else: bm.faces.new(ring[::-1])
        prev = ring
    bm.faces.new(prev); place(bm, METAL, name)
TH = 12.5; wide = lambda z: 1.75 - 0.075 * z  # a tower of four ribs and armour plates, torn open at the top
def tower(n):
    box(n, 5.2, 5.2, 0.7, (0, 0, -0.5), top=(0.94, 0.94), bev=0.08); box(n, 4.4, 4.4, 0.5, (0, 0, 0.2), top=(0.9, 0.9), bev=0.06); box(n, 1.5, 1.5, TH - 2.2, (0, 0, 0.6), top=(0.6, 0.6), bev=0.08)
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        h = (TH, TH - 2.6, TH + 1.3, TH - 4.2)[q]; box(n, 0.52, 0.52, h, (sx * wide(0), sy * wide(0), 0.4), (sy * 4.3, -sx * 4.3, 0), (0.7, 0.7), 0.05, bend=(0.5, -0.3, 0.7, 0.2)[q] * sx, cuts=5); box(n, 0.9, 0.5, 1.7, (sx * 2.25, sy * 2.25, 0), (sy * 16, -sx * 16, 45 * sx * sy), (0.5, 0.7), 0.05)
    for f in range(4):
        R = Matrix.Rotation(f * pi / 2, 4, 'Z')
        for k in range(6):
            z = 0.95 + k * 1.72; w = wide(z) - 0.34; miss = (f, k) in {(0, 4), (1, 5), (2, 3), (3, 4), (3, 5), (1, 2), (0, 5)}
            for s in (-1, 1):
                if miss and (s > 0 or k == 5): continue
                x, y = s * (w / 2 + 0.05), -wide(z) - 0.02; p = R @ Vector((x, y, z)); box(n, w - 0.16, 0.16, 1.6, p, (-4.3 + (U(-9, 3) if miss else U(-0.8, 0.8)), U(-2, 2) * (3 if miss else 0.4), f * 90), (0.95, 1), 0.035)
                if k % 2 == 0: p = R @ Vector((x, y - 0.12, z + 0.45)); box(n, w * 0.5, 0.12, 0.7, p, (-4.3, 0, f * 90), (0.85, 1), 0.025); [box(n, w * 0.36, 0.05, 0.05, R @ Vector((x, y - 0.17 + 0.075 * (q * 0.16), z + 0.55 + q * 0.16)), (-4.3, 0, f * 90), bev=0) for q in range(3)]
        for z in (2.5, 5.95, 9.4): w = wide(z); p = R @ Vector((0, -w - 0.03, z)); box(n, w * 2, 0.24, 0.2, p, (-4.3, U(-0.6, 0.6), f * 90), bev=0.03)
    for k in range(9): a = U(0, tau); z = U(6.5, 10.5); x, y = cos(a) * 0.9, sin(a) * 0.9; L = U(1.2, 3.4); out = U(0.6, 1.5); pipe(n, [(x + cos(a) * out * t ** 0.6, y + sin(a) * out * t ** 0.6, z + 0.7 * sin(t * 2.2) - L * t * t) for t in (0, 0.15, 0.3, 0.45, 0.6, 0.8, 1)], U(0.035, 0.07), 6)
    for k in range(4): a = k * pi / 2 + 0.6; pipe(n, [(cos(a) * 0.95, sin(a) * 0.95, z) for z in (0.6, 4, 8, U(9.5, 11.5))], 0.13)
    for k in range(5): a = U(0, tau); box(n, 0.09, 0.09, U(1.2, 2.6), (cos(a) * 0.5, sin(a) * 0.5, TH - 1.9), (U(-28, 28), U(-28, 28), 0), bev=0, bend=U(-0.5, 0.5), cuts=3)
    for x, y, rz in ((3.7, -1.6, 20), (-3.1, -2.8, 70), (1.2, 3.9, 130)): box(n, 1.3, 0.16, 1.6, (x, y, 0.12), (78, U(-8, 8), rz), (0.95, 1), 0.035)
tower('tower')
def rib(n, r0=7.5, seg=15):  # part of a huge ring frame, half sunk in the rock
    for i in range(seg):
        a = radians(8 + i * 11.2); a2 = a + radians(5.6); L = 2 * r0 * sin(radians(5.6)); p = Vector((cos(a) * r0, 0, sin(a) * r0 - 1.0)); rot = (0, -(a * 180 / pi + 5.6), 0)
        if i in (9,): continue
        box(n, 0.9, 1.5, L * 1.0, p, rot, bev=0.06); 
        if i % 3 != 1: q = Vector((cos(a2) * (r0 + 0.5), 0, sin(a2) * (r0 + 0.5) - 1.0)); box(n, 0.3, 1.9, L * 0.82, q - Vector((-sin(a2), 0, cos(a2))) * L * 0.41, (0, -(a2 * 180 / pi), 0), bev=0.05)
        for s in (-1, 1): q = Vector((cos(a) * (r0 - 0.5), s * 0.45, sin(a) * (r0 - 0.5) - 1.0)); box(n, 0.16, 0.2, L, q, rot, bev=0.02)
    for s in (-0.25, 0.2): pipe(n, [(cos(radians(a)) * (r0 - 0.62), s, sin(radians(a)) * (r0 - 0.62) - 1.0) for a in range(6, 104, 7)] + [(-2.6, s * 2, 4.9), (-2.9, s * 3, 3.7)], 0.07, 6)
rib('rib')

# ---------- surfaces, painted in 3D and baked to pictures ----------
def nodes(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear()
    def nd(k, ins={}, **kw):
        n = N.new('ShaderNode' + k)
        for a, v in kw.items(): setattr(n, a, v)
        for a, v in ins.items():
            if hasattr(v, 'links'): L.new(v, n.inputs[a])
            else: n.inputs[a].default_value = v
        return n
    geo = nd('NewGeometry'); P = geo.outputs['Position']; noi = lambda s, d=7, r=0.62, V=P: nd('TexNoise', {'Vector': V, 'Scale': s, 'Detail': d, 'Roughness': r}).outputs[0]; rng = lambda x, a, b, c=0.0, d=1.0: nd('MapRange', {0: x, 1: a, 2: b, 3: c, 4: d}).outputs[0]; mth = lambda op, a, b, cl=True: nd('Math', {0: a, 1: b}, operation=op, use_clamp=cl).outputs[0]
    C = lambda *v: (*[(x / 255) ** 2.2 for x in v], 1); mix = lambda f, a, b: nd('Mix', {0: f, 6: a, 7: b}, data_type='RGBA').outputs[2]; vec = lambda op, a, b: nd('VectorMath', {0: a, 1: b}, operation=op).outputs[0]
    bev = nd('Bevel', {'Radius': 0.05 if kind == 'Basalt' else 0.02}, samples=6); edge = rng(nd('VectorMath', {0: bev.outputs[0], 1: geo.outputs['Normal']}, operation='DOT_PRODUCT').outputs['Value'], 0.995, 0.86); ao = nd('AmbientOcclusion', {'Distance': 0.9}, samples=10).outputs['AO']; up = nd('SeparateXYZ', {0: bev.outputs[0]}).outputs[2]; high = nd('SeparateXYZ', {0: P}).outputs[2]; big, mid, fine, grit = noi(0.4), noi(1.9), noi(9), noi(42, 3)
    if kind == 'Basalt':
        col = mix(rng(big, 0.36, 0.64), C(88, 82, 79), C(64, 60, 60)); col = mix(mth('MULTIPLY', rng(mid, 0.46, 0.7), 0.7), col, C(112, 100, 92)); col = mix(mth('MULTIPLY', rng(noi(3.1), 0.55, 0.7), 0.6), col, C(122, 74, 54)); col = mix(mth('MULTIPLY', rng(fine, 0.5, 0.7), 0.5), col, C(48, 44, 44)); col = mix(mth('MULTIPLY', edge, 0.45), col, C(150, 136, 126))
        streak = noi(1.0, 5, 0.6, vec('MULTIPLY', P, (2.6, 2.6, 0.25))); col = mix(mth('MULTIPLY', rng(streak, 0.5, 0.72), 0.5), col, C(40, 36, 36)); ash = mth('MULTIPLY', rng(up, 0.45, 0.9), rng(mid, 0.38, 0.6)); col = mix(mth('MULTIPLY', ash, 0.75), col, C(146, 134, 124)); pit = nd('TexVoronoi', {'Vector': P, 'Scale': 17}).outputs[0]; pits = mth('MULTIPLY', rng(pit, 0.3, 0.12), rng(noi(1.4), 0.45, 0.6)); col = mix(mth('MULTIPLY', pits, 0.8), col, C(28, 25, 25)); col = mix(mth('MULTIPLY', rng(ao, 0.8, 0.15), 0.85), col, C(20, 17, 17))
        warp = vec('ADD', P, vec('MULTIPLY', nd('TexNoise', {'Vector': P, 'Scale': 1.6}).outputs[1], (0.7, 0.7, 0.7))); cr = nd('TexVoronoi', {'Vector': warp, 'Scale': 1.15}, feature='DISTANCE_TO_EDGE').outputs[0]; crack = mth('MULTIPLY', rng(cr, 0.022, 0.0), rng(mid, 0.4, 0.55)); col = mix(crack, col, C(18, 14, 14)); rgh = rng(fine, 0.3, 0.7, 0.8, 0.98); met = rng(big, 0, 1, 0, 0)
        hot = mth('MULTIPLY', nd('Attribute', attribute_name='heat').outputs['Fac'], mth('MULTIPLY', rng(cr, 0.05, 0.0), mth('MULTIPLY', rng(high, 1.1, -0.1), rng(big, 0.42, 0.55)))); hot = mth('POWER', hot, 1.5); glow = mix(hot, (0, 0, 0, 1), (1, 0.2, 0.02, 1)); hgt = mth('SUBTRACT', mth('ADD', mth('MULTIPLY', fine, 0.8), mth('MULTIPLY', grit, 0.22), False), mth('ADD', mth('MULTIPLY', pits, 0.5), crack, False), False); dist = 0.05
    else:
        paint = mth('SUBTRACT', rng(mth('ADD', mth('MULTIPLY', mid, 0.6), mth('MULTIPLY', fine, 0.4), False), 0.60, 0.46), edge); col = mix(rng(big, 0.4, 0.6), C(84, 82, 82), C(66, 60, 58)); col = mix(paint, C(96, 66, 50), col); col = mix(mth('MULTIPLY', rng(fine, 0.55, 0.7), 0.7), col, C(74, 44, 32)); col = mix(mth('MULTIPLY', edge, 0.7), col, C(168, 156, 146)); streak = noi(1.0, 5, 0.6, vec('MULTIPLY', P, (5, 5, 0.4))); col = mix(mth('MULTIPLY', rng(streak, 0.48, 0.7), 0.75), col, C(28, 24, 23)); col = mix(mth('MULTIPLY', rng(high, 9, 13), rng(mid, 0.3, 0.5)), col, C(22, 19, 18)); col = mix(mth('MULTIPLY', rng(up, 0.4, 0.9), rng(mid, 0.4, 0.55)), col, C(132, 120, 110)); col = mix(mth('MULTIPLY', rng(ao, 0.75, 0.2), 0.85), col, C(14, 12, 12))
        rgh = rng(mth('SUBTRACT', fine, mth('MULTIPLY', edge, 0.25), False), 0.2, 0.7, 0.42, 0.85); met = rng(mth('MULTIPLY', rng(up, 0.9, 0.3), rng(fine, 0.68, 0.5)), 0, 1, 0.1, 0.85); inner = nd('Attribute', attribute_name='heat').outputs['Fac']; hot = mth('MULTIPLY', inner, mth('MULTIPLY', rng(noi(1.3), 0.46, 0.6), rng(ao, 0.95, 0.35))); glow = mix(hot, (0, 0, 0, 1), (1, 0.22, 0.03, 1)); hgt = mth('ADD', mth('MULTIPLY', fine, 0.45), mth('MULTIPLY', paint, 0.25), False); dist = 0.012
    bump = nd('Bump', {'Height': hgt, 'Strength': 0.9, 'Distance': dist, 'Normal': bev.outputs[0]}); pr = nd('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.9, 'Normal': bump.outputs[0]}); orm = nd('CombineColor', {0: ao, 1: rgh, 2: met}).outputs[0]; ems = {k: nd('Emission', {0: v}).outputs[0] for k, v in (('color', col), ('glow', glow), ('orm', orm))}; ems['normal'] = pr.outputs[0]; out = nd('OutputMaterial'); img = nd('TexImage'); N.active = img; img.select = True; return m, t, ems, out, img
S.render.engine = 'CYCLES'; S.render.bake.margin = 6; parts = []; HEAT = {'crust': 1, 'boulderb': 0.8, 'rubble': 0.5, 'spire': 0.6}
def finish(kit, kind, size, small):
    names = list(kit); allbm = bmesh.new(); tag = allbm.faces.layers.int.new('piece'); ht = allbm.verts.layers.float.new('heat')
    for i, n in enumerate(names):
        for q, b in enumerate(kit[n]):
            bmesh.ops.recalc_face_normals(b, faces=b.faces) if kind != 'Basalt' or not n.startswith(('col', 'cli')) else b.normal_update(); b.transform(Matrix.Translation((i * GAP, 0, 0))); t = bpy.data.meshes.new('t'); b.to_mesh(t); k, v0 = len(allbm.faces), len(allbm.verts); allbm.from_mesh(t); allbm.faces.ensure_lookup_table(); allbm.verts.ensure_lookup_table(); bpy.data.meshes.remove(t); heat = HEAT.get(n, 0) if kind == 'Basalt' else float(n == 'tower' and q == 2)
            for f in allbm.faces[k:]: f[tag] = i
            for v in allbm.verts[v0:]: v[ht] = heat
    me = bpy.data.meshes.new(kind); allbm.to_mesh(me); ob = bpy.data.objects.new(kind, me); S.collection.objects.link(ob); bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True); m, t, ems, out, img = nodes(kind); me.materials.append(m)
    bpy.ops.object.shade_smooth_by_angle(angle=radians(38)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=radians(62), island_margin=0.0008); bpy.ops.object.mode_set(mode='OBJECT'); T = {}
    for key, sam in (('color', 4), ('orm', 3), ('glow', 2), ('normal', 3)):
        z = size if key in ('color', 'normal') else small; im = bpy.data.images.new(f'{kind}_{key}', z, z); im.colorspace_settings.name = 'sRGB' if key in ('color', 'glow') else 'Non-Color'; img.image = im; S.cycles.samples = sam; t.links.new(ems[key], out.inputs[0]); bpy.ops.object.bake(type='NORMAL' if key == 'normal' else 'EMIT'); im.pack(); T[key] = im; print('BAKED', kind, key, flush=True)
    f = bpy.data.materials.new(kind + ' baked'); f.use_nodes = True; t = f.node_tree; pr = t.nodes['Principled BSDF']; pr.inputs['Emission Strength'].default_value = 1; tx = {}
    for k in T: tx[k] = t.nodes.new('ShaderNodeTexImage'); tx[k].image = T[k]
    t.links.new(tx['color'].outputs[0], pr.inputs['Base Color']); t.links.new(tx['glow'].outputs[0], pr.inputs['Emission Color']); sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(tx['orm'].outputs[0], sp.inputs[0]); t.links.new(sp.outputs[1], pr.inputs['Roughness']); t.links.new(sp.outputs[2], pr.inputs['Metallic']); n = t.nodes.new('ShaderNodeNormalMap'); t.links.new(tx['normal'].outputs[0], n.inputs['Color']); t.links.new(n.outputs[0], pr.inputs['Normal']); me.materials.clear(); me.materials.append(f)
    for i, nme in enumerate(names):
        q = me.copy(); q.name = nme; b = bmesh.new(); b.from_mesh(q); l = b.faces.layers.int['piece']; bmesh.ops.delete(b, geom=[x for x in b.faces if x[l] != i], context='FACES'); b.transform(Matrix.Translation((-i * GAP, 0, 0))); b.to_mesh(q); b.free(); o = bpy.data.objects.new(nme, q); S.collection.objects.link(o); parts.append(o); print('TRIS', nme, sum(len(p.vertices) - 2 for p in q.polygons), flush=True)
    bpy.data.objects.remove(ob)
finish(ROCK, 'Basalt', 2048, 1024); finish(METAL, 'Wreck', 1024, 1024)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in parts]; bpy.context.view_layer.objects.active = parts[0]; bpy.ops.export_scene.gltf(filepath=f'{OUT}/basalt.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=84)
AT = {'columnsa': (-7, 0), 'columnsb': (0, -2), 'cliffa': (-13, 15), 'cliffb': (7, 15), 'bouldera': (-11.5, -4), 'boulderb': (4.5, -4), 'boulderc': (-3, -5.5), 'spire': (17, 8), 'crust': (8.5, -3), 'rubble': (1.5, -6.5), 'tower': (13, 1), 'rib': (23, 4)}
for o in parts: o.location = (*AT[o.name], 0)
g = bpy.data.meshes.new('Ground'); g.from_pydata([(-80, -40, 0), (90, -40, 0), (90, 80, 0), (-80, 80, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('Ground', g); S.collection.objects.link(go); gm = bpy.data.materials.new('Ground'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (0.05, 0.04, 0.038, 1); g.materials.append(gm)
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); S.collection.objects.link(cam); S.camera = cam; cam.data.lens = 26; cam.location = (4, -22, 5); cam.rotation_euler = (radians(86), 0, 0); sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 4; sun.data.color = (1, 0.8, 0.62); sun.rotation_euler = (radians(52), 0, radians(38)); S.collection.objects.link(sun); w = bpy.data.worlds.new('Sky'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.42, 0.42, 1)
S.cycles.samples = 16; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 1400, 620; S.view_settings.view_transform = 'AgX'; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/basalt.blend', compress=True); S.render.filepath = f'{OUT}/basalt.png'; bpy.ops.render.render(write_still=True); print('DONE', flush=True)
