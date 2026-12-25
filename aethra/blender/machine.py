"""Builds Oblivion's machines in Blender, bakes their textures, and saves a .blend and a .glb.
Run: blender -b -P machine.py -- drone|warden <blend folder> <glb folder> [texture size]
Front of the machine is -Y in Blender (+Z in the game). Its body radius is about 0.8 m."""
import bpy, bmesh, sys, os, random
from math import sin, cos, pi, radians, tau
from mathutils import Vector, Matrix, Euler
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
KIND, BLEND, GLB = A[0], os.path.abspath(A[1]), os.path.abspath(A[2]); SIZE = int(A[3]) if len(A) > 3 else 2048
BOSS = KIND == 'warden'; random.seed(11 if BOSS else 4)
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
PAINT, STEEL, DARK, HOT, ACCENT = range(5); parts = []

def put(bm, mat, bevel=0.007, seg=2, smooth=35, name='part'):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o['mat'] = mat
    if bevel:
        m = o.modifiers.new('Bevel', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = radians(38); m.use_clamp_overlap = True
    o['smooth'] = smooth; parts.append(o); return o

def shell(th, ph, r):  # a point on the body: th = angle away from the front, ph = angle around it
    return Vector((sin(th) * cos(ph) * 0.98, -cos(th) * 1.0, sin(th) * sin(ph) * 0.84)) * 0.72 * r

def plate(t0, t1, p0, p1, r=1.0, thick=0.05, step=0.018, n=4, m=7, mat=PAINT):  # one armour plate with a raised centre
    bm = bmesh.new(); g = []; cut = 0.22
    for i in range(n + 1):
        row = []
        for j in range(m + 1):
            u, v = i / n, j / m; e = max(0, abs(u - 0.5) * 2 - (1 - cut)) / cut; pinch = 1 - 0.10 * e  # corners cut back a little
            row.append(bm.verts.new(shell(radians(t0 + (t1 - t0) * u), radians(p0 + (p1 - p0) * (0.5 + (v - 0.5) * pinch)), r)))
        g.append(row)
    fs = [[bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1])) for j in range(m)] for i in range(n)]
    inner = [fs[i][j] for i in range(1, n - 1) for j in range(1, m - 1)]
    if step:
        bmesh.ops.inset_region(bm, faces=inner, thickness=0.012, depth=0); up = step
        for v in {v for f in inner for v in f.verts}: v.co += v.co.normalized() * up
    ex = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    for v in [e for e in ex['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co -= v.co.normalized() * thick
    return put(bm, mat, 0.007, 1)

def lathe(prof, at=(0, 0, 0), rot=(0, 0, 0), mat=STEEL, seg=32, bevel=0.005, scale=1):  # profile of (radius, forward distance)
    bm = bmesh.new(); rings = []
    for r, y in prof: rings.append([bm.verts.new((r * cos(k / seg * tau), -y, r * sin(k / seg * tau))) for k in range(seg)] if r > 1e-5 else [bm.verts.new((0, -y, 0))])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            q = [a[k % len(a)], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k % len(b)]]; q = list(dict.fromkeys(q))
            if len(q) > 2: bm.faces.new(q)
    bm.transform(Matrix.LocRotScale(Vector(at), Euler([radians(x) for x in rot]), Vector((scale,) * 3))); return put(bm, mat, bevel, 1)

def box(w, d, h, at, rot=(0, 0, 0), top=(1, 1), shift=(0, 0), mat=PAINT, bevel=0.012, inset=0):  # a tapered block, optionally with a sunken face each side
    bm = bmesh.new(); c = []
    for z, (sx, sy), (ox, oy) in ((-h / 2, (1, 1), (0, 0)), (h / 2, top, shift)): c.append([bm.verts.new((x * w / 2 * sx + ox, y * d / 2 * sy + oy, z)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    bm.faces.new(c[0][::-1]); bm.faces.new(c[1]); side = [bm.faces.new((c[0][k], c[0][(k + 1) % 4], c[1][(k + 1) % 4], c[1][k])) for k in range(4)]
    side = [f for f in side if min(e.calc_length() for e in f.edges) > inset * 2.6]  # skip edges too thin to hold a sunken panel
    if inset and side: bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.inset_individual(bm, faces=side, thickness=inset, depth=0); bmesh.ops.inset_individual(bm, faces=side, thickness=0.004, depth=-inset * 0.45)
    bm.transform(Matrix.LocRotScale(Vector(at), Euler([radians(x) for x in rot]), None)); return put(bm, mat, bevel, 1)

def bolt(p, n, r=0.014, h=0.012):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r, radius2=r * 0.86, depth=h); bm.transform(Matrix.Translation(p) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4()); return put(bm, STEEL, 0)

def hose(pts, r=0.022, mat=DARK, rings=True):
    cu = bpy.data.curves.new('hose', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.resolution_u = 7; s = cu.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for b, p in zip(s.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('hose', cu); scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    m = bpy.data.objects.new('hose', me); scene.collection.objects.link(m); m['mat'] = mat; m['smooth'] = 60; parts.append(m)
    if rings:
        for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])): d = (Vector(q) - Vector(p)).normalized(); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=r * 1.5, radius2=r * 1.3, depth=r * 2.6); bm.transform(Matrix.Translation(Vector(p) + d * r) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); put(bm, STEEL, 0.003, 1)

# ---------- body ----------
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1); bm.transform(Matrix.Rotation(pi / 2, 4, 'X'))
for v in bm.verts: v.co = Vector((v.co.x * 0.98, v.co.y, v.co.z * 0.84)) * 0.72 * 0.91
put(bm, DARK, 0)
for t0, t1, n, off in ((36, 66, 6, 0), (69.5, 106, 8, 22.5), (109.5, 146, 6, 30)):
    for k in range(n):
        a0 = off + k * 360 / n; mid = (a0 + 180 / n) % 360; gap = 2.2
        side = n == 8 and (min(mid, 360 - mid) < 12 or abs(mid - 180) < 12)
        if side: continue  # the shoulders sit here
        r = 1.0 + (0.035 if n == 8 else 0) + random.uniform(-0.008, 0.008); plate(t0, t1, a0 + gap, a0 + 360 / n - gap, r, mat=ACCENT if (n, k) in ((6, 1), (8, 2), (8, 6), (6, 4)) else PAINT)
        for th, ph in ((t0 + 3.2, a0 + gap + 4.5), (t1 - 3.2, a0 + gap + 4.5), (t0 + 3.2, a0 + 360 / n - gap - 4.5), (t1 - 3.2, a0 + 360 / n - gap - 4.5)): p = shell(radians(th), radians(ph), r + 0.004); bolt(p, p.normalized())
