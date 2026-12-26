"""The Core's skyline: seven skyscrapers, the Core tower and the curved plaza building.
Run: blender -b -P city.py -- <blend folder> <output folder>. Walls use the pictures made by facades.py (1 unit of UV = 16 m).
Colour names on the parts (stone, brick, curtain, fins, trim, metal, dark, blue, warm) are swapped for the game's own materials."""
import bpy, sys, os, random
from math import sin, cos, pi, tau, radians, hypot, atan2
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); random.seed(8); U = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; NAMES = ['stone', 'brick', 'curtain', 'fins', 'trim', 'metal', 'dark', 'blue', 'warm']; COLS = dict(stone=4, brick=4, curtain=8, fins=8); MAT = {}
for n in NAMES:
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; f = f'{OUT}/{n}_color.webp'
    if os.path.exists(f): a = t.nodes.new('ShaderNodeTexImage'); a.image = bpy.data.images.load(f); a.image.alpha_mode = 'CHANNEL_PACKED'; t.links.new(a.outputs[0], p.inputs['Base Color'])
    else: c = dict(metal=(0.3, 0.33, 0.4, 1), dark=(0.05, 0.06, 0.09, 1), blue=(0.1, 0.4, 1, 1), warm=(1, 0.5, 0.2, 1)).get(n, (0.4, 0.38, 0.34, 1)); p.inputs['Base Color'].default_value = c; n in ('blue', 'warm') and (setattr(p.inputs['Emission Color'], 'default_value', c), setattr(p.inputs['Emission Strength'], 'default_value', 5))
    MAT[n] = m

class Build:
    def __init__(s, name): s.name, s.v, s.f, s.uv, s.m = name, [], [], [], []
    def face(s, p, uv, m): o = len(s.v); s.v += [tuple(q) for q in p]; s.uv += uv; s.f.append(tuple(range(o, o + len(p)))); s.m.append(NAMES.index(m))
    def wall(s, a, b, z0, z1, m, a1=None, b1=None):  # a..b runs anticlockwise seen from above; whole windows only
        a1, b1 = a1 or a, b1 or b; L = hypot(b[0] - a[0], b[1] - a[1]); k = COLS.get(m)
        if k: n = max(1, round(L * k / 16)); u0 = random.randrange(40); u1 = u0 + n / k; v0 = random.randrange(40); v1 = v0 + max(1, round((z1 - z0) / 4)) / 4
        else: u0, v0, u1, v1 = 0, 0, L / 16, (z1 - z0) / 16
        s.face([(*a, z0), (*b, z0), (*b1, z1), (*a1, z1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], m)
    def cap(s, poly, z, m, down=False): p = [(*q, z) for q in poly]; s.face(p[::-1] if down else p, [(q[0] / 16, q[1] / 16) for q in (p[::-1] if down else p)], m)
    def prism(s, poly, z0, z1, m, top='trim', to=None, under=False):
        to = to or poly; n = len(poly); [s.wall(poly[i], poly[(i + 1) % n], z0, z1, m, to[i], to[(i + 1) % n]) for i in range(n)]
        if top: s.cap(to, z1, top)
        if under: s.cap(poly, z0, m if m not in COLS else 'trim', True)
    def ring(s, poly, z, h, out, m='trim'): s.prism(grow(poly, out), z, z + h, m, m, None, True)
    def box(s, x, y, z, w, d, h, m, r=0): c, q = cos(r), sin(r); s.prism([(x + a * w / 2 * c - b * d / 2 * q, y + a * w / 2 * q + b * d / 2 * c) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], z, z + h, m, m)
    def beam(s, a, b, w, m):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); x = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized() * w / 2; y = d.cross(x).normalized() * w / 2; L = (b - a).length / 16; q = [x + y, x - y, -x - y, -x + y]
        for i in range(4): s.face([a + q[i], b + q[i], b + q[(i + 1) % 4], a + q[(i + 1) % 4]][::-1], [(0, 0), (L, 0), (L, w / 16), (0, w / 16)], m)
    def rail(s, poly, z, m='trim', h=1.1, out=0): n = len(poly); g = grow(poly, out); [s.wall(g[i], g[(i + 1) % n], z, z + h, m) or s.wall(grow(g, -0.35)[(i + 1) % n], grow(g, -0.35)[i], z, z + h, m) or s.face([(*g[i], z + h), (*g[(i + 1) % n], z + h), (*grow(g, -0.35)[(i + 1) % n], z + h), (*grow(g, -0.35)[i], z + h)], [(0, 0), (1, 0), (1, .02), (0, .02)], m) for i in range(n)]
    def plant(s, w, d, z, n=6):  # rooftop machinery
        s.box(0, 0, z, w * 0.42, d * 0.36, 4.2, 'trim'); s.box(w * 0.05, 0, z + 4.2, w * 0.2, d * 0.2, 1.6, 'metal')
        for i in range(n):
            x, y = U(-0.42, 0.42) * w, U(-0.42, 0.42) * d
            if abs(x) < w * 0.26 and abs(y) < d * 0.23: y = d * 0.34 * (1 if y > 0 else -1)
            s.box(x, y, z, U(1.4, 3.4), U(1.4, 2.8), U(1.0, 2.2), pick(('metal', 'metal', 'dark')))
        s.box(w * 0.12, d * 0.05, z + 5.8, 0.18, 0.18, U(6, 13), 'metal')
    def done(s, x=0, smooth=False):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', [c for f in s.f for i in f for c in s.uv[i]]); me.polygons.foreach_set('material_index', s.m); [me.materials.append(MAT[n]) for n in NAMES]
        ob = bpy.data.objects.new(s.name, me); S.collection.objects.link(ob); ob.location.x = x; bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.material_slot_remove_unused(); ob.select_set(False); print('TRIS', s.name, sum(len(f) - 2 for f in s.f), flush=True); return ob
