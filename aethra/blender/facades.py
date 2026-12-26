"""Building walls for The Core. Each 16 x 16 m piece of wall is modelled for real, then photographed flat:
colour (see-through = glass), bumps, roughness. Run: blender -b -P facades.py -- <blend folder> <output folder>
Window openings must match FACADES in game/core.js: the game draws rooms behind them."""
import bpy, sys, os, random
import numpy as np
from math import pi, radians
from mathutils import Vector
from PIL import Image
A = sys.argv[sys.argv.index('--') + 1:]; BLEND, OUT = map(os.path.abspath, A[:2]); ONLY = A[2:]  # names of single walls, or nothing for all
random.seed(4); U = random.uniform; T, SIZE = 16.0, 1024
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 6; S.cycles.use_denoising = False; S.cycles.max_bounces = 0; S.view_settings.view_transform = 'Standard'; S.render.resolution_x = S.render.resolution_y = SIZE
S.render.image_settings.file_format = 'PNG'; cam = bpy.data.objects.new('Shot', bpy.data.cameras.new('Shot')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = T; cam.location = (T / 2, -30, T / 2); cam.rotation_euler = (pi / 2, 0, 0); S.collection.objects.link(cam); S.camera = cam
C = lambda *v: (*[(x / 255) ** 2.2 for x in v], 1); MATS = {}

def stuff(name, base, vary, rough, kind=None, size=(1, 1), joint=0.012, bump=0.004, stain=0.5, glass=False):  # a wall material with its photo channels ready to plug in
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear()
    def nd(k, ins={}, **kw):
        n = N.new('ShaderNode' + k)
        for a, v in kw.items(): setattr(n, a, v)
        for a, v in ins.items():
            if hasattr(v, 'links'): L.new(v, n.inputs[a])
            else: n.inputs[a].default_value = v
        return n
    mth = lambda op, a, b: nd('Math', {0: a, 1: b}, operation=op, use_clamp=True).outputs[0]; rng = lambda x, a, b, c=0.0, d=1.0: nd('MapRange', {0: x, 1: a, 2: b, 3: c, 4: d}).outputs[0]; mix = lambda f, a, b, k='MIX': nd('Mix', {0: f, 6: a, 7: b}, data_type='RGBA', blend_type=k).outputs[2]
    g = nd('NewGeometry'); P = g.outputs['Position']; xyz = nd('SeparateXYZ', {0: P}); flat = nd('CombineXYZ', {0: xyz.outputs[0], 1: xyz.outputs[2], 2: 0.0}).outputs[0]
    # noise wraps every 16 m, so the wall repeats without a seam
    def wrap(sc, det=5):
        ax = [mth_('SINE', mul(xyz.outputs[i], 2 * pi / T)) for i in (0, 2)] + [mth_('COSINE', mul(xyz.outputs[i], 2 * pi / T)) for i in (0, 2)]
        v = nd('CombineXYZ', {0: ax[0], 1: ax[2], 2: ax[1]}).outputs[0]; return nd('TexNoise', {'Vector': v, 'W': ax[3], 'Scale': sc, 'Detail': det, 'Roughness': 0.6}, noise_dimensions='4D').outputs[0]
    mth_ = lambda op, a: nd('Math', {0: a}, operation=op).outputs[0]; mul = lambda a, b: nd('Math', {0: a, 1: b}, operation='MULTIPLY').outputs[0]
    big, fine = wrap(1.3), wrap(16, 7); ob = nd('Attribute', attribute_name='tone', attribute_type='GEOMETRY').outputs['Fac']; col = mix(rng(big, 0.35, 0.65), C(*base), C(*vary)); h = mul(fine, 0.25)
    if kind:
        b = nd('TexBrick', {'Vector': flat, 'Color1': (0, 0, 0, 1), 'Color2': (1, 1, 1, 1), 'Mortar': (0.5, 0.5, 0.5, 1), 'Scale': 1.0, 'Mortar Size': joint, 'Mortar Smooth': 0.3, 'Bias': 0.0, 'Brick Width': size[0], 'Row Height': size[1]}); b.offset = 0.5; b.squash = 1
        col = mix(rng(b.outputs[0], 0, 1, 0, 0.55 if kind == 'brick' else 0.22), col, C(*[x * 0.62 for x in base])); col = mix(b.outputs[1], col, C(150, 142, 130) if kind == 'brick' else C(*[x * 0.55 for x in base])); h = nd('Math', {0: h, 1: b.outputs[1]}, operation='SUBTRACT').outputs[0]
    col = mix(mth('MULTIPLY', rng(fine, 0.5, 0.75), 0.3), col, C(*[x * 0.7 for x in base])); col = mix(rng(ob, 0, 1, 0, 0.3), col, C(*[x * 0.72 for x in base]))
    ao = nd('AmbientOcclusion', {'Distance': 0.7}, samples=5).outputs['AO']; col = mix(mul(rng(ao, 0.8, 0.15), 0.85 * stain + 0.3), col, C(26, 24, 22)); bev = nd('Bevel', {'Radius': 0.025}, samples=4); nr = nd('Bump', {'Height': h, 'Distance': bump, 'Strength': 1.0, 'Normal': bev.outputs[0]}).outputs[0]; ns = nd('SeparateXYZ', {0: nr})
    nc = nd('CombineXYZ', {0: rng(ns.outputs[0], -1, 1), 1: rng(ns.outputs[2], -1, 1), 2: rng(ns.outputs[1], 1, -1)}).outputs[0]; ro = nd('CombineXYZ', {0: ao, 1: rng(fine, 0.3, 0.7, max(0.03, rough - 0.12), min(1, rough + 0.1)), 2: 0.0}).outputs[0]
    e = nd('Emission'); L.new(e.outputs[0], nd('OutputMaterial').inputs[0]); m['glass'] = glass; MATS[name] = (m, e, {'color': col, 'normal': nc, 'orm': ro}); return m

class Wall:
    def __init__(s, name): s.name, s.v, s.f, s.m, s.t, s.mats = name, [], [], [], [], []
    def box(s, x0, x1, z0, z1, out, mat, back=-0.6, tone=None):  # "out" = how far it stands proud of the wall
        k = s.mats.index(mat) if mat in s.mats else (s.mats.append(mat), len(s.mats) - 1)[1]; o = len(s.v); s.v += [(x, y, z) for x in (x0, x1) for y in (-out, -back) for z in (z0, z1)]
        for q in ((0, 1, 5, 4), (0, 2, 3, 1), (4, 5, 7, 6), (1, 3, 7, 5), (0, 4, 6, 2)): s.f.append(tuple(o + i for i in q)); s.m.append(k); s.t.append(U(0, 1) if tone is None else tone)
    def hole(s, x0, x1, z0, z1, wx0, wx1, wz0, wz1, mat, out=0):  # wall cell with an opening
        t = 0.3
        for q in ((x0, wx0, z0, z1), (wx1, x1, z0, z1), (wx0, wx1, z0, wz0), (wx0, wx1, wz1, z1)):
            if q[1] - q[0] > 1e-4 and q[3] - q[2] > 1e-4: s.box(*q, out, mat, tone=t)
    def shoot(s):
        if ONLY and s.name not in ONLY: return
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); me.polygons.foreach_set('material_index', s.m); a = me.attributes.new('tone', 'FLOAT', 'FACE'); a.data.foreach_set('value', s.t)
        for m in s.mats: me.materials.append(MATS[m][0])
        ob = bpy.data.objects.new(s.name, me); S.collection.objects.link(ob); got = {}
        for ch in ('color', 'normal', 'orm', 'glass'):
            S.cycles.samples = 2 if ch == 'glass' else 6; S.view_settings.view_transform = 'Standard' if ch == 'color' else 'Raw'
            for n in s.mats:
                m, e, c = MATS[n]; t = m.node_tree
                for l in list(e.inputs[0].links): t.links.remove(l)
                if ch == 'glass': e.inputs[0].default_value = (0, 0, 0, 1) if m['glass'] else (1, 1, 1, 1)
                else: t.links.new(c[ch], e.inputs[0])
            S.render.filepath = f'{OUT}/_{s.name}.png'; bpy.ops.render.render(write_still=True); got[ch] = Image.open(S.render.filepath).convert('RGB'); got[ch].load(); os.remove(S.render.filepath)
        c = got['color'].copy(); c.putalpha(got['glass'].convert('L')); c.save(f'{OUT}/{s.name}_color.webp', quality=88, exact=True); got['normal'].save(f'{OUT}/{s.name}_normal.webp', quality=88); got['orm'].save(f'{OUT}/{s.name}_orm.webp', quality=80); print('WALL', s.name, len(s.f), flush=True); ob.hide_render = True; ob.location.x = len(bpy.data.objects) * 20