for th in (67.7, 107.7): lathe([(sin(radians(th)) * 0.72 * x, cos(radians(th)) * 0.72 + d) for x, d in ((0.90, 0.02), (0.955, 0.02), (0.955, -0.02), (0.90, -0.02))], mat=STEEL, seg=48).scale = (0.98, 1, 0.84)
# ---------- the eye ----------
lathe([(0.40, 0.50), (0.43, 0.60), (0.40, 0.655), (0.345, 0.67), (0.335, 0.63), (0.30, 0.63), (0.295, 0.70), (0.262, 0.725), (0.235, 0.715), (0.225, 0.62), (0.0, 0.60)], mat=STEEL, seg=48)
for k in range(24): a = k / 24 * tau; box(0.016, 0.07, 0.05, (cos(a) * 0.318, -0.665, sin(a) * 0.318), (0, -k * 15 + 90, 0), mat=DARK, bevel=0.003)
for k in range(12): a = (k + 0.5) / 12 * tau; bolt(Vector((cos(a) * 0.372, -0.668, sin(a) * 0.372)), Vector((0, -1, 0)), 0.013)
lathe([(0.226, 0.63), (0.20, 0.665), (0.165, 0.672), (0.16, 0.655), (0.13, 0.655), (0.125, 0.682), (0.105, 0.688)], mat=DARK, seg=40, bevel=0.003)
lathe([(0.108, 0.668), (0.095, 0.70), (0.06, 0.722), (0.0, 0.73)], mat=HOT, seg=32, bevel=0); lathe([(0.196, 0.672), (0.180, 0.679), (0.170, 0.676)], mat=HOT, seg=40, bevel=0)
for s in (-1, 1): box(0.40, 0.20, 0.085, (0, -0.66, s * 0.36), (s * 24, 0, 0), top=(0.72, 0.6), shift=(0, -0.02), inset=0.02)  # brow and chin guards
# ---------- engine at the back, glow slots ----------
lathe([(0.40, -0.52), (0.40, -0.62), (0.34, -0.66), (0.30, -0.74), (0.33, -0.82), (0.30, -0.83), (0.24, -0.72), (0.0, -0.70)], mat=STEEL, seg=40); lathe([(0.225, -0.735), (0.12, -0.725), (0.0, -0.722)], mat=HOT, seg=32, bevel=0)
for k in range(10): a = k / 10 * tau; box(0.03, 0.17, 0.07, (cos(a) * 0.355, -(-0.73), sin(a) * 0.355), (0, -k * 36 + 90, 0), mat=DARK, bevel=0.004)
for s in (-1, 1):
    for k in range(4): box(0.10, 0.014, 0.05, (s * 0.21, 0.02 + k * 0.05 - 0.08, 0.622 - 0.012 * k), (0, s * 20, 0), mat=DARK, bevel=0.003)
    box(0.13, 0.23, 0.018, (s * 0.21, 0.015, 0.60), (0, s * 20, 0), mat=HOT, bevel=0)
