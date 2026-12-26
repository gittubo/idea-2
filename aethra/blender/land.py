"""Land shaping shared by mountains.py (Veladara) and volcano.py (Oblivion): smooth noise, erosion by simulated rivers, pictures, meshes."""
import bpy
import numpy as np

def value(n, cells, seed):  # smooth random field in 0..1
    r = np.random.default_rng(seed).random((cells + 3, cells + 3)); t = np.linspace(0, cells, n); i = np.minimum(t.astype(int), cells); f = t - i; f = f * f * f * (f * (f * 6 - 15) + 10)
    a = r[i][:, i] * (1 - f) + r[i][:, i + 1] * f; b = r[i + 1][:, i] * (1 - f) + r[i + 1][:, i + 1] * f; g = f[:, None]; return a * (1 - g) + b * g
def fbm(n, cells, octs, seed, gain=0.5):
    s = np.zeros((n, n)); amp, tot = 1.0, 0.0
    for o in range(octs): s += amp * value(n, cells * 2 ** o, seed + o); tot += amp; amp *= gain
    return s / tot
def blur(a, r):
    for ax in (0, 1):
        for _ in range(2): c = np.cumsum(np.pad(a, [(r + 1, r) if k == ax else (0, 0) for k in (0, 1)], 'edge'), ax); a = (np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)
    return a
def up(a, n):  # smooth enlarge
    m = a.shape[0]; t = np.linspace(0, m - 1, n); i = np.clip(t.astype(int), 0, m - 2); f = t - i
    def ax(a):
        p = lambda k: a[np.clip(i + k, 0, m - 1)]; g = f[:, None]; return 0.5 * (2 * p(0) + (p(1) - p(-1)) * g + (2 * p(-1) - 5 * p(0) + 4 * p(1) - p(2)) * g * g + (3 * p(0) - p(-1) - 3 * p(1) + p(2)) * g ** 3)
    return ax(ax(a).T).T
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def mixc(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
def image(name, a, data=False):
    S = a.shape[0]
    im = bpy.data.images.new(name, S, S); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; b = np.ones((S, S, 4), np.float32); b[..., :3] = a[::-1]; im.pixels.foreach_set(b.ravel()); im.pack(); return im
def erode(h, lift, fixed, dx, steps, up=7.0, cut=0.135, rest=2.7):  # returns the worn land and how much water crosses each point
    N = h.shape[0]; off = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]; idx = np.arange(N * N).reshape(N, N)
    for it in range(steps):  # rivers: water runs to the steepest neighbour, and cuts deeper where more of it gathers
        P = np.pad(h, 1, 'constant', constant_values=1e9); I = np.pad(idx, 1); best = np.zeros((N, N)); rec = idx.copy(); dist = np.full((N, N), dx)
        for a, b in off:
            d = dx * (2 ** 0.5 if a and b else 1); s = (h - P[1 + a:N + 1 + a, 1 + b:N + 1 + b]) / d; m = s > best; best[m] = s[m]; rec[m] = I[1 + a:N + 1 + a, 1 + b:N + 1 + b][m]; dist[m] = d
        order = np.argsort(h, axis=None).tolist(); R = rec.ravel().tolist(); area = [1.0] * (N * N)
        for i in reversed(order):
            j = R[i]
            if j != i: area[j] += area[i]
        A_ = np.array(area); F = (cut * A_ ** 0.46 * dx / dist.ravel()).tolist(); H = (h + lift * up).ravel().tolist(); fx = fixed.ravel().tolist()
        for i in order:
            j = R[i]
            if fx[i]: H[i] = 0.0
            elif j != i: H[i] = max((H[i] + F[i] * H[j]) / (1 + F[i]), H[j] + 0.01) if H[i] > H[j] else H[i]
        h = np.array(H).reshape(N, N)
        lim = dx * rest  # loose rock slides until it rests
        for _ in range(2):
            for a, b in ((0, 1), (1, 0)):
                d = np.diff(h, axis=1 if b else 0); mv = np.sign(d) * np.maximum(np.abs(d) - lim, 0) * 0.35; h += np.pad(mv, ((0, a), (0, b))) - np.pad(mv, ((a, 0), (b, 0)))
        h[fixed] = 0
    return h, A_
