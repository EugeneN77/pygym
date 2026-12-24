"""Minimal MakeHuman (CC0) loader: base mesh, shape targets and .mhclo clothing/hair fitting."""
import gzip, os
import numpy as np


class Base:
    def __init__(self, data):
        self.data = data
        v, vt, f, ft, g, groups, cur = [], [], [], [], [], {}, 0
        for line in open(os.path.join(data, '3dobjs/base.obj')):
            p = line.split()
            if not p:
                continue
            if p[0] == 'v':
                v.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt':
                vt.append([float(x) for x in p[1:3]])
            elif p[0] == 'g':
                cur = groups.setdefault(p[1], len(groups))
            elif p[0] == 'f':
                a = [q.split('/') for q in p[1:]]
                f.append([int(q[0]) - 1 for q in a])
                ft.append([int(q[1]) - 1 for q in a])
                g.append(cur)
        self.v = np.array(v)
        self.vt = np.array(vt)
        self.f, self.ft = np.array(f), np.array(ft)
        self.g, self.groups = np.array(g), groups

    def target(self, name):
        d = np.zeros_like(self.v)
        with gzip.open(os.path.join(self.data, 'targets', name + '.target.gz'), 'rt') as fh:
            for line in fh:
                if line.startswith('#') or not line.strip():
                    continue
                i, x, y, z = line.split()[:4]
                d[int(i)] = [float(x), float(y), float(z)]
        return d

    def joint(self, name, v=None):
        v = self.v if v is None else v
        return v[np.unique(self.f[self.g == self.groups[name]])].mean(0)


def load_obj(path):
    v, vt, f, ft = [], [], [], []
    for line in open(path):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt':
            vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'f':
            a = [q.split('/') for q in p[1:]]
            f.append([int(q[0]) - 1 for q in a])
            ft.append([int(q[1]) - 1 for q in a])
    return np.array(v), np.array(vt), f, ft


class Clo:
    """A .mhclo asset: every vertex is tied to three base vertices plus an offset."""

    def __init__(self, path):
        self.dir = os.path.dirname(path)
        self.scale, rows, on, obj = {}, [], False, None
        self.delete = []
        for line in open(path, errors='ignore'):
            p = line.split()
            if not p or p[0].startswith('#'):
                continue
            if p[0] == 'obj_file':
                obj = p[1]
            elif p[0] in ('x_scale', 'y_scale', 'z_scale'):
                self.scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == 'verts':
                on = True
            elif on and (p[0].lstrip('-').isdigit()):
                if len(p) == 1:
                    rows.append([int(p[0])] * 3 + [1, 0, 0, 0, 0, 0])
                else:
                    rows.append([int(x) for x in p[:3]] + [float(x) for x in p[3:9]])
            elif p[0] == 'delete_verts':
                on = False
        r = np.array(rows)
        self.idx, self.w, self.off = r[:, :3].astype(int), r[:, 3:6], r[:, 6:9]
        self.v, self.vt, self.f, self.ft = load_obj(os.path.join(self.dir, obj))

    def fit(self, v):
        s = np.ones(3)
        for k, (a, b, d) in self.scale.items():
            s[k] = abs(v[a][k] - v[b][k]) / d
        return (v[self.idx] * self.w[:, :, None]).sum(1) + self.off * s


def tri(f):
    out = []
    for q in f:
        for i in range(1, len(q) - 1):
            out.append([q[0], q[i], q[i + 1]])
    return np.array(out)