# ---------- arms ----------
def arm(s, at, k=1.0, tilt=0):
    P = lambda x, y, z: Vector(at) + Vector((s * x, y, z)) * k; rz = lambda: (0, 0, 90 * s)
    lathe([(0, -0.10), (0.15, -0.10), (0.175, -0.05), (0.175, 0.0), (0.14, 0.02), (0.14, 0.07), (0.165, 0.08), (0.165, 0.13), (0.12, 0.15), (0.05, 0.155), (0, 0.155)], P(0, 0, 0), (0, 0, 90 * s), STEEL, 32, scale=k)
    for j in range(8): a = j / 8 * tau; bolt(P(0.142, cos(a) * 0.135, sin(a) * 0.135), Vector((s, 0, 0)), 0.013 * k)
    box(0.13 * k, 0.30 * k, 0.34 * k, P(0.12, 0.0, 0.13), (0, s * 16, 0), (0.6, 0.62), (s * 0.02 * k, 0.02 * k), PAINT, 0.014, 0.028 * k)          # shoulder guard
    box(0.10 * k, 0.15 * k, 0.32 * k, P(0.11, 0.02, -0.17), (tilt, s * -10, 0), (1.15, 1.15), mat=STEEL, inset=0.018 * k)       # upper arm
    lathe([(0, -0.09), (0.085, -0.09), (0.095, -0.07), (0.095, 0.07), (0.085, 0.09), (0, 0.09)], P(0.13, 0.02, -0.33), rz(), DARK, 24, scale=k)
    box(0.19 * k, 0.44 * k, 0.17 * k, P(0.13, -0.10, -0.35), (0, 0, 0), (0.7, 0.86), (0, -0.01), PAINT, 0.014, 0.024 * k)         # gun housing
    box(0.06 * k, 0.30 * k, 0.04 * k, P(0.13, -0.08, -0.248), mat=DARK, bevel=0.006)
    lathe([(0, 0), (0.066, 0), (0.066, 0.06), (0.052, 0.07), (0.052, 0.20), (0.062, 0.21), (0.062, 0.24), (0.046, 0.25), (0.046, 0.42), (0.064, 0.43), (0.064, 0.53), (0.050, 0.54), (0.036, 0.54), (0.034, 0.46), (0, 0.46)], P(0.13, -0.30, -0.36), (0, 0, 0), STEEL, 24, 0.003, k)
    lathe([(0.034, 0.468), (0, 0.472)], P(0.13, -0.30, -0.36), mat=HOT, seg=16, bevel=0, scale=k)
    for j in range(5): lathe([(0.052, 0), (0.068, 0), (0.068, 0.012), (0.052, 0.012)], P(0.13, -0.375 - j * 0.026, -0.36), mat=DARK, seg=24, bevel=0.002, scale=k)
    hose([P(-0.10, 0.12, -0.14), P(0.02, 0.24, -0.30), P(0.10, 0.13, -0.38)], 0.02 * k); hose([P(-0.08, -0.14, -0.16), P(0.0, -0.18, -0.30), P(0.06, -0.12, -0.36)], 0.015 * k)