pick = random.choice; rect = lambda w, d, x=0, y=0: [(x - w / 2, y - d / 2), (x + w / 2, y - d / 2), (x + w / 2, y + d / 2), (x - w / 2, y + d / 2)]
ngon = lambda n, r, a=0: [(cos(a + i / n * tau) * r, sin(a + i / n * tau) * r) for i in range(n)]
cham = lambda w, d, c, x=0, y=0: [(x + a, y + b) for a, b in ((-w / 2 + c, -d / 2), (w / 2 - c, -d / 2), (w / 2, -d / 2 + c), (w / 2, d / 2 - c), (w / 2 - c, d / 2), (-w / 2 + c, d / 2), (-w / 2, d / 2 - c), (-w / 2, -d / 2 + c))]
def grow(p, k):
    n = len(p); o = []
    for i in range(n):
        a, b, c = Vector(p[i - 1]), Vector(p[i]), Vector(p[(i + 1) % n]); d0, d1 = (b - a).normalized(), (c - b).normalized(); n0, n1 = Vector((d0.y, -d0.x)), Vector((d1.y, -d1.x)); m = (n0 + n1).normalized(); o.append(tuple(b + m * k / max(0.3, m.dot(n0))))
    return o
towers = []
b = Build('t_deco'); z = 0  # stepped stone tower with a crown
for w, h, c in ((40, 60, 0), (32, 72, 4), (24, 56, 4), (16, 28, 0)):
    p = cham(w, w, c) if c else rect(w, w); b.prism(p, z, z + h, 'stone'); z += h; b.ring(p, z - 0.4, 1.0, 0.7); b.rail(p, z + 0.6, out=0.3)
    for k in range(4): a = k * pi / 2; [b.box(cos(a) * w / 2 - sin(a) * o, sin(a) * w / 2 + cos(a) * o, z - h * 0.5, 1.2, 1.2, h * 0.5 + 5, 'trim', a) for o in (-w * 0.25, w * 0.25)]
