"""Weathered ruins and mossy rocks for Veladara: arches, columns, a wall, a standing stone, three rocks.
Run: blender -b -P ruins.py -- <blend folder> <output folder>"""
import bpy, bmesh, sys, os, random
from math import sin, cos, pi, tau, radians
from mathutils import Vector, Matrix, Euler, noise as mn
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); SIZE = 2048; random.seed(5); U = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; pieces = {}; GAP = 14
def fin(bm, name): pieces.setdefault(name, []).append(bm)
def rough(bm, amp, sc, seed):
    bm.normal_update(); d = [(v, v.normal * (mn.fractal(v.co * sc + Vector((seed, 0, 0)), 0.9, 2.1, 3) * amp)) for v in bm.verts]
    for v, o in d: v.co += o
def block(name, w, d, h, at, rot=(0, 0, 0), wear=0.03, taper=1.0, cuts=3):  # one hewn stone: worn corners, uneven faces
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.045 / max(w, d, h) * 1.4, segments=1, affect='EDGES'); bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.5], cuts=cuts, use_grid_fill=True)
    for v in bm.verts: k = 1 + (taper - 1) * (v.co.z + 0.5); v.co = Vector((v.co.x * w * k, v.co.y * d * k, v.co.z * h))
    if U(0, 1) < 0.4: c = Vector((random.choice((-1, 1)) * w / 2, random.choice((-1, 1)) * d / 2, h / 2)); r = U(0.12, 0.3); [setattr(v, 'co', v.co.lerp(Vector((0, 0, 0)), 0.22 * (1 - (v.co - c).length / r))) for v in bm.verts if (v.co - c).length < r]
    rough(bm, wear, 2.3, U(0, 90)); bm.transform(Matrix.LocRotScale(Vector(at), Euler([radians(x) for x in rot]), None)); fin(bm, name)
def pillar(name, x, y, n, w=1.05):
    block(name, w * 1.35, w * 1.35, 0.42, (x, y, 0.08))
    for i in range(n): block(name, w * U(0.96, 1.02), w * U(0.96, 1.02), 0.6, (x + U(-0.02, 0.02), y + U(-0.02, 0.02), 0.58 + i * 0.6), (0, 0, U(-2.5, 2.5)))
    return 0.28 + n * 0.6
def arch(name, keep):  # a round arch of wedge stones; "keep" says how much of it still stands
    z = pillar(name, -2.1, 0, 6); pillar(name, 2.1, 0, 6 if keep >= 1 else 3); [block(name, 1.4, 1.4, 0.34, (x, 0, z + 0.16)) for x in ((-2.1, 2.1) if keep >= 1 else (-2.1,))]; z += 0.32; n = 13
    for i in range(n):
        if (i + 1) / n > keep: break
        a = pi - (i + 0.5) / n * pi; r = 2.1; L = r * pi / n * 1.02; block(name, 0.86, 1.0, L, (cos(a) * r, 0, z + sin(a) * r), (0, -a * 180 / pi, 0), 0.022, cuts=2)
    if keep >= 1:  # courses that fill the corners between the round arch and the flat top
        for i in range(5):
            y = 0.25 + i * 0.5; q = max(0, 2.5 ** 2 - y * y) ** 0.5 - 0.10
            for s in (-1, 1): block(name, 2.92 - q, 0.88, 0.48, (s * (2.92 + q) / 2, U(-0.03, 0.03), z + y), (0, 0, U(-1.5, 1.5)), 0.022, cuts=2)
    if keep >= 1: [block(name, 1.15 + U(-0.1, 0.1), 0.92, 0.5, (-2.3 + i * 1.16, U(-0.03, 0.03), z + 2.85), (0, 0, U(-2, 2))) for i in range(5)]; block(name, 1.2, 0.9, 0.5, (-1.0, 0, z + 3.36), (0, 0, 3)); block(name, 1.0, 0.9, 0.46, (0.25, 0, z + 3.34), (0, 0, -4))
    else: block(name, 0.86, 1.0, 0.55, (1.2, -1.7, 0.2), (14, 22, 35)); block(name, 0.86, 1.0, 0.5, (0.3, 1.5, 0.18), (-12, 8, 70)); block(name, 1.0, 1.0, 0.6, (3.3, 1.2, 0.2), (10, 18, 20)); block(name, 1.0, 1.0, 0.6, (2.9, -1.4, 0.16), (4, -12, 60))