for s in (-1, 1): arm(s, (s * 0.74, 0.0, 0.0), 1.0)
# ---------- fins, mast, keel ----------
for s in (-1, 1):
    box(0.045, 0.34, 0.42, (s * 0.30, 0.30, 0.62), (-34, s * 24, 0), (0.6, 0.42), (0, 0.08), PAINT, 0.010, 0.03); box(0.05, 0.30, 0.30, (s * 0.26, 0.34, -0.56), (214, s * -20, 0), (0.6, 0.42), (0, 0.05), PAINT, 0.010, 0.025)
    hose([(s * 0.16, 0.40, 0.52), (s * 0.13, 0.62, 0.50), (s * 0.18, 0.68, 0.30)], 0.02)
lathe([(0, 0), (0.05, 0), (0.05, 0.04), (0.02, 0.05), (0.012, 0.32), (0.022, 0.33), (0.022, 0.36), (0, 0.37)], (0.0, 0.16, 0.60), (-78, 0, 0), STEEL, 16, 0.003)
lathe([(0, 0), (0.17, 0), (0.19, 0.03), (0.19, 0.08), (0.14, 0.11), (0.10, 0.17), (0.11, 0.19), (0.09, 0.21), (0, 0.20)], (0, -0.02, -0.56), (90, 0, 0), STEEL, 32); lathe([(0.082, 0.206), (0, 0.212)], (0, -0.02, -0.56), (90, 0, 0), HOT, 24, 0)
if BOSS:  # the Warden: a crown of blades, two more arms, heavy cheek armour
    for k in range(9):
        a = radians(18 + k * 18); c, z = cos(a), sin(a); L = 0.52 + 0.20 * sin(a); box(0.13, 0.055, L, (c * (0.68 + L / 2), 0.24, z * (0.58 + L / 2)), (-14, 90 - 18 - k * 18, 0), (0.18, 0.5), (0, 0.06), PAINT if k % 2 == 0 else STEEL, 0.009, 0.022)
        box(0.018, 0.018, L * 0.55, (c * (0.70 + L / 2), 0.195, z * (0.60 + L / 2)), (-14, 90 - 18 - k * 18, 0), mat=HOT, bevel=0)
    for s in (-1, 1): arm(s, (s * 0.56, 0.10, -0.40), 0.78, 12); box(0.16, 0.36, 0.46, (s * 0.50, -0.52, 0.0), (0, 0, s * 38), (0.8, 0.7), (0, 0.03), PAINT, 0.014, 0.035); hose([(s * 0.42, 0.42, 0.34), (s * 0.60, 0.62, 0.10), (s * 0.44, 0.52, -0.22)], 0.032)