for i, (r, h) in enumerate(((7, 9), (5, 8), (3, 9))): b.prism(ngon(8, r, pi / 8), z, z + h, 'fins' if i < 2 else 'metal', 'trim', ngon(8, r * 0.82, pi / 8)); b.ring(ngon(8, r, pi / 8), z - 0.3, 0.6, 0.3, 'warm'); z += h
b.prism(ngon(6, 1.1), z, z + 34, 'metal', 'metal', ngon(6, 0.12)); towers.append(b)
b = Build('t_slab'); p = cham(44, 24, 4); b.prism(cham(52, 32, 0.5), 0, 16, 'fins'); b.rail(cham(52, 32, 0.5), 16); b.prism(p, 16, 200, 'curtain', None)  # glass slab with a cut-off top
for z in range(40, 200, 40): b.ring(p, z - 0.8, 1.6, 0.35, 'metal')
t = [(x, y) for x, y in p]; n = len(p); zt = lambda q: 200 + (q[0] + 22) * 0.55
for i in range(n): a, c = p[i], p[(i + 1) % n]; b.face([(*a, 200), (*c, 200), (*c, zt(c)), (*a, zt(a))], [(0, 0), (1, 0), (1, .5), (0, .5)], 'curtain' if i in (0, 4) else 'metal')
b.face([(*q, zt(q)) for q in p], [(q[0] / 16, q[1] / 16) for q in p], 'dark'); [b.beam((s_ * 18, y, z0), (-s_ * 18, y, z0 + 46), 0.9, 'metal') for y in (-12.2, 12.2) for z0, s_ in ((16, 1), (62, -1), (108, 1), (154, -1))]; towers.append(b)
b = Build('t_brick')  # older brick block with a water tank
for x, y, w, d, h, z0 in ((0, 0, 36, 28, 72, 0), (-5, 0, 24, 24, 92, 72), (3, 1, 16, 16, 112, 92)):
    p = rect(w, d, x, y); b.prism(p, z0, h, 'brick'); b.ring(p, h - 1.0, 0.7, 0.5); b.ring(p, h - 0.3, 0.6, 1.1); b.rail(p, h + 0.3, 'brick', out=0.1)
T_ = lambda p: [(x + 3, y + 1) for x, y in p]
b.prism(T_(ngon(12, 2.6, 0)), 117, 122, 'dark', None); b.prism(T_(ngon(12, 2.8, 0)), 122, 124.2, 'metal', None, T_(ngon(12, 0.1))); [b.box(cos(a) * 2 + 3, sin(a) * 2 + 1, 112, 0.25, 0.25, 5, 'metal') for a in (0.8, 2.4, 3.9, 5.5)]; [b.box(U(6, 16), U(-10, 10), 72.2, U(2, 4), U(2, 3), 1.8, 'metal') for _ in range(5)]
for f in range(2, 17, 1): b.box(-14, -14.8, f * 4 + 4.3, 5, 1.5, 0.15, 'metal'); b.box(-14, -15.5, f * 4 + 4.45, 5, 0.06, 1.0, 'dark'); f % 2 and b.beam((-16, -15, f * 4 + 4.4), (-12, -15, f * 4 + 8.3), 0.3, 'metal')  # fire escape
towers.append(b)
b = Build('t_round'); z = 0  # ribbed drum with lit lobbies
for r, h in ((20, 72), (18.5, 64), (16.5, 60), (13.5, 36)):
    p = ngon(20, r); b.prism(p, z, z + h, 'fins'); z += h; b.prism(ngon(20, r - 1.4), z, z + 4, 'warm' if h == 64 else 'curtain', None); [b.beam((cos(a) * (r - 0.7), sin(a) * (r - 0.7), z), (cos(a) * (r - 1.6), sin(a) * (r - 1.6), z + 4), 0.6, 'trim') for a in [i / 10 * tau for i in range(10)]]; b.ring(ngon(20, r), z - 0.3, 0.6, 0.6, 'metal'); z += 4; b.ring(ngon(20, r - 1), z - 0.2, 0.7, 0.6)
b.plant(16, 16, z, 5); b.prism(ngon(6, 0.8), z, z + 40, 'metal', 'metal', ngon(6, 0.1)); towers.append(b)
b = Build('t_twin')  # two slabs and a bridge
for x, h, m in ((-13, 168, 'curtain'), (13, 132, 'stone')):
    p = rect(16, 28, x); b.prism(p, 12, h, m); b.ring(p, h - 0.5, 1.2, 0.5, 'metal' if x < 0 else 'trim'); b.rail(p, h + 0.7, out=0.2); [b.box(x + U(-5, 5), U(-10, 10), h, U(2, 5), U(2, 5), U(1.5, 4), pick(('metal', 'trim'))) for _ in range(4)]; b.box(x, 14.5, 12, 3, 1.2, h - 6, 'trim'); b.box(x, -14.5, 12, 3, 1.2, h - 6, 'trim')