arch('arch', 1); arch('archbroken', 0.5)
def drum(name, at, r0, r1, h, rot=(0, 0, 0), broken=0):  # fluted column drum
    bm = bmesh.new(); seg = 80; R = []; nz = max(3, int(h / 0.32)); ph = U(0, 9)
    for i in range(nz + 1):
        t = i / nz; r = r0 + (r1 - r0) * t; ring = []
        for k in range(seg):
            a = k / seg * tau; z = h * t - (broken * (0.5 + 0.5 * mn.noise(Vector((cos(a) * 1.3 + ph, sin(a) * 1.3, 0)))) if i == nz else 0); ring.append(bm.verts.new((cos(a) * r * (1 - 0.045 * abs(cos(a * 10)) ** 0.6), sin(a) * r * (1 - 0.045 * abs(cos(a * 10)) ** 0.6), z)))
        R.append(ring)
    for a, b in zip(R, R[1:]): [bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k])) for k in range(seg)]
    for ring, fl in ((R[0], 1), (R[-1], 0)): c = bm.verts.new((0, 0, sum(v.co.z for v in ring) / seg + (0.05 if not fl else 0))); [bm.faces.new((ring[(k + 1) % seg], ring[k], c) if fl else (ring[k], ring[(k + 1) % seg], c)) for k in range(seg)]
    rough(bm, 0.016, 3, ph); bm.transform(Matrix.LocRotScale(Vector(at), Euler([radians(x) for x in rot]), None)); fin(bm, name)
for nm, hs in (('column', (1.5, 1.4, 1.35)), ('columnbroken', (1.4, 0.9))):
    block(nm, 1.6, 1.6, 0.36, (0, 0, 0.06)); block(nm, 1.36, 1.36, 0.22, (0, 0, 0.33)); z = 0.43
    for i, q in enumerate(hs): drum(nm, (U(-0.02, 0.02), U(-0.02, 0.02), z), 0.56 - 0.03 * i, 0.53 - 0.03 * i, q, broken=0.8 if nm == 'columnbroken' and i == 1 else 0); z += q
    if nm == 'column': block(nm, 1.15, 1.15, 0.24, (0, 0, z + 0.1), taper=1.25); block(nm, 1.55, 1.55, 0.26, (0, 0, z + 0.34))
    else: drum(nm, (1.5, 0.7, 0.42), 0.52, 0.50, 1.6, (88, 4, 60)); drum(nm, (-1.3, -1.5, 0.38), 0.50, 0.48, 1.0, (92, 0, 145)); block(nm, 1.4, 1.4, 0.26, (-1.7, 0.9, 0.12), (12, -9, 30))
for r in range(6):  # a wall that has fallen away towards one end
    x = -3.2 + (0.35 if r % 2 else 0); end = 3.4 - r * 0.75 + U(-0.5, 0.5) if r else 3.4
    while x < end: w = U(0.65, 1.15); block('wall', w - 0.02, 0.85 * U(0.94, 1.04), 0.44, (x + w / 2, U(-0.03, 0.03), 0.14 + r * 0.44), (0, 0, U(-1.5, 1.5)), 0.024, cuts=2); x += w
for q in ((3.4, 1.1), (2.4, -1.2), (1.2, 1.4)): block('wall', U(0.6, 0.95), 0.8, 0.44, (*q, 0.13), (U(-15, 15), U(-15, 15), U(0, 90)))
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True)
for v in bm.verts: t = v.co.z + 0.5; c = Vector((v.co.x, v.co.y, 0)); q = c.length; c *= (1 + 0.10 * (0.7 - q)); v.co = Vector((c.x * (1.35 - 0.55 * t ** 1.6) + 0.10 * t, c.y * (0.62 - 0.2 * t), t * 3.9 - 0.5 - 0.35 * abs(v.co.x + 0.15) * (t > 0.85)))
rough(bm, 0.15, 0.9, 7); rough(bm, 0.035, 3.6, 8); fin(bm, 'standing')
for k, (sx, sy, sz) in enumerate(((1.25, 1.0, 0.85), (1.7, 1.15, 1.35), (1.0, 1.25, 0.6))):  # rocks: a ball split along flat planes, then weathered
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1); pl = []
    for _ in range(15): n = Vector((U(-1, 1), U(-1, 1), U(-0.7, 1))).normalized(); pl.append((n, U(0.58, 0.86)))
    for v in bm.verts:
        for n, d in pl:
            e = v.co.dot(n) - d
            if e > 0: v.co -= n * e * 0.94
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz + 0.35 * sz))
    rough(bm, 0.13, 1.1, k * 9); rough(bm, 0.05, 3.4, k * 5 + 2); fin(bm, f'rock{k + 1}')