# ---------- materials: worn paint over steel, soot, heat ----------
def material(name, base, metal, rough, wear, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear()
    def nd(kind, **kw):
        n = N.new('ShaderNode' + kind)
        for k, v in kw.items():
            if k.startswith('_'): n.inputs[k[1:].replace('_', ' ')].default_value = v
            else: setattr(n, k, v)
        return n
    def mth(op, a, b=0.0, clamp=True):
        n = nd('Math', operation=op, use_clamp=clamp)
        for i, x in enumerate((a, b)):
            if hasattr(x, 'links'): L.new(x, n.inputs[i])
            else: n.inputs[i].default_value = x
        return n.outputs[0]
    def rng(x, a, b, c=0.0, d=1.0):
        n = nd('MapRange'); L.new(x, n.inputs[0])
        for i, v in enumerate((a, b, c, d)): n.inputs[i + 1].default_value = v
        return n.outputs[0]
    def mix(f, a, b):
        n = nd('Mix', data_type='RGBA')
        for i, x in ((0, f), (6, a), (7, b)):
            if hasattr(x, 'links'): L.new(x, n.inputs[i])
            else: n.inputs[i].default_value = x if i == 0 else (*x, 1)
        return n.outputs[2]
    co = nd('TexCoord').outputs['Object']
    def noise(s, d=6, r=0.6):
        n = nd('TexNoise', _Scale=s, _Detail=d, _Roughness=r); L.new(co, n.inputs['Vector']); return n.outputs[0]
    geo = nd('NewGeometry'); bev = nd('Bevel', samples=6, _Radius=0.018); dot = nd('VectorMath', operation='DOT_PRODUCT'); L.new(bev.outputs[0], dot.inputs[0]); L.new(geo.outputs['Normal'], dot.inputs[1])
    edge = rng(dot.outputs['Value'], 0.998, 0.94); ao = nd('AmbientOcclusion', samples=12, _Distance=0.16).outputs['AO']; ao1 = rng(ao, 0.15, 0.95)
    big, mid, fine = noise(3.2), noise(11), noise(60, 4)
    worn = mth('MULTIPLY', rng(mth('ADD', mth('MULTIPLY', edge, 0.62), mth('MULTIPLY', mid, 0.75), False), 0.56, 0.68), rng(ao, 0.45, 0.8)); chips = rng(mth('ADD', mth('MULTIPLY', mid, 0.6), mth('MULTIPLY', fine, 0.4), False), 0.605, 0.625); bare = mth('MULTIPLY', mth('MAXIMUM', worn, chips), wear)
    soot = mth('MULTIPLY', rng(big, 0.42, 0.68), 0.6); dirt = mth('MAXIMUM', mth('SUBTRACT', 1.0, ao1), soot); up = nd('SeparateXYZ'); L.new(geo.outputs['Normal'], up.inputs[0]); dust = mth('MULTIPLY', rng(up.outputs[2], 0.35, 0.95), rng(mid, 0.38, 0.62)); dust = mth('MULTIPLY', dust, 0.55)
    col = mix(rng(big, 0.3, 0.7), [c * 0.72 for c in base], base); col = mix(bare, col, (0.62, 0.59, 0.56)); col = mix(mth('MULTIPLY', dirt, 0.82), col, (0.020, 0.016, 0.014)); col = mix(dust, col, (0.20, 0.105, 0.07))
    rg = rng(fine, 0.3, 0.7, rough - 0.07, rough + 0.09); rg = mth('ADD', mth('MULTIPLY', rg, mth('SUBTRACT', 1.0, bare)), mth('MULTIPLY', bare, 0.34)); rg = mth('MAXIMUM', rg, mth('MULTIPLY', mth('MAXIMUM', dirt, dust), 0.86))
    mt = mth('MULTIPLY', mth('MAXIMUM', bare, metal), mth('SUBTRACT', 1.0, mth('MULTIPLY', mth('MAXIMUM', dirt, dust), 0.8)))
    orm = nd('CombineColor'); L.new(ao1, orm.inputs[0]); L.new(rg, orm.inputs[1]); L.new(mt, orm.inputs[2])
    hgt = mth('ADD', mth('MULTIPLY', fine, 0.25), mth('MULTIPLY', bare, -0.5), False); bump = nd('Bump', _Strength=0.35, _Distance=0.004); L.new(hgt, bump.inputs['Height'])
    pr = nd('BsdfPrincipled'); L.new(col, pr.inputs['Base Color']); L.new(rg, pr.inputs['Roughness']); L.new(mt, pr.inputs['Metallic']); L.new(bump.outputs[0], pr.inputs['Normal']); out = nd('OutputMaterial'); em = nd('Emission')
    glow = nd('RGB'); glow.outputs[0].default_value = (*(emit or (0, 0, 0)), 1)
    if emit: pr.inputs['Emission Color'].default_value = (*emit, 1); pr.inputs['Emission Strength'].default_value = 9
    img = nd('TexImage'); N.active = img; img.select = True; L.new(pr.outputs[0], out.inputs[0])
    return dict(m=m, L=L, pr=pr, em=em, out=out, img=img, col=col, orm=orm.outputs[0], glow=glow.outputs[0])
paint = (0.17, 0.030, 0.018) if BOSS else (0.235, 0.240, 0.225)
MATS = [material('Paint', paint, 0.0, 0.46, 1.0), material('Steel', (0.42, 0.405, 0.39), 1.0, 0.34, 0.5), material('Dark', (0.030, 0.030, 0.032), 0.35, 0.58, 0.35), material('Glow', (0.02, 0.005, 0.003), 0, 0.3, 0, (1.0, 0.16, 0.035)), material('Accent', (0.05, 0.05, 0.055) if BOSS else (0.42, 0.085, 0.022), 0.0, 0.44, 1.0)]

# ---------- one object, one texture set ----------
dg = bpy.context.evaluated_depsgraph_get()
for o in parts:
    o.data.materials.clear(); o.data.materials.append(MATS[o['mat']]['m'])
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.convert(target='MESH')
for o in parts:
    for p in o.data.polygons: p.material_index = 0
    bpy.context.view_layer.objects.active = o
bpy.ops.object.shade_smooth_by_angle(angle=radians(40)); bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); bpy.ops.object.join()
ob = bpy.context.active_object; ob.name = ob.data.name = KIND.title(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=radians(60), island_margin=0.0015, area_weight=0.2); bpy.ops.object.mode_set(mode='OBJECT')
ob.data.calc_loop_triangles(); print('TRIS', KIND, len(ob.data.loop_triangles), flush=True)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.render.bake.margin = 6; imgs = {}
def bake(key, kind, sam):
    im = bpy.data.images.new(f'{KIND}_{key}', SIZE, SIZE); im.colorspace_settings.name = 'sRGB' if key in ('color', 'glow') else 'Non-Color'; imgs[key] = im; scene.cycles.samples = sam
    for M in MATS:
        M['img'].image = im
        if key == 'normal': M['L'].new(M['pr'].outputs[0], M['out'].inputs[0])
        else: M['L'].new(M[{'color': 'col', 'orm': 'orm', 'glow': 'glow'}[key]], M['em'].inputs[0]); M['L'].new(M['em'].outputs[0], M['out'].inputs[0])
    bpy.ops.object.bake(type=kind); im.pack(); print('BAKED', key, flush=True)