b.prism(rect(48, 34), 0, 12, 'fins'); b.rail(rect(48, 34), 12); b.prism(rect(12, 10), 84, 92, 'curtain', 'metal', None, True); b.ring(rect(10, 10), 83, 1, 0.4, 'blue'); towers.append(b)
b = Build('t_twist'); n = 26; b.prism(ngon(4, 26, pi / 4), 0, 12, 'stone'); b.rail(ngon(4, 26, pi / 4), 12)  # floors that turn as they rise
for i in range(n): a = pi / 4 + i * radians(3.4); w = 32 - i * 0.32; c, q = cos(a - pi / 4), sin(a - pi / 4); p = [(x * c - y * q, x * q + y * c) for x, y in cham(w, w, 5)]; z = 12 + i * 8; b.prism(p, z, z + 7.5, 'curtain', None); b.ring(p, z + 7.5, 0.5, 0.55, 'trim')
b.prism(p, z + 8, z + 14, 'fins'); b.prism(grow(p, -3), z + 14, z + 19, 'metal'); b.ring(p, z + 13.6, 0.5, 0.3, 'blue'); towers.append(b)
b = Build('t_homes'); p = rect(28, 20); H = 104; b.prism(p, 0, H, 'brick'); b.ring(p, H - 0.4, 0.9, 0.7)  # flats with balconies
for f in range(1, 26):
    z = f * 4 + 0.35
    for y in (-1, 1):
        for x in (-9.5, 9.5) if f % 2 else (-9.5, 0, 9.5): b.box(x, y * 10.9, z, 6.4, 1.8, 0.22, 'trim'); b.box(x, y * 11.75, z + 0.22, 6.4, 0.07, 1.0, 'dark')
b.prism(rect(20, 12), H, H + 12, 'curtain'); b.ring(rect(20, 12), H + 12, 0.7, 1.5); b.rail(p, H + 0.5); b.plant(16, 10, H + 12.7, 3); towers.append(b)
obs = [t.done(i * 70) for i, t in enumerate(towers)]

# ---------- the Core tower, 340 m: eight curved blades hold a glass shaft ----------
b = Build('core'); z = 22; O = lambda r: ngon(16, r, pi / 16)
for i, (r0, r1, h) in enumerate(((17, 15, 80), (14.5, 12.5, 72), (12, 9.8, 64), (9.2, 6.6, 52))):
    b.prism(O(r0), z, z + h, 'curtain' if i % 2 == 0 else 'fins', 'trim', O(r1)); z += h; b.prism(O(r1 + 1.2), z - 5, z - 1, 'dark', 'metal', O(r1 + 2.0), True); b.ring(O(r1 + 1.9), z - 1, 0.35, 0.1, 'blue'); b.ring(O(r1 + 1.6), z - 0.6, 0.8, 0.3, 'metal'); b.ring(O(r1 + 1.1), z - 5.3, 0.3, 0.1, 'warm')