names = list(pieces); full = bpy.data.meshes.new('Ruins'); allbm = bmesh.new(); tag = allbm.faces.layers.int.new('piece')
for i, n in enumerate(names):
    for b in pieces[n]:
        bmesh.ops.recalc_face_normals(b, faces=b.faces); b.transform(Matrix.Translation((i * GAP, 0, 0))); t = bpy.data.meshes.new('t'); b.to_mesh(t); k = len(allbm.faces); allbm.from_mesh(t); allbm.faces.ensure_lookup_table(); bpy.data.meshes.remove(t)
        for f in allbm.faces[k:]: f[tag] = i
allbm.to_mesh(full); ob = bpy.data.objects.new('Ruins', full); S.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
# ---------- weathered limestone: stains, cracks, pale edges, moss where rain sits ----------
m = bpy.data.materials.new('Stone'); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear(); full.materials.append(m)
def nd(k, ins={}, **kw):
    n = N.new('ShaderNode' + k)
    for a, v in kw.items(): setattr(n, a, v)
    for a, v in ins.items():
        if hasattr(v, 'links'): L.new(v, n.inputs[a])
        else: n.inputs[a].default_value = v
    return n
co = nd('NewGeometry'); P = co.outputs['Position']; noi = lambda s, d=7, r=0.62: nd('TexNoise', {'Vector': P, 'Scale': s, 'Detail': d, 'Roughness': r}).outputs[0]
rng = lambda x, a, b, c=0.0, d=1.0: nd('MapRange', {0: x, 1: a, 2: b, 3: c, 4: d}).outputs[0]; mth = lambda op, a, b, cl=True: nd('Math', {0: a, 1: b}, operation=op, use_clamp=cl).outputs[0]; C = lambda *v: (*[(x / 255) ** 2.2 for x in v], 1); mix = lambda f, a, b: nd('Mix', {0: f, 6: a, 7: b}, data_type='RGBA').outputs[2]
big, mid, fine, grit = noi(0.45), noi(2.4), noi(11), noi(48, 3); bev = nd('Bevel', {'Radius': 0.05}, samples=6); edge = rng(nd('VectorMath', {0: bev.outputs[0], 1: co.outputs['Normal']}, operation='DOT_PRODUCT').outputs['Value'], 0.99, 0.86); ao = nd('AmbientOcclusion', {'Distance': 0.5}, samples=12).outputs['AO']
cr = nd('TexVoronoi', {'Vector': nd('VectorMath', {0: P, 1: nd('VectorMath', {0: nd('TexNoise', {'Vector': P, 'Scale': 2.0}).outputs[1], 1: (0.5, 0.5, 0.5)}, operation='MULTIPLY').outputs[0]}, operation='ADD').outputs[0], 'Scale': 0.9}, feature='DISTANCE_TO_EDGE').outputs[0]; crack = mth('MULTIPLY', rng(cr, 0.016, 0.0), rng(mid, 0.42, 0.6)); up = nd('SeparateXYZ', {0: bev.outputs[0]}).outputs[2]
col = mix(rng(big, 0.35, 0.65), C(150, 143, 130), C(122, 119, 114)); col = mix(rng(mid, 0.45, 0.68), col, C(171, 162, 144)); col = mix(mth('MULTIPLY', rng(fine, 0.5, 0.68), 0.45), col, C(92, 88, 82)); col = mix(mth('MULTIPLY', edge, 0.4), col, C(196, 188, 172)); lich = mth('MULTIPLY', rng(noi(5.5), 0.60, 0.66), rng(big, 0.45, 0.6)); col = mix(mth('MULTIPLY', lich, 0.55), col, C(186, 178, 120))
streak = nd('TexNoise', {'Vector': nd('VectorMath', {0: P, 1: (3.2, 3.2, 0.32)}, operation='MULTIPLY').outputs[0], 'Scale': 1.0, 'Detail': 5}).outputs[0]; col = mix(mth('MULTIPLY', rng(streak, 0.52, 0.72), mth('SUBTRACT', 0.55, rng(up, 0.2, 0.7), False)), col, C(66, 62, 56)); col = mix(mth('MULTIPLY', rng(ao, 0.75, 0.2), 0.75), col, C(44, 40, 34)); col = mix(crack, col, C(36, 32, 28))
moss = mth('MULTIPLY', rng(up, 0.25, 0.8), rng(mth('ADD', mth('MULTIPLY', mid, 0.7), mth('MULTIPLY', fine, 0.4), False), 0.50, 0.62)); low = mth('MULTIPLY', rng(nd('SeparateXYZ', {0: P}).outputs[2], 0.9, 0.0), rng(mid, 0.44, 0.60)); moss = mth('MAXIMUM', moss, mth('MULTIPLY', low, 0.85)); col = mix(moss, col, mix(rng(grit, 0.35, 0.65), C(52, 62, 28), C(98, 108, 48)))
hgt = mth('ADD', mth('ADD', mth('MULTIPLY', fine, 0.7), mth('MULTIPLY', grit, 0.22), False), mth('SUBTRACT', mth('MULTIPLY', moss, 0.45), mth('MULTIPLY', crack, 1.2), False), False); bump = nd('Bump', {'Height': hgt, 'Strength': 0.9, 'Distance': 0.035}); pr = nd('BsdfPrincipled', {'Base Color': col, 'Roughness': 0.9, 'Normal': bump.outputs[0]}); em = nd('Emission', {0: col}); out = nd('OutputMaterial'); img = nd('TexImage'); N.active = img; img.select = True
bpy.ops.object.shade_smooth_by_angle(angle=radians(42)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=radians(62), island_margin=0.0012); bpy.ops.object.mode_set(mode='OBJECT')
S.render.engine = 'CYCLES'; S.render.bake.margin = 6; T = {}
for key, kind, sam, src in (('color', 'EMIT', 5, em), ('normal', 'NORMAL', 3, pr)):
    im = bpy.data.images.new('ruins_' + key, SIZE, SIZE); im.colorspace_settings.name = 'sRGB' if key == 'color' else 'Non-Color'; img.image = im; S.cycles.samples = sam; L.new(src.outputs[0], out.inputs[0]); bpy.ops.object.bake(type=kind); im.pack(); T[key] = im; print('BAKED', key, flush=True)