stuff('glass', (22, 27, 34), (16, 20, 26), 0.06, glass=True); stuff('frame', (44, 42, 40), (36, 35, 34), 0.45); stuff('white', (198, 194, 184), (184, 180, 170), 0.55)
stuff('lime', (182, 172, 154), (164, 154, 138), 0.82, 'block', (1.0, 0.5), 0.008, 0.012); stuff('limes', (192, 183, 166), (176, 167, 150), 0.78); stuff('brick', (138, 80, 62), (116, 66, 54), 0.88, 'brick', (0.24, 0.085), 0.009, 0.01); stuff('metal', (120, 126, 136), (104, 110, 122), 0.34); stuff('bronze', (104, 82, 60), (84, 66, 50), 0.38); stuff('spandrel', (40, 52, 66), (32, 42, 56), 0.16); stuff('panel', (150, 148, 144), (136, 134, 130), 0.7, 'block', (2.0, 1.0), 0.012, 0.01)
G = -0.26  # the glass sits this far back
def each(cols):  # one extra cell all round, so edges are shaded like the middle
    w = T / cols
    for f in range(-1, 5):
        for c in range(-1, cols + 1): yield c, f, c * w, f * 4.0, w
def window(W, x0, x1, z0, z1, mat, nx, nz, bar=0.05, sash=False):
    W.box(x0, x1, z0, z1, G, 'glass', tone=0); e = 0.07
    for q in ((x0, x0 + e, z0, z1), (x1 - e, x1, z0, z1), (x0, x1, z0, z0 + e), (x0, x1, z1 - e, z1)): W.box(*q, G + 0.09, mat, tone=0)
    for i in range(1, nx): x = x0 + (x1 - x0) * i / nx; W.box(x - bar / 2, x + bar / 2, z0, z1, G + 0.07, mat, tone=0)
    for i in range(1, nz): z = z0 + (z1 - z0) * i / nz; W.box(x0, x1, z - bar / 2, z + bar / 2, G + (0.10 if sash else 0.07), mat, tone=0)