for k in range(8):
    a = k / 8 * tau + pi / 8; c, q = cos(a), sin(a); tip = [250, 196, 224, 172][k % 4]; M = 22; W = lambda t: 1.5 * (1 - 0.75 * t); IN = lambda t: 15.8 - 9.0 * t ** 1.1 * tip / 250; EX = lambda t: 9.5 * (1 - t) ** 1.7 + 1.0; pt = lambda r, o, z: (c * r - q * o, q * r + c * o, z)
    for j in range(M):
        t0, t1 = j / M, (j + 1) / M; z0, z1 = 14 + t0 * tip, 14 + t1 * tip; i0, i1, e0, e1, w0, w1 = IN(t0), IN(t1), IN(t0) + EX(t0), IN(t1) + EX(t1), W(t0), W(t1); L = tip / M / 16
        for s_ in (-1, 1): f = [pt(i0, s_ * w0, z0), pt(e0, s_ * w0 * 0.6, z0), pt(e1, s_ * w1 * 0.6, z1), pt(i1, s_ * w1, z1)]; uv = [(0, t0 * tip / 16), (EX(t0) / 16, t0 * tip / 16), (EX(t1) / 16, t1 * tip / 16), (0, t1 * tip / 16)]; b.face(f if s_ < 0 else f[::-1], uv if s_ < 0 else uv[::-1], 'metal')
        b.face([pt(e0, -w0 * 0.6, z0), pt(e0, w0 * 0.6, z0), pt(e1, w1 * 0.6, z1), pt(e1, -w1 * 0.6, z1)], [(0, j * L), (.1, j * L), (.1, j * L + L), (0, j * L + L)], 'dark'); g = 0.16; b.face([pt(e0 + .06, -g, z0), pt(e0 + .06, g, z0), pt(e1 + .06, g, z1), pt(e1 + .06, -g, z1)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'blue')
        if j and j % 4 == 0 and t0 < 0.8: b.beam(pt(IN(t0) - 1.5, 0, z0), pt(IN(t0) + 1.5, 0, z0), 2.2 * (1 - t0) + .8, 'dark')
for k in range(12): a = k / 12 * tau; b.beam((cos(a) * 7.4, sin(a) * 7.4, z), (cos(a) * 3.4, sin(a) * 3.4, z + 22), 0.55, 'metal')
b.prism(ngon(12, 4.2), z, z + 18, 'warm', None, ngon(12, 2.2)); b.ring(ngon(12, 5.6), z + 10, 0.5, 0.3, 'metal'); b.prism(ngon(8, 1.9), z + 18, z + 78, 'metal', 'metal', ngon(8, 0.12)); b.ring(ngon(8, 1.6), z + 30, 0.4, 0.3, 'blue')
for r, z0, h, m in ((45, 0, 7, None), (41, 8.2, 8, 'fins'), (35, 17.4, 5, 'curtain')):  # round terraces with a colonnade
    p = ngon(64, r - 0.4); q = ngon(64, r - (3 if m is None else 0.4))
    if m: b.prism(p, z0, z0 + h, m)
    else: b.prism(q, z0, z0 + h, 'trim', None); [b.prism([(cos(a) * (r - 1) + x, sin(a) * (r - 1) + y) for x, y in ngon(8, 0.55)], 0, h, 'trim', None, [(cos(a) * (r - 1) + x, sin(a) * (r - 1) + y) for x, y in ngon(8, 0.45)]) for a in [k / 48 * tau for k in range(48)]]
    b.ring(ngon(64, r), z0 + h, 0.5, 0.1); b.ring(ngon(64, r), z0 + h + 0.5, 0.7, 0.8); b.ring(ngon(64, r), z0 + h + 0.72, 0.14, 0.86, 'blue'); b.rail(ngon(64, r), z0 + h + 1.2, 'dark', 1.0, 0.4)
obs.append(b.done(560))

# ---------- the curved plaza building: 12 bays. Polar: a = angle from the middle, r = distance from the plaza's centre ----------
b = Build('plaza'); SP, BN = 1.44, 12; da = SP / BN; P = lambda a, r: (sin(a) * r, -cos(a) * r)  # faces the centre, which is at the origin
def bend(a0, a1, r0, r1, z0, z1, m, n=1, ends=False, sill=True):  # curved bar; r0 is the side you see
    for i in range(n):
        p, q = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; b.wall(P(q, r0), P(p, r0), z0, z1, m); f = lambda z, dn: b.face([(*P(x, r), z) for x, r in (((p, r0), (p, r1), (q, r1), (q, r0)) if dn else ((p, r0), (q, r0), (q, r1), (p, r1)))][::-1], [(p * 4, r0 / 16), (q * 4, r0 / 16), (q * 4, r1 / 16), (p * 4, r1 / 16)], 'trim' if m in COLS else m); f(z1, False); sill and f(z0, True)
    if ends: [b.wall(P(x, r1 if e else r0), P(x, r0 if e else r1), z0, z1, m) for x, e in ((a0, 0), (a1, 1))]
E0, E1 = -SP / 2, SP / 2; full = lambda *k, **o: bend(E0, E1, *k, n=48, ends=True, **o)
full(61.6, 80, 0, 0.12, 'trim', sill=False); full(61.5, 63, 5.35, 5.6, 'trim'); full(61.2, 63, 5.6, 6.0, 'trim'); full(61.45, 62, 5.42, 5.5, 'warm')
for lo, hi, r, m, top in ((6, 14, 62.2, 'stone', 1), (15.2, 27.2, 66.5, 'stone', 1)):
    for k in range(BN * 2): a = E0 + SP * k / (BN * 2); b.wall(P(a + da / 2, r), P(a, r), lo, hi, m)
    for x, e in ((E0, 0), (E1, 1)): b.wall(P(x, 80 if e else r), P(x, r if e else 80), lo, hi, m)
    full(r - 0.35, 80, hi, hi + 0.35, 'trim'); full(r - 0.9, 80, hi + 0.35, hi + 0.75, 'trim'); full(r - 0.62, 80, hi + 0.75, hi + 1.2, 'trim'); full(r - 0.93, r - 0.86, hi + 0.5, hi + 0.6, 'blue')
    for k in range(BN * 6): a = E0 + SP * (k + 0.5) / (BN * 6); bend(a - 0.0026, a + 0.0026, r - 0.7, r, hi, hi + 0.35, 'trim', ends=True)  # brackets
    for k in range(BN * 8): a = E0 + SP * (k + 0.5) / (BN * 8); bend(a - 0.0012, a + 0.0012, r - 0.45, r - 0.33, hi + 1.2, hi + 2.05, 'trim', ends=True, sill=False)  # balusters
    full(r - 0.5, r - 0.25, hi + 2.05, hi + 2.2, 'trim')
for k in range(BN + 1):  # piers between the shops, then tall pilasters
    a = E0 + SP * k / BN; h = lambda w, r0, z0, z1, m='trim': bend(max(E0, a - w / 124), min(E1, a + w / 124), r0, 63, z0, z1, m, ends=True, sill=z0 > 1); h(0.95, 61.35, 0, 0.7); h(0.75, 61.5, 0.7, 4.9); h(0.95, 61.35, 4.9, 5.35); h(0.8, 61.75, 6, 13.2); h(1.0, 61.6, 13.2, 14)
    q = lambda w, r0, z0, z1: bend(max(E0, a - w / 133), min(E1, a + w / 133), r0, 67, z0, z1, 'trim', ends=True); q(0.8, 66.05, 15.2, 26.5); q(1.0, 65.9, 26.5, 27.2)
    if k < BN:
        c = a + da / 4  # in front of one window
        if k % 2 == 0: bend(c - 0.024, c + 0.024, 60.9, 62.2, 9.75, 9.95, 'trim', ends=True); bend(c - 0.024, c + 0.024, 60.9, 60.96, 10.9, 10.97, 'dark', ends=True); [bend(c + e * 0.024 / 14 - 0.0002, c + e * 0.024 / 14 + 0.0002, 60.9, 60.94, 9.95, 10.9, 'dark', ends=True, sill=False) for e in range(-14, 15)]; [bend(c + e * 0.0238 - 0.0004, c + e * 0.0238 + 0.0004, 60.9, 62.2, 10.9, 10.97, 'dark', ends=True) for e in (-1, 1)]
        bend(c - 0.03, c + 0.03, 70, 74, 28.4, 28.4 + [2.2, 3.4, 1.6][k % 3], pick(('metal', 'dark', 'trim')), ends=True)
b.prism([P(a, 78) for a in (-0.25, 0.25)] + [P(a, 71) for a in (0.25, -0.25)][:2], 28.4, 32.4, 'curtain'); full(79.6, 80, 0, 28.4, 'trim'); obs.append(b.done(700))
bpy.ops.object.select_all(action='DESELECT'); xs = [o.location.x for o in obs]
for o in obs: o.select_set(True); o.location.x = 0
bpy.context.view_layer.objects.active = obs[0]
for m in MAT.values():  # the game supplies the pictures; keep this file small
    for l in list(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].links): m['img'] = l.from_node.name; m.node_tree.links.remove(l)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/city.glb', export_format='GLB', use_selection=True)
for m in MAT.values():
    if 'img' in m: m.node_tree.links.new(m.node_tree.nodes[m['img']].outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
for o, x in zip(obs, xs): o.location.x = x
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); S.collection.objects.link(cam); S.camera = cam; cam.data.clip_end = 3000; cam.data.lens = 30; sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (radians(52), 0, radians(35)); S.collection.objects.link(sun); w = bpy.data.worlds.new('Sky'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.4, 0.5, 0.7, 1)
S.render.engine = 'CYCLES'; S.cycles.samples = 4; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; [bpy.data.images[i].pack() for i in [x.name for x in bpy.data.images if x.source == 'FILE']]; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/city.blend', compress=True)
for nm, loc, rot, res in (('city', (260, -520, 130), 90, (1500, 640)), ('plaza', (700, 0, 9), 92, (1500, 500))): cam.location = loc; cam.rotation_euler = (radians(rot), 0, pi if nm == 'plaza' else 0); cam.data.lens = 30 if nm == 'city' else 24; S.render.resolution_x, S.render.resolution_y = res; S.render.filepath = f'{OUT}/{nm}.png'; bpy.ops.render.render(write_still=True)
print('DONE', flush=True)
