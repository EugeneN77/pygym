"""Simulates the kit as cloth on a player and keeps the creases, for the renderer's fabric.

Usage: python bake_folds.py <assets dir> jersey|shorts <out> 0|1   (one process per garment and pose, about 3 minutes each)
       python bake_folds.py <assets dir> pack <out>                 -> assets/folds.webp
Two poses each: at ease, and mid-stride with the body twisted (the renderer mirrors that one for the other side).
"""
import json, os, sys, time
import numpy as np

A, MODE, OUT = sys.argv[1:4]
PX = 512  # pixels per metre in the atlas
AREA = {'jersey': (.64, 1.0), 'shorts': (.60, .5)}  # lowest point and height, metres

if MODE == 'pack':
    from PIL import Image
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    from scipy.spatial import cKDTree

    def load(g, k):  # nothing beyond the edge of the cloth
        im, V = np.load(f'{OUT}{g}{k}.npy'), np.load(f'{OUT}{g}{k}.npz')['V']; y0, h = AREA[g]
        xy = np.stack(np.meshgrid((np.arange(PX) + .5) / PX - .5, y0 + (np.arange(int(h * PX)) + .5) / PX), -1).reshape(-1, 2)
        d = cKDTree(V[:, :2]).query(xy)[0].reshape(im.shape[0], PX); m = d < .008
        i = distance_transform_edt(~m, return_distances=False, return_indices=True)  # carry the edge outwards, then fade the slopes
        return np.concatenate([im[:, :PX][tuple(i)], im[:, PX:][tuple(i)]], 1), np.tile(np.clip(1.5 - d / .008, 0, 1), 2)
    j, s = ([load(g, k) for k in (0, 1)] for g in ('jersey', 'shorts'))

    def slopes(h):  # metres per metre, along x and y; the two halves (front, back) are separate
        q = [np.gradient(gaussian_filter(x, 1.8), 1 / PX) for x in (h[:, :PX], h[:, PX:])]
        return [np.concatenate([a[i] for a in q], 1) for i in (1, 0)]
    P = [[np.concatenate([x * s[k][1], y * j[k][1]], 0)[::-1] for x, y in zip(slopes(s[k][0]), slopes(j[k][0]))] for k in (0, 1)]  # jersey above shorts
    im = np.concatenate([np.concatenate([a, b], 1) for a, b in P], 0)   # left: along x, right: along y; at ease above mid-stride
    Image.fromarray(np.clip(128 + im / .9 * 127, 0, 255).astype(np.uint8)).convert('RGB').save(A + '/folds.webp', quality=74, method=6)
    print('folds.webp', im.shape, 'slope rms', im.std().round(3), os.path.getsize(A + '/folds.webp') // 1024, 'KB'); sys.exit()

import bpy
from scipy.interpolate import griddata
from scipy.sparse import coo_matrix, diags

raw = open(A + '/players.bin', 'rb').read()
n = int.from_bytes(raw[:4], 'little')
M = json.loads(raw[4:4 + n])
get = lambda k: np.frombuffer(raw, M['sections'][k][0], M['sections'][k][2], 4 + n + M['sections'][k][1])
pos = get('pos').reshape(-1, 3) * M['q'] + [0, M['cy'], 0]
part, weld, tri = get('part'), get('weld'), get('lod0').reshape(-1, 3)
si, sw, J = get('skinIndex').reshape(-1, 4), get('skinWeight').reshape(-1, 4) / 255., get('joints').reshape(-1, 3)
W = np.zeros((len(pos), 22)); np.add.at(W, (np.arange(len(pos))[:, None], si), sw)
T = tri[part[tri[:, 0]] == (1 if MODE == 'jersey' else 2)]
u, first, inv = np.unique(weld[T], return_index=True, return_inverse=True)
v0 = T.ravel()[first]
V, W, F = pos[v0], W[v0], inv.reshape(-1, 3)


def adj(F, n):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    m = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); m.data[:] = 1
    return diags(1 / np.maximum(np.asarray(m.sum(1)).ravel(), 1)) @ m


def edges(F):
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    return np.unique(e, axis=0, return_inverse=True, return_counts=True)


def rim(F):
    e, _, c = edges(F); return np.unique(e[c == 1])


for level in range(3):  # finer weave, rounded surface
    e, idx, _ = edges(F); idx = idx.reshape(3, -1); k = len(V)
    V = np.concatenate([V, V[e].mean(1)]); W = np.concatenate([W, W[e].mean(1)])
    a, b, c = F.T; ab, bc, ca = idx + k
    F = np.concatenate([np.stack(t, 1) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
    L = adj(F, len(V)); r = rim(F); keep = V[r].copy()
    for _ in range(3):
        V = V + .5 * (L @ V - V); V[r] = keep


def normals(V):
    f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); o = np.zeros_like(V)
    for k in range(3): np.add.at(o, F[:, k], f)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)


def rot(ax, deg):
    ax = np.array(ax, float); ax /= np.linalg.norm(ax); a = np.radians(deg); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


