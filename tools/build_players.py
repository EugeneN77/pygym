"""Builds game/assets/players.bin + textures from MakeHuman CC0 assets.

Usage: python build_players.py <mpfb data dir> <system assets dir> <hair01 dir> <skins02 dir> <out dir>
Every output vertex keeps its link to the MakeHuman base mesh, so body and face
shapes ("morphs") apply to skin, kit, hair and joints alike.
"""
import glob, gzip, json, os, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
import ctypes
import meshoptimizer as mo
from meshoptimizer import simplifier as _ms
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mh

_u, _f, _b, _z = ctypes.POINTER(ctypes.c_uint), ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_ubyte), ctypes.c_size_t
_ms.lib.meshopt_simplifyWithAttributes.argtypes = [_u, _u, _z, _f, _z, _z, _f, _z, _f, _z, _b, _z, ctypes.c_float, ctypes.c_uint, _f]
_ms.lib.meshopt_simplify.argtypes = [_u, _u, _z, _f, _z, _z, _z, ctypes.c_float, ctypes.c_uint, _f]

DATA, SYS, HAIR1, SKIN2, OUT = sys.argv[1:6]
os.makedirs(OUT, exist_ok=True)
B = mh.Base(DATA)
T = B.target
NB = 13380  # body vertices

# ---------------------------------------------------------------- shapes
uni = lambda m, w: T(f'macrodetails/universal-male-young-{m}muscle-{w}weight')
cau, afr, asi = (T(f'macrodetails/{r}-male-young') for r in ('caucasian', 'african', 'asian'))
U0 = .74 * uni('max', 'average') + .26 * uni('max', 'max')
UH = 1.0 * uni('max', 'max')
UL = .72 * uni('max', 'average') + .28 * uni('average', 'average')
ideal = .5 * T('macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions')
pair = lambda p: T(p.replace('*', 'l')) + T(p.replace('*', 'r'))
# test-match builds: thick neck and shoulders, heavy thighs, calves and forearms
rugby = .35 * T('neck/measure-neck-circ-incr') + .45 * T('torso/torso-muscle-pectoral-incr') + .5 * T('torso/torso-muscle-dorsi-incr') + .5 * pair('arms/*-upperarm-shoulder-muscle-incr') \
    + .55 * pair('arms/*-upperarm-muscle-incr') + .55 * pair('arms/*-lowerarm-muscle-incr') + .6 * pair('legs/*-upperleg-muscle-incr') + .6 * pair('legs/*-lowerleg-muscle-incr') + .4 * pair('hands/*-hand-scale-incr')
base_shape = B.v + cau + U0 + ideal + rugby
FULL = {'heavy': UH - U0, 'lean': UL - U0, 'african': afr - cau, 'asian': asi - cau}
neck = T('neck/measure-neck-circ-incr')
FACE = {
    'neck': neck, 'fat': T('head/head-fat-incr'), 'square': T('head/head-square'), 'oval': T('head/head-oval'),
    'round': T('head/head-round'), 'age': T('head/head-age-incr'), 'long': T('head/head-scale-vert-incr'),
    'chin': T('chin/chin-prominent-incr'), 'chinw': T('chin/chin-width-incr'), 'jaw': T('chin/chin-bones-incr'),
    'nosew': T('nose/nose-width3-incr') + T('nose/nose-nostrils-width-incr'), 'hump': T('nose/nose-hump-incr'),
    'nosel': T('nose/nose-scale-depth-incr'), 'noseup': T('nose/nose-point-up'),
    'cheek': pair('cheek/*-cheek-bones-incr'), 'cheekv': pair('cheek/*-cheek-volume-decr'),
    'brow': T('forehead/forehead-nubian-incr'), 'mouthw': T('mouth/mouth-scale-horiz-incr'),
    'lips': T('mouth/mouth-lowerlip-volume-incr') + T('mouth/mouth-upperlip-volume-incr'),
    'ears': pair('ears/*-ear-rot-forward') if os.path.exists(DATA + '/targets/ears/l-ear-rot-forward.target.gz') else pair('ears/*-ear-scale-incr'),
}

# ---------------------------------------------------------------- rig
RIG = json.load(open(DATA + '/rigs/standard/rig.game_engine.json'))
RIG = RIG.get('bones', RIG)
W = json.load(open(DATA + '/rigs/standard/weights.game_engine.json'))['weights']
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
         'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
         'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