W = Wall('stone')  # openings: 0.22..0.78 across, 0.20..0.80 up
for c, f, x, z, w in each(4):
    a, b, lo, hi = x + 0.22 * w, x + 0.78 * w, z + 0.8, z + 3.2; W.hole(x, x + w, z, z + 4, a, b, lo, hi, 'lime'); window(W, a, b, lo, hi, 'frame', 2, 1); W.box(a, b, lo + 1.7, lo + 1.77, G + 0.07, 'frame', tone=0)
    W.box(x - 0.42, x + 0.42, z, z + 4, 0.16, 'lime'); W.box(a - 0.16, b + 0.16, lo - 0.18, lo, 0.24, 'limes'); W.box(a - 0.14, a, lo, hi, 0.07, 'limes'); W.box(b, b + 0.14, lo, hi, 0.07, 'limes'); W.box(a - 0.14, b + 0.14, hi, hi + 0.26, 0.10, 'limes'); W.box((a + b) / 2 - 0.16, (a + b) / 2 + 0.16, hi - 0.04, hi + 0.36, 0.17, 'limes'); W.box(a + 0.1, b - 0.1, z + 0.06, lo - 0.28, 0.05, 'limes')
    if f % 4 == 3: W.box(x, x + w, z + 3.72, z + 3.88, 0.30, 'limes', tone=0.2); W.box(x, x + w, z + 3.88, z + 4.0, 0.22, 'limes', tone=0.2)