B = {b: i for i, b in enumerate(M['bones'])}
X, Y, Z = np.eye(3)
EASE = {'upperarm_l': [(Z, -34)], 'upperarm_r': [(Z, 34)], 'spine_02': [(X, 4)]} if MODE == 'jersey' else {'thigh_l': [(X, -6)], 'thigh_r': [(X, 5)]}
STRIDE = {'spine_01': [(Y, 11), (X, 6)], 'spine_02': [(Y, 13), (Z, 4)], 'spine_03': [(Y, 12)], 'upperarm_l': [(Z, -40), (X, 42)], 'upperarm_r': [(Z, 42), (X, -48)], 'clavicle_r': [(Y, 8)]} if MODE == 'jersey' \
    else {'thigh_l': [(X, -58)], 'thigh_r': [(X, 24)], 'pelvis': [(Y, -8)]}


def skin(P, pose, k):
    R, t = [None] * 22, [None] * 22
    for i, p in enumerate(M['parent']):
        r = np.eye(3)
        for ax, d in pose.get(M['bones'][i], []): r = rot(ax, d * k) @ r
        if p < 0: R[i], t[i] = r, J[i] - r @ J[i]
        else: R[i] = R[p] @ r; j = R[p] @ J[i] + t[p]; t[i] = j - R[i] @ J[i]
    return sum(W[:, [i]] * (P @ R[i].T + t[i]) for i in range(22))


def mesh(name, V):
    m = bpy.data.meshes.new(name); m.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o


N0 = normals(V)
body = V - N0 * (.013 if MODE == 'jersey' else .010)
FR, MOVE = 34, 20


def simulate(pose):
    T0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, FR; sc.gravity = (0, -9.8, 0)
    b = mesh('body', body); b.shape_key_add(name='0')
    K = 9
    for i in range(1, K + 1):
        s = b.shape_key_add(name=str(i)); s.data.foreach_set('co', skin(body, pose, i / K).astype(np.float32).ravel())
        f = 1 + (i / K) * MOVE; st = MOVE / K
        for fr, val in ((f - st, 0), (f, 1), (f + st, 0 if i < K else 1)): s.value = val; s.keyframe_insert('value', frame=fr)
        for fc in getattr(b.data.shape_keys.animation_data.action, 'fcurves', []):
            for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    c = b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .002; b.collision.cloth_friction = 12
    g = mesh('kit', V); grp = g.vertex_groups.new(name='pin')
    top = np.nonzero(V[:, 1] > (V[:, 1].max() - (.03 if MODE == 'jersey' else .05)) if MODE == 'shorts' else (np.abs(V[:, 0]) < .1) & (V[:, 1] > V[:, 1].max() - .03))[0]
    grp.add(top.tolist(), 1, 'REPLACE')
    # the pinned rim follows the body
    g.shape_key_add(name='0')
    for i in range(1, K + 1):
        s = g.shape_key_add(name=str(i)); s.data.foreach_set('co', skin(V, pose, i / K).astype(np.float32).ravel()); f = 1 + (i / K) * MOVE; st = MOVE / K
        for fr, val in ((f - st, 0), (f, 1), (f + st, 0 if i < K else 1)): s.value = val; s.keyframe_insert('value', frame=fr)
    m = g.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 5; s.mass = .18; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 4; s.bending_stiffness = .06; s.bending_model = 'ANGULAR'
    s.tension_damping = s.compression_damping = 6; s.bending_damping = .3; s.air_damping = 2; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = s.shrink_max = -.07
    m.collision_settings.distance_min = .003; m.collision_settings.collision_quality = 2; m.point_cache.frame_start, m.point_cache.frame_end = 1, FR
    for f in range(1, FR + 1):
        sc.frame_set(f); print(f, round(time.time() - T0), flush=True)
    e = g.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; o = np.zeros(len(V) * 3, np.float32); e.vertices.foreach_get('co', o)
    return o.reshape(-1, 3).astype(float)


def creases(P):
    S = P.copy(); r = rim(F)
    for _ in range(110): S = S + .5 * (L @ S - S); S[r] = P[r] * .5 + S[r] * .5
    return np.clip(((P - S) * normals(S)).sum(1), -.012, .012)


y0, h = AREA[MODE]; H = int(h * PX)
gx, gy = np.meshgrid((np.arange(PX) + .5) / PX - .5, y0 + (np.arange(H) + .5) / PX)
k = int(sys.argv[4])
pose = (EASE, STRIDE)[k]; P = simulate(pose); d = creases(P); np.savez(f'{OUT}{MODE}{k}.npz', V=V, P=P, F=F, d=d); print(MODE, 'verts', len(V), 'crease mm', (d.std() * 1000).round(2), 'moved', np.linalg.norm(P - skin(V, pose, 1), axis=1).mean().round(3))
im = np.zeros((H, PX * 2))
for side, sel in ((0, N0[:, 2] > -.15), (1, N0[:, 2] < .15)):
    q = V[sel]; g = griddata(q[:, :2], d[sel], (gx, gy), 'linear'); near = griddata(q[:, :2], d[sel], (gx, gy), 'nearest'); im[:, side * PX:(side + 1) * PX] = np.where(np.isnan(g), near, g)
np.save(f'{OUT}{MODE}{k}.npy', im)