bi = {b: i for i, b in enumerate(BONES)}
wmat = np.zeros((len(B.v), len(BONES)))
for name, rows in W.items():
    if name == 'Root' or not rows:
        continue
    tgt = name if name in bi else 'hand_' + name[-1]
    for i, w in rows:
        wmat[int(i), bi[tgt]] += w
wmat /= np.maximum(wmat.sum(1, keepdims=True), 1e-9)
CUBES = {n: np.unique(B.f[B.g == g]) for n, g in B.groups.items() if n.startswith('joint-')}


def bone_head(name, v, end='head'):
    h = RIG[name][end]
    if h['strategy'] == 'CUBE':
        return v[CUBES[h['cube_name']]].mean(0)
    if h['strategy'] == 'MEAN':
        return v[h['vertex_indices']].mean(0)
    if h['strategy'] == 'VERTEX':
        return v[h['vertex_index']]
    raise ValueError(h)


def rot(axis, a):
    x, y, z = axis / np.linalg.norm(axis)
    c, s, C = np.cos(a), np.sin(a), 1 - np.cos(a)
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])


def curl(v):
    """Relax the straight MakeHuman fingers into a natural half-closed hand."""
    out = v.copy()
    for s in 'lr':
        sg = 1 if s == 'l' else -1
        fwd = bone_head('middle_01_' + s, v) - bone_head('hand_' + s, v)
        across = bone_head('index_01_' + s, v) - bone_head('pinky_01_' + s, v)
        acc = np.zeros_like(v)
        tot = np.zeros(len(v))
        for f, amt in (('index', .54), ('middle', .64), ('ring', .70), ('pinky', .74), ('thumb', .24)):
            M = np.eye(4)
            pn = np.cross(fwd, across)  # also close the spread between the fingers
            spread = {'index': -.17, 'middle': -.02, 'ring': .14, 'pinky': .30, 'thumb': -.34}[f]
            ax = across if f != 'thumb' else np.cross(fwd, across)
            for k in (1, 2, 3):
                b = f'{f}_0{k}_{s}'
                p = bone_head(b, v)
                R = np.eye(4)
                R[:3, :3] = rot(ax, sg * amt * (1 if f != 'thumb' else -1))
                if k == 1:
                    R[:3, :3] = R[:3, :3] @ rot(pn, spread)
                A, Bm = np.eye(4), np.eye(4)
                A[:3, 3], Bm[:3, 3] = p, -p
                M = M @ A @ R @ Bm
                rows = np.array(W[b])
                idx, w = rows[:, 0].astype(int), rows[:, 1]
                acc[idx] += w[:, None] * ((v[idx] @ M[:3, :3].T) + M[:3, 3])
                tot[idx] += w
        k = tot > 0
        out[k] = v[k] * (1 - np.minimum(tot[k], 1))[:, None] + acc[k] / np.maximum(tot[k], 1)[:, None]
    return out


V0 = curl(base_shape)
MORPH = {k: curl(base_shape + d) - V0 for k, d in FULL.items()}
MORPH.update({k: d for k, d in FACE.items()})
J = lambda n: V0[CUBES[n]].mean(0)
ground = V0[:NB, 1].min()

# ---------------------------------------------------------------- limb parameters
def along(p, a, b):
    d = b - a
    return (p - a) @ d / (d @ d)


tp = {}
for s in 'lr':
    tp['arm' + s] = along(V0, J(f'joint-{s}-shoulder'), J(f'joint-{s}-elbow'))
    tp['fore' + s] = along(V0, J(f'joint-{s}-elbow'), J(f'joint-{s}-hand'))
hip, knee, ankle = J('joint-l-upper-leg')[1], J('joint-l-knee')[1], J('joint-l-ankle')[1]
yy = V0[:, 1]
armw = wmat[:, [bi[b] for b in BONES if b.startswith(('upperarm', 'lowerarm', 'hand'))]].sum(1)
isl = V0[:, 0] > 0
armt = np.where(isl, tp['arml'], tp['armr'])
neckj, head_top = J('joint-neck'), V0[:NB, 1].max()
print('height %.2f hip %.2f knee %.2f ankle %.2f ground %.2f neck %.2f top %.2f' % (head_top - ground, hip, knee, ankle, ground, neckj[1], head_top))

FT = B.f[B.g == B.groups['helper-tights']]
fb = B.g == B.groups['body']
FB, FBT = B.f[fb], B.ft[fb]