bake('color', 'EMIT', 6); bake('orm', 'EMIT', 6); bake('glow', 'EMIT', 1); bake('normal', 'NORMAL', 4)
for M in MATS: M['L'].new(M['pr'].outputs[0], M['out'].inputs[0])
# the finished material that the game uses
f = bpy.data.materials.new('Machine'); f.use_nodes = True; t = f.node_tree; pr = t.nodes['Principled BSDF']; T = {}
for i, k in enumerate(imgs): n = t.nodes.new('ShaderNodeTexImage'); n.image = imgs[k]; n.location = (-700, 300 - i * 280); T[k] = n
t.links.new(T['color'].outputs[0], pr.inputs['Base Color']); sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(T['orm'].outputs[0], sp.inputs[0]); t.links.new(sp.outputs[1], pr.inputs['Roughness']); t.links.new(sp.outputs[2], pr.inputs['Metallic'])
nm = t.nodes.new('ShaderNodeNormalMap'); t.links.new(T['normal'].outputs[0], nm.inputs['Color']); t.links.new(nm.outputs[0], pr.inputs['Normal']); t.links.new(T['glow'].outputs[0], pr.inputs['Emission Color']); pr.inputs['Emission Strength'].default_value = 1
ob.data.materials.clear(); ob.data.materials.append(f)
for p in ob.data.polygons: p.material_index = 0
bpy.ops.export_scene.gltf(filepath=f'{GLB}/{KIND}.glb', export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP', export_image_quality=88, export_tangents=False)
# a lit scene, so the file opens ready to look at
pr.inputs['Emission Strength'].default_value = 7
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); scene.collection.objects.link(cam); scene.camera = cam; cam.data.lens = 62; cam.location = (2.1, -3.7, 0.75) if not BOSS else (2.4, -4.6, 0.6); cam.rotation_euler = (Vector((0, 0, 0.10 if BOSS else -0.02)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
for loc, e, c, s in (((3, -3, 4), 260, (1, 0.86, 0.74), 2), ((-4, -1, 1.5), 160, (0.55, 0.7, 1), 3), ((0, 4, 2.5), 320, (1, 0.45, 0.22), 2)):
    l = bpy.data.objects.new('Light', bpy.data.lights.new('Light', 'AREA')); l.data.energy = e; l.data.color = c; l.data.size = s; l.location = loc; l.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(l)
w = bpy.data.worlds.new('World'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.03, 0.025, 0.028, 1)
scene.render.resolution_x, scene.render.resolution_y = 1100, 900; scene.cycles.samples = 48; scene.cycles.use_denoising = True; scene.view_settings.view_transform = 'AgX'
bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/{KIND}.blend', compress=True); scene.render.filepath = f'{GLB}/{KIND}.png'; bpy.ops.render.render(write_still=True)
