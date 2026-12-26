"""Shared by city.py and street.py: walls with whole windows, ledges, beams and boxes. 1 unit of UV = 16 m of wall."""
import bpy, sys, os, random
from math import sin, cos, pi, tau, radians, hypot, atan2
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); random.seed(8); U = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; NAMES = ['stone', 'brick', 'curtain', 'fins', 'trim', 'metal', 'dark', 'blue', 'warm', 'red', 'pink', 'seat', 'awning', 'ad', 'tarmac']; COLS = dict(stone=4, brick=4, curtain=8, fins=8); MAT = {}
for n in NAMES:
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; f = f'{OUT}/{n}_color.webp'
    if os.path.exists(f): a = t.nodes.new('ShaderNodeTexImage'); a.image = bpy.data.images.load(f); a.image.alpha_mode = 'CHANNEL_PACKED'; t.links.new(a.outputs[0], p.inputs['Base Color'])
    else: c = dict(metal=(0.3, 0.33, 0.4, 1), dark=(0.05, 0.06, 0.09, 1), blue=(0.1, 0.4, 1, 1), warm=(1, 0.5, 0.2, 1), red=(1, 0.06, 0.1, 1), pink=(1, 0.1, 0.5, 1), seat=(0.05, 0.12, 0.35, 1), awning=(0.35, 0.05, 0.05, 1), ad=(0.2, 0.3, 0.6, 1), tarmac=(0.05, 0.05, 0.06, 1)).get(n, (0.4, 0.38, 0.34, 1)); p.inputs['Base Color'].default_value = c; n in ('blue', 'warm', 'red', 'pink') and (setattr(p.inputs['Emission Color'], 'default_value', c), setattr(p.inputs['Emission Strength'], 'default_value', 5))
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