f = bpy.data.materials.new('Ruin stone'); f.use_nodes = True; t = f.node_tree; pr = t.nodes['Principled BSDF']; pr.inputs['Roughness'].default_value = 0.92; a = t.nodes.new('ShaderNodeTexImage'); a.image = T['color']; t.links.new(a.outputs[0], pr.inputs['Base Color']); a = t.nodes.new('ShaderNodeTexImage'); a.image = T['normal']; n = t.nodes.new('ShaderNodeNormalMap'); t.links.new(a.outputs[0], n.inputs['Color']); t.links.new(n.outputs[0], pr.inputs['Normal']); full.materials.clear(); full.materials.append(f)
parts = []
for i, nme in enumerate(names):  # cut the joined mesh back into pieces that share one texture
    me = full.copy(); me.name = nme; b = bmesh.new(); b.from_mesh(me); l = b.faces.layers.int['piece']; bmesh.ops.delete(b, geom=[x for x in b.faces if x[l] != i], context='FACES'); b.transform(Matrix.Translation((-i * GAP, 0, 0))); b.to_mesh(me); b.free(); o = bpy.data.objects.new(nme, me); S.collection.objects.link(o); parts.append(o); print('TRIS', nme, sum(len(p.vertices) - 2 for p in me.polygons), flush=True)
bpy.data.objects.remove(ob); bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.export_scene.gltf(filepath=f'{OUT}/ruins.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=86)
for o, x in zip(parts, ((-6, 2), (2, 2), (8, 1), (12, -1), (18, 2), (-1.8, -3.5), (3.5, -4.5), (6.5, -4.5), (0.8, -5.5))): o.location = (*x, 0)
g = bpy.data.meshes.new('Ground'); g.from_pydata([(-60, -40, 0), (80, -40, 0), (80, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('Ground', g); S.collection.objects.link(go); gm = bpy.data.materials.new('Ground'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (0.08, 0.095, 0.035, 1); g.materials.append(gm)
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); S.collection.objects.link(cam); S.camera = cam; cam.data.lens = 34; cam.location = (5, -20, 4); cam.rotation_euler = (radians(86), 0, 0); sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 4.5; sun.data.color = (1, 0.93, 0.82); sun.rotation_euler = (radians(48), 0, radians(38)); S.collection.objects.link(sun); w = bpy.data.worlds.new('Sky'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.6, 0.85, 1)
S.cycles.samples = 24; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 1300, 600; S.view_settings.view_transform = 'AgX'; bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/ruins.blend', compress=True); S.render.filepath = f'{OUT}/ruins.png'; bpy.ops.render.render(write_still=True); print('DONE', flush=True)