def normals(v, tris):
    n = np.zeros_like(v)
    fn = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    for k in range(3):
        np.add.at(n, tris[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


NT = normals(V0, mh.tri(FT))
NBODY = normals(V0, mh.tri(FB))
P = dict(verts=[], base=[], off=[], uv=[], part=[], t=[], tris=[], n=0)
SKIN, JERSEY, SHORTS, SOCK, BOOT, EYE, CAP = range(7)


def snap(faces, off, coord, axis_of, val, tol):
    """Slide the open edge of a cut piece exactly onto the hem line."""
    e = {}
    for q in faces:
        for a, b in zip(q, np.roll(q, -1)):
            e[tuple(sorted((a, b)))] = e.get(tuple(sorted((a, b))), 0) + 1
    bd = np.unique([i for k, c in e.items() if c == 1 for i in k])
    for i in bd:
        d = val - coord[i]
        if abs(d) < tol:
            off[i] += axis_of(i) * d


def smooth(off, faces, it, lam=.5, fixed=None):
    ids = np.unique(faces)
    nb = {i: set() for i in ids}
    for q in faces:
        for a, b in zip(q, np.roll(q, -1)):
            nb[a].add(b); nb[b].add(a)
    p = V0 + off
    for _ in range(it):
        q = p.copy()
        for i in ids:
            if fixed is None or not fixed[i]:
                q[i] = p[i] + lam * (p[list(nb[i])].mean(0) - p[i])
        p = q
    return p - V0


def add(faces, off, part, uvf=None, uv=None, t=None):
    """Append a piece; vertices split per uv corner. base index keeps the morph link."""
    key, rows, tris = {}, [], []
    fu = faces if uvf is None else uvf
    for q, u in zip(faces, fu):
        ids = []
        for a, b in zip(q, u):
            k = (int(a), int(b))
            if k not in key:
                key[k] = P['n'] + len(rows)
                rows.append(k)
            ids.append(key[k])
        for i in range(1, len(ids) - 1):
            tris.append([ids[0], ids[i], ids[i + 1]])
    for a, b in rows:
        P['base'].append(a)
        P['off'].append(off[a])
        P['uv'].append(uv[b] if uv is not None else (0, 0))
        P['part'].append(part)
        P['t'].append(0 if t is None else t[a])
    P['n'] += len(rows)
    P['tris'] += tris


Z = np.zeros_like(V0)
cent = lambda f, c: c[f].mean(1)

# skin: head + neck, arms from under the sleeve, legs between shorts and socks
SLEEVE, HEM, SHORT_HEM, SOCK_TOP = .60, hip - .62, hip + (knee - hip) * .50, knee - .62
collar = neckj[1] - .25
fy, fa, fw = cent(FB, yy), cent(FB, armt), cent(FB, armw)
fz = cent(FB, V0[:, 2])
body_sel = ((fy > collar - .55) & (fw < .3) & (np.abs(cent(FB, V0[:, 0])) < 1.05)) | ((fw >= .3) & (fa > SLEEVE - .16)) | \
           ((fw < .3) & (fy < SHORT_HEM + .5) & (fy > SOCK_TOP - .25))
add(FB[body_sel], Z, SKIN, FBT[body_sel], B.vt)

# jersey
ty, ta, tw = cent(FT, yy), cent(FT, armt), cent(FT, armw)
sel = np.where(tw > .45, ta < SLEEVE, (ty > HEM) & (ty < neckj[1] + .15))
# do not let the hem run onto the thighs of the arms-down region
F = FT[sel.astype(bool)]
drape = np.clip((J('joint-spine-2')[1] + 1.2 - yy) / 3.0, 0, 1)
off = NT * (.085 + .10 * drape)[:, None]
sl = armw > .45
off[sl] = NT[sl] * (.09 + .10 * np.clip(armt[sl], 0, 1))[:, None]
off = smooth(off, F, 3)
snap(F, off, yy, lambda i: np.array([0, 1., 0]), HEM, .45)
for s, side in (('l', isl), ('r', ~isl)):
    d = J(f'joint-{s}-elbow') - J(f'joint-{s}-shoulder')
    e = np.where(side & sl, armt, 99)
    snap(F, off, e, lambda i, d=d: d, SLEEVE, .2)
snap(F, off, np.where(armw < .3, yy, 99), lambda i: np.array([0, 1., 0]), neckj[1] + .1, .3)
jt = np.where(sl, 1 + np.clip(armt / SLEEVE, 0, 1), np.clip((yy - HEM) / (neckj[1] + .1 - HEM), 0, 1) * .999)
add(F, off, JERSEY, t=jt)

# shorts
sel = (tw < .3) & (ty < hip + 1.15) & (ty > SHORT_HEM)
F = FT[sel]
k = np.clip((hip + .2 - yy) / (hip + .2 - SHORT_HEM), 0, 1)
axis = np.where(isl[:, None], J('joint-l-upper-leg') * .5 + J('joint-l-knee') * .5, J('joint-r-upper-leg') * .5 + J('joint-r-knee') * .5)
rad = V0 - axis
rad[:, 1] = 0
rad /= np.maximum(np.linalg.norm(rad, axis=1, keepdims=True), 1e-6)
inner = np.clip(1 - np.abs(V0[:, 0]) / .45, 0, 1)
off = NT * (.05 + .05 * k)[:, None] + rad * (.20 * k ** 1.5 * (1 - .75 * inner))[:, None]
off = smooth(off, F, 2)
snap(F, off, yy, lambda i: np.array([0, 1., 0]), SHORT_HEM, .5)
add(F, off, SHORTS, t=np.clip((hip + 1.15 - yy) / (hip + 1.15 - SHORT_HEM), 0, 1))

# socks and boots
BOOT_TOP = ankle - .12
F = FT[(ty < SOCK_TOP) & (ty > BOOT_TOP - .35)]
off = NT * .045
snap(F, off, yy, lambda i: np.array([0, 1., 0]), SOCK_TOP, .4)
add(F, off, SOCK, t=np.clip((SOCK_TOP - yy) / (SOCK_TOP - ankle), 0, 1))
F = FT[ty < BOOT_TOP]
off = smooth(NT * .10, F, 2)
low = yy + off[:, 1] < ground + .12
off[low, 1] = ground - .06 - yy[low]
snap(F, off, yy, lambda i: np.array([0, 1., 0]), BOOT_TOP, .35)
add(F, off, BOOT, t=np.clip((yy - ground) / (BOOT_TOP - ground), 0, 1))

# eyes: fitted low-poly eyes, uv pointing at the spare corner of the skin atlas
eye = mh.Clo(SYS + '/eyes/low-poly/low-poly.mhclo')
eye_base = eye.idx[:, 0]
ev = eye.fit(V0)
o2 = np.zeros((len(V0) + len(ev), 3))
start = P['n']
key, rows = {}, []
for q, u in zip(eye.f, eye.ft):
    ids = []
    for a, b in zip(q, u):
        if (a, b) not in key:
            key[(a, b)] = start + len(rows)
            rows.append((a, b))
        ids.append(key[(a, b)])
    for i in range(1, len(ids) - 1):
        P['tris'].append([ids[0], ids[i], ids[i + 1]])
for a, b in rows:
    P['base'].append(eye_base[a]); P['off'].append(ev[a] - V0[eye_base[a]]); P['uv'].append(eye.vt[b]); P['part'].append(EYE); P['t'].append(0)
P['n'] += len(rows)

base, off = np.array(P['base']), np.array(P['off'])
uv, part, tt = np.array(P['uv'], float), np.array(P['part']), np.array(P['t'], float)
tris = np.array(P['tris'])
pos = V0[base] + off
print('verts', len(base), 'tris', len(tris), {n: int((part[tris[:, 0]] == i).sum()) for i, n in enumerate('skin jersey shorts sock boot eye cap'.split())})

# ---------------------------------------------------------------- head regions (scalp, beard, lips)
def moved(d):
    return np.linalg.norm(d, axis=1) > .004


faces_solid = lambda n: np.array([int(k) for k in json.load(gzip.open(f'{DATA}/uv_layers/{n}.json.gz'))])
scalpf, lipsf = B.f[faces_solid('scalp_solid')], B.f[faces_solid('lips_solid')]
scalp = np.zeros(len(V0)); np.add.at(scalp, scalpf.ravel(), 1); scalp = np.minimum(scalp / 3, 1)
lips = np.zeros(len(V0)); lips[lipsf.ravel()] = 1
ear = moved(pair('ears/*-ear-scale-incr'))
nose = moved(T('nose/nose-base-down'))
eyey, mouth, jawj = J('joint-l-eye')[1], J('joint-mouth'), J('joint-jaw')
earv = V0[:NB][ear[:NB]]
ear_low, ear_front = earv[:, 1].min(), earv[:, 2].max()
lipv = V0[lips > 0]
mouth = np.array([0, lipv[:, 1].mean(), lipv[:, 2].max()])
zf = lipv[:, 2].max()
nose_low = lipv[:, 1].max() + .14
chin_low = V0[:NB][(np.abs(V0[:NB, 0]) < .1) & (V0[:NB, 2] > zf - .45) & (yy[:NB] > neckj[1])][:, 1].min()
f = np.clip((V0[:, 2] - ear_front) / (zf - ear_front), 0, 1)            # 0 at ear, 1 at mouth front
upper = np.interp(f, [0, .12, .35, .62, .8, 1], [eyey - .05, ear_low + .25, mouth[1] + .22, mouth[1] + .16, nose_low + .02, nose_low + .02])
lower = np.interp(f, [0, .3, 1], [ear_low - .35, chin_low - .35, chin_low - .45])
st = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
nosev = moved(T('nose/nose-volume-incr')) | moved(T('nose/nose-point-up'))
beard = st(-.16, .14, upper - yy) * st(-.12, .22, yy - lower) * (~nosev) * (V0[:, 2] > ear_front - .12) * (1 - lips) * (~ear) * (np.arange(len(V0)) < NB)
beard *= (wmat[:, bi['head']] + wmat[:, bi['neck_01']]) > .5
scalp *= ~ear
# generous patch for the beard shells; the exact line is drawn per pixel by the renderer from the landmarks in meta.face
beardp = ((upper + .45 > yy) & (yy > lower - .4) & ~nosev & ~ear & (V0[:, 2] > ear_front - .25) & (np.arange(len(V0)) < NB) & (wmat[:, bi['head']] + wmat[:, bi['neck_01']] > .5)).astype(float)
print('landmarks eye %.2f mouth %.2f nose %.2f chin %.2f ear %.2f' % (eyey, mouth[1], nose_low, chin_low, ear_low), 'beard', int((beard > .5).sum()), 'scalp', int((scalp > .5).sum()))

# ---------------------------------------------------------------- ambient occlusion
def ao(points, nrm, otris, opos, rays=48, dist=2.5):
    import mathutils
    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromPolygons([tuple(p) for p in opos], [tuple(map(int, t)) for t in otris])
    rng = np.random.default_rng(1)
    d = rng.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = np.zeros(len(points))
    for i, (p, n) in enumerate(zip(points, nrm)):
        h = d * np.sign(d @ n)[:, None]
        w = h @ n
        o = mathutils.Vector(p + n * .06)
        hit = 0
        for r, wi in zip(h, w):
            q = bvh.ray_cast(o, mathutils.Vector(r), dist)
            if q[0] is not None:
                hit += wi * (1 - .5 * q[3] / dist)
        out[i] = 1 - hit / w.sum()
    return out


weld = {}
wid = np.array([weld.setdefault((int(b), int(p)), len(weld)) for b, p in zip(base, part)])
nn = normals(np.array([pos[np.argmax(wid == k)] if False else pos[i] for k, i in sorted({k: i for i, k in reversed(list(enumerate(wid)))}.items())]), wid[tris])[wid]
import bpy  # noqa: F401  (provides mathutils)
AO = ao(pos, nn, tris, pos)
print('ao', AO.min().round(2), AO.mean().round(2))

# ---------------------------------------------------------------- LODs (share the vertex buffer)
def lod(target, err):
    idx = tris.astype(np.uint32).ravel()
    attrs = np.concatenate([nn * .6, uv * 2.0, part[:, None] * 5.0], 1).astype(np.float32)
    dst = np.zeros_like(idx)
    n = mo.simplify_with_attributes(dst, idx, pos.astype(np.float32), attrs, np.array([.3, .3, .3, 1, 1, 1], np.float32),
                                    target_index_count=target * 3, target_error=err)
    return dst[:n].reshape(-1, 3)


# ---------------------------------------------------------------- hair
HS = SYS + '/hair/%s/%s.mhclo'
H1 = HAIR1 + '/hair/%s/%s.mhclo'
STYLES = [('crew', H1 % (('culturalibre_hair_02',) * 2)), ('tousled', H1 % (('cortu_short_messy_hair',) * 2)),
          ('wavy', H1 % (('culturalibre_hair_05',) * 2)), ('bun', H1 % (('rehmanpolanski_hair_bun_brown',) * 2)),
          ('pony', HS % (('ponytail01',) * 2)), ('afro', HS % (('afro01',) * 2)), ('long', H1 % (('culturalibre_hair_01',) * 2)),
          ('braid', HS % (('braid01',) * 2)), ('quiff', HS % (('short01',) * 2)), ('neat', HS % (('short04',) * 2))]
CELL, COLS, ROWS = 512, 4, 3
atlas = np.zeros((ROWS * CELL, COLS * CELL, 2), np.uint8)
hairs = {}
MK = list(MORPH)


def hair_piece(name, path, cell):
    c = mh.Clo(path)
    img = [p for p in glob.glob(c.dir + '/*.png') if not any(s in os.path.basename(p).lower() for s in ('normal', 'spec', 'bump', 'nrm'))][0]
    im = np.asarray(Image.open(img).convert('RGBA').resize((CELL, CELL), Image.LANCZOS)).astype(float)
    a = im[..., 3] / 255
    lum = im[..., :3] @ [.3, .59, .11]
    m = (lum * a).sum() / max(a.sum(), 1)
    sd = np.sqrt((((lum - m) ** 2) * a).sum() / max(a.sum(), 1))
    lum = np.clip(128 + (lum - m) * 42 / max(sd, 6), 0, 255) * (a > .02) + 128 * (a <= .02)
    r, co = divmod(cell, COLS)
    atlas[r * CELL:(r + 1) * CELL, co * CELL:(co + 1) * CELL] = np.stack([lum, a * 255], -1)
    key, rows, tr = {}, [], []
    for q, u in zip(c.f, c.ft):
        ids = [key.setdefault((x, y), len(key)) for x, y in zip(q, u)]
        tr += [[ids[0], ids[i], ids[i + 1]] for i in range(1, len(ids) - 1)]
    rows = np.array(list(key))
    p = c.fit(V0)[rows[:, 0]]
    w3, i3 = c.w[rows[:, 0]], c.idx[rows[:, 0]]
    huv = c.vt[rows[:, 1]] % 1.0
    huv = np.clip(huv, .004, .996)
    huv = np.stack([(co + huv[:, 0]) / COLS, 1 - (r + 1 - huv[:, 1]) / ROWS], 1)
    tr = np.array(tr)
    if len(tr) > 2600:
        dst = np.zeros(len(tr) * 3, np.uint32)
        n = mo.simplify_with_attributes(dst, tr.astype(np.uint32).ravel(), p.astype(np.float32), huv.astype(np.float32), np.array([1, 1], np.float32),
                                        target_index_count=2600 * 3, target_error=.05)
        tr = dst[:n].reshape(-1, 3)
        used, inv = np.unique(tr, return_inverse=True)
        tr = inv.reshape(-1, 3); p, w3, i3, huv = p[used], w3[used], i3[used], huv[used]
    dl = {k: (MORPH[k][i3] * w3[:, :, None]).sum(1) for k in MK}
    # hair below the collar follows the upper spine instead of the head
    wb = np.clip((neckj[1] + .55 - p[:, 1]) / .8, 0, 1) * .8
    hairs[name] = dict(pos=p, uv=huv, tris=tr, delta=dl, spine=wb)
    print('hair', name, len(p), len(tr))


for i, (n, p) in enumerate(STYLES):
    hair_piece(n, p, i)
hair_piece('brows', SYS + '/eyebrows/eyebrow001/eyebrow001.mhclo', 10)
hair_piece('brows2', SYS + '/eyebrows/eyebrow010/eyebrow010.mhclo', 11)


def shell(name, mask, thresh):
    """Region patch that the renderer extrudes into fur layers (buzz cuts, beards)."""
    m = (mask[FB] > thresh).any(1)
    F, U = FB[m], FBT[m]
    ids = np.unique(F)
    rm = {int(a): i for i, a in enumerate(ids)}
    tr = np.array([[rm[int(q[0])], rm[int(q[i])], rm[int(q[i + 1])]] for q in F for i in (1, 2)])
    uvv = np.zeros((len(ids), 2))
    for q, u in zip(F, U):
        for a, b in zip(q, u):
            uvv[rm[int(a)]] = B.vt[b]
    if len(tr) > 700:
        p = V0[ids].astype(np.float32)
        dst = np.zeros(len(tr) * 3, np.uint32)
        n = mo.simplify_with_attributes(dst, tr.astype(np.uint32).ravel(), p, mask[ids, None].astype(np.float32), np.array([.5], np.float32),
                                        target_index_count=700 * 3, target_error=.05)
        tr = dst[:n].reshape(-1, 3)
        used, inv = np.unique(tr, return_inverse=True)
        tr, ids, uvv = inv.reshape(-1, 3), ids[used], uvv[used]
    hairs[name] = dict(pos=V0[ids], uv=uvv, tris=tr, nrm=NBODY[ids], mask=mask[ids], delta={k: MORPH[k][ids] for k in MK}, spine=np.zeros(len(ids)))
    print('shell', name, len(ids), len(tr))


shell('scalp', scalp, .15)
shell('beard', beardp, .5)

# scrum cap: a clean shell of revolution fitted around scalp and ears
hv = np.arange(NB)[(wmat[:NB, bi['head']] > .6) & (yy[:NB] > ear_low - .1)]
hc = np.array([0, (ear_low + head_top) / 2 - .1, (V0[hv, 2].min() + ear_front + .3) / 2])
dirs = V0[hv] - hc
rr = np.linalg.norm(dirs, axis=1)
dirs = dirs / rr[:, None]
NA, NE = 40, 13
p, az_el, ids = [], [], []
for ia in range(NA):
    az = 2 * np.pi * ia / NA                                   # 0 = face
    face = st(np.cos(np.radians(74)), np.cos(np.radians(52)), np.cos(az))
    back = st(.2, .9, -np.cos(az))
    ymin = (1 - face) * (ear_low - .10 + back * .12) + face * (eyey + .62)
    for ie in range(NE + 1):
        u = ie / NE
        el = (1 - u) * -1.05 + u * np.pi / 2
        d = np.array([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)])
        w = np.exp((dirs @ d - 1) * 55)
        r = (w * rr).sum() / w.sum()
        r = .5 * r + .5 * rr[np.argmax(w)] + .20
        q = hc + d * r
        if q[1] < ymin:                                        # slide along the edge of the opening
            k = np.linspace(el, np.pi / 2, 60)
            for e2 in k:
                d2 = np.array([np.sin(az) * np.cos(e2), np.sin(e2), np.cos(az) * np.cos(e2)])
                w = np.exp((dirs @ d2 - 1) * 55)
                q = hc + d2 * (.5 * (w * rr).sum() / w.sum() + .5 * rr[np.argmax(w)] + .20)
                if q[1] >= ymin:
                    break
        p.append(q)
        ids.append(hv[np.argmin(((V0[hv] - q) ** 2).sum(1))])
p, ids = np.array(p), np.array(ids)
g = p.reshape(NA, NE + 1, 3)
for _ in range(3):
    g[:, 1:-1] = .5 * g[:, 1:-1] + .125 * (np.roll(g, 1, 0) + np.roll(g, -1, 0))[:, 1:-1] + .125 * (g[:, :-2] + g[:, 2:])
g[:, -1] = g[:, -1].mean(0)
p = g.reshape(-1, 3)
vid = lambda a, e: (a % NA) * (NE + 1) + e
tr = np.array([t for a_ in range(NA) for e_ in range(NE) for t in ([vid(a_, e_), vid(a_ + 1, e_), vid(a_ + 1, e_ + 1)], [vid(a_, e_), vid(a_ + 1, e_ + 1), vid(a_, e_ + 1)])])
c0 = hc
q = p - c0
capuv = np.stack([np.arctan2(q[:, 0], q[:, 2]) / np.pi, q[:, 1] / 1.2], 1)
hairs['cap'] = dict(pos=p, uv=capuv, tris=tr, delta={k: MORPH[k][ids] for k in MK}, spine=np.zeros(len(ids)))
print('cap', len(ids), len(tr))

# ---------------------------------------------------------------- write
sections, blob = {}, bytearray()


def put(name, arr):
    while len(blob) % 4:
        blob.append(0)
    sections[name] = [str(arr.dtype), len(blob), int(arr.size)]
    blob.extend(arr.tobytes())


Q = 1.2 / 32767  # metres per unit for positions (+-1.2 m)
org = np.array([0, ground, 0])
metre = lambda a: a / 10
q16 = lambda a, s=Q: np.clip(np.round(metre(a) / s), -32767, 32767).astype(np.int16)
cy = 1.0  # recentre height so +-1.2 m covers a standing player
put('pos', q16(pos - org - [0, 10 * cy, 0]))
put('uv', np.clip(uv * 65535, 0, 65535).astype(np.uint16))
put('part', part.astype(np.uint8))
put('t', np.clip(tt * 127, 0, 255).astype(np.uint8))
put('ao', (AO * 255).astype(np.uint8))
put('weld', wid.astype(np.uint16))
put('mask', np.stack([scalp[base] * (part == SKIN), beard[base] * (part == SKIN), lips[base] * (part == SKIN), (~low[base]) * 0.0], 1).clip(0, 1).__mul__(255).astype(np.uint8))
w = wmat[base].copy()
eb = part == EYE
w[eb] = 0; w[eb, bi['head']] = 1
o4 = np.argsort(-w, 1)[:, :4]
w4 = np.take_along_axis(w, o4, 1)
w4 /= w4.sum(1, keepdims=True)
wi = np.round(w4 * 255).astype(int); wi[:, 0] += 255 - wi.sum(1)
put('skinIndex', o4.astype(np.uint8)); put('skinWeight', wi.astype(np.uint8))
put('lod0', tris.astype(np.uint16).ravel())
L1, L2 = lod(5200, .02), lod(1900, .08)
print('lods', len(tris), len(L1), len(L2))
put('lod1', L1.astype(np.uint16).ravel()); put('lod2', L2.astype(np.uint16).ravel())
QD = .3 / 32767
heads = np.array([bone_head(b, V0) for b in BONES])
put('joints', metre(heads - org).astype(np.float32))
for k in MK:
    d = MORPH[k][base]
    nz = np.nonzero(np.abs(d).max(1) > .001)[0]
    put('m.' + k + '.i', nz.astype(np.uint16)); put('m.' + k + '.d', q16(d[nz], QD))
    jd = np.array([bone_head(b, V0 + MORPH[k]) for b in BONES]) - heads
    gd = 0 if k in FACE else (V0 + MORPH[k])[:NB, 1].min() - ground
    put('m.' + k + '.j', metre(jd - [0, gd, 0]).astype(np.float32))
    sections['m.' + k + '.g'] = float(gd / 10)
for n, h in hairs.items():
    put(f'h.{n}.pos', q16(h['pos'] - org - [0, 10 * cy, 0])); put(f'h.{n}.uv', h['uv'].astype(np.float32))
    put(f'h.{n}.idx', h['tris'].astype(np.uint16).ravel()); put(f'h.{n}.spine', (h['spine'] * 255).astype(np.uint8))
    if 'nrm' in h:
        put(f'h.{n}.nrm', (h['nrm'] * 127).astype(np.int8)); put(f'h.{n}.mask', (h['mask'] * 255).astype(np.uint8))
    for k in MK:
        d = h['delta'][k]
        if np.abs(d).max() > .004:
            put(f'h.{n}.m.{k}', q16(d, QD))
fy = lambda y: float((y - ground) / 10)
meta = dict(sections=sections, face=[fy(eyey), fy(mouth[1]), fy(nose_low), fy(chin_low), fy(ear_low), float(ear_front / 10), float(zf / 10), float(hc[2] / 10)], bones=BONES, parent=PARENT, q=Q, qd=QD, cy=cy, morphs=MK, n=len(base),
            collar=float((neckj[1] - ground) / 10), hem=float((HEM - ground) / 10), hip=float((hip - ground) / 10),
            sleeve=SLEEVE, height=float((head_top - ground) / 10), welds=int(wid.max() + 1))
j = json.dumps(meta).encode()
j += b' ' * (-len(j) % 4)
open(OUT + '/players.bin', 'wb').write(len(j).to_bytes(4, 'little') + j + bytes(blob))
print('players.bin', os.path.getsize(OUT + '/players.bin') // 1024, 'KB')

# hair atlas: luminance in RGB, alpha in A
Image.fromarray(np.dstack([atlas[..., 0]] * 3 + [atlas[..., 1]])).save(OUT + '/hair.webp', quality=88, method=6, exact=True)

# ---------------------------------------------------------------- skins (eyes tucked into the unused mouth area)
SK = dict(light=SYS + '/skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png',
          freckled=SKIN2 + '/skins/toigo_light_skin_male_ginger/young_lightskinned_male_diffuse_Ginger.png',
          brown=SKIN2 + '/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage.png',
          dark=SYS + '/skins/young_african_male/young_darkskinned_male_diffuse.png')
eyes = [Image.open(SYS + f'/eyes/materials/{c}_eye.png').convert('RGB').resize((128, 128), Image.LANCZOS) for c in ('brown', 'blue', 'green')]
for n, p in SK.items():
    im = Image.open(p).convert('RGB')
    a = np.asarray(im).copy()
    if n == 'brown':  # fill the black background so mip-maps do not bleed
        hole = a.sum(2) < 12
        a[hole] = np.median(a[~hole], 0)
        im = Image.fromarray(a)
    im = im.resize((1024, 1024), Image.LANCZOS)
    for i, e in enumerate(eyes):
        im.paste(e, (i * 128, 880))  # over the feet, which are always inside boots
    im.save(f'{OUT}/skin_{n}.webp', quality=86, method=6)
print(sorted((f, os.path.getsize(OUT + '/' + f) // 1024) for f in os.listdir(OUT)))