W.shoot()
W = Wall('brick')
for c, f, x, z, w in each(4):
    a, b, lo, hi = x + 0.24 * w, x + 0.76 * w, z + 0.88, z + 3.2; W.hole(x, x + w, z, z + 4, a, b, lo, hi, 'brick'); window(W, a, b, lo, hi, 'white', 3, 1, 0.04); W.box(a, b, lo + 1.14, lo + 1.22, G + 0.12, 'white', tone=0); W.box(a - 0.14, b + 0.14, lo - 0.15, lo, 0.17, 'limes'); W.box(a - 0.18, b + 0.18, hi, hi + 0.28, 0.05, 'limes'); W.box(x, x + w, z + 3.78, z + 3.95, 0.07, 'brick'); W.box(x - 0.3, x + 0.3, z, z + 4, 0.10, 'brick')
    if f % 4 == 0 and c % 2 == 0: W.box(x + 0.72, x + 0.80, z - 0.1, z + 16, 0.2, 'frame', tone=0)  # drainpipe
W.shoot()
W = Wall('curtain')  # 0.04..0.96 across, 0.25..0.97 up
for c, f, x, z, w in each(8):
    a, b, lo, hi = x + 0.04 * w, x + 0.96 * w, z + 1.0, z + 3.88; W.hole(x, x + w, z, z + 4, a, b, lo, hi, 'metal', -0.1); W.box(a, b, lo, hi, G, 'glass', tone=0); W.box(a, b, z + 0.06, lo - 0.05, -0.05, 'spandrel'); W.box(x - 0.045, x + 0.045, z, z + 4, 0.12, 'metal', tone=0); W.box(x, x + w, lo - 0.05, lo, 0.03, 'metal', tone=0); W.box(x, x + w, z - 0.03, z + 0.05, 0.05, 'metal', tone=0)
    if (c * 5 + f * 3) % 7 == 0: W.box(a, b, lo + 2.0, lo + 2.05, G + 0.06, 'metal', tone=0)
W.shoot()
W = Wall('fins')  # 0.16..0.84 across, 0.12..0.90 up
for c, f, x, z, w in each(8):
    a, b, lo, hi = x + 0.16 * w, x + 0.84 * w, z + 0.48, z + 3.6; W.hole(x, x + w, z, z + 4, a, b, lo, hi, 'bronze', -0.08); W.box(a, b, lo, hi, G, 'glass', tone=0); W.box(x - 0.16, x + 0.16, z, z + 4, 0.34, 'limes', tone=0.3); W.box(x - 0.05, x + 0.05, z, z + 4, 0.44, 'bronze', tone=0); W.box(a, b, hi, z + 4.48, 0.0, 'bronze', tone=0.4); W.box(a, b, hi + 0.12, hi + 0.2, 0.06, 'bronze', tone=0); W.box(a, b, lo + 0.95, lo + 0.99, G + 0.08, 'metal', tone=0)
W.shoot()
W = Wall('trim')
W.box(-4, 20, -4, 20, 0, 'panel', tone=0.2)
W.shoot()
if not ONLY: bpy.ops.wm.save_as_mainfile(filepath=f'{BLEND}/facades.blend', compress=True)
print('DONE', flush=True)
