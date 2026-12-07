"""Build the rider: a rigged snowboarder in a riding stance, with board, bindings,
backpack, a lantern on a hook and a scarf tail. Exports public/models/rider.glb.

Run inside Blender (exec this file). Set LANTERN_REPO to the repository root.
Blender axes: Z up, the board's nose points to -Y, the rider's chest faces -X.
After glTF export: Y up, nose to +Z.
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

REPO = os.environ.get("LANTERN_REPO", os.getcwd())  # set LANTERN_REPO to the repository root
V = Vector

# ---------------- joints ----------------
J = dict(
    hipC=V((0.06, 0, 0.80)), hipL=V((0.04, -0.11, 0.78)), hipR=V((0.04, 0.11, 0.78)),
    kneeL=V((-0.17, -0.25, 0.47)), kneeR=V((-0.17, 0.25, 0.47)),
    ankL=V((0.0, -0.26, 0.13)), ankR=V((0.0, 0.26, 0.13)),
    waist=V((0.05, 0, 0.90)), chest=V((-0.03, -0.01, 1.10)), neck=V((-0.07, -0.02, 1.33)),
    headC=V((-0.09, -0.045, 1.47)),
    shL=V((-0.02, -0.20, 1.27)), shR=V((-0.11, 0.19, 1.27)),
    elL=V((-0.06, -0.40, 1.07)), elR=V((-0.20, 0.37, 1.06)),
    haL=V((-0.16, -0.50, 0.90)), haR=V((-0.30, 0.45, 0.90)),
    hook=V((0.40, 0.0, 1.43)),
)
SC = [V((0.03, 0.07, 1.33)), V((0.15, 0.11, 1.27)), V((0.25, 0.13, 1.17)), V((0.31, 0.14, 1.05))]
# a lower, more athletic stance: drop everything above the knees
DROP = V((0.015, 0, -0.07))
for _k in J:
    if not _k.startswith(("knee", "ank")):
        J[_k] = J[_k] + DROP
SC = [p + DROP for p in SC]
J["kneeL"] = V((-0.20, -0.275, 0.455)); J["kneeR"] = V((-0.20, 0.275, 0.455))

BONES = [  # name, head, tail, parent
    ("root", V((0, 0, 0)), V((0, 0, 0.1)), None),
    ("hips", J["hipC"], J["waist"], "root"),
    ("spine", J["waist"], J["chest"], "hips"),
    ("chest", J["chest"], J["neck"], "spine"),
    ("head", J["neck"], J["headC"] + V((0, 0, 0.12)), "chest"),
    ("uarm.L", J["shL"], J["elL"], "chest"), ("farm.L", J["elL"], J["haL"], "uarm.L"),
    ("uarm.R", J["shR"], J["elR"], "chest"), ("farm.R", J["elR"], J["haR"], "uarm.R"),
    ("thigh.L", J["hipL"], J["kneeL"], "hips"), ("shin.L", J["kneeL"], J["ankL"], "thigh.L"),
    ("foot.L", J["ankL"], J["ankL"] + V((-0.12, 0, -0.08)), "shin.L"),
    ("thigh.R", J["hipR"], J["kneeR"], "hips"), ("shin.R", J["kneeR"], J["ankR"], "thigh.R"),
    ("foot.R", J["ankR"], J["ankR"] + V((-0.12, 0, -0.08)), "shin.R"),
    ("lantern", J["hook"], J["hook"] + V((0, 0, -0.16)), "chest"),
    ("scarf1", SC[0], SC[1], "chest"), ("scarf2", SC[1], SC[2], "scarf1"), ("scarf3", SC[2], SC[3], "scarf2"),
]
GROUPS = [b[0] for b in BONES]

# ---------------- colours (linear-ish, painted as vertex colours) ----------------
JACKET = (0.60, 0.07, 0.05); JACKET_D = (0.36, 0.035, 0.03)
PANTS = (0.045, 0.055, 0.09); PANTS_D = (0.03, 0.035, 0.06)
BOOT = (0.05, 0.05, 0.055); SOLE = (0.45, 0.42, 0.36)
MITT = (0.36, 0.20, 0.09); BEANIE = (0.80, 0.74, 0.60); BEANIE_D = (0.62, 0.56, 0.44)
SCARF = (0.85, 0.52, 0.08); SCARF_D = (0.62, 0.34, 0.04)
SKIN = (0.72, 0.48, 0.36); PACK = (0.26, 0.17, 0.09); PACK_D = (0.16, 0.10, 0.05)
IRON = (0.03, 0.03, 0.035); STRAP = (0.02, 0.02, 0.025); BIND = (0.10, 0.10, 0.11); ACCENT = (0.85, 0.40, 0.06)
MAT = dict(Cloth=0, Lens=1, BoardTop=2, BoardBase=3, Iron=4, LanternGlass=5)


class Build:
    def __init__(self):
        self.bm = bmesh.new()
        self.dl = self.bm.verts.layers.deform.verify()
        self.cl = self.bm.loops.layers.color.new("Col")
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.vcol = {}
        self.vuv = {}

    def vert(self, p, col, w, uv=None):
        v = self.bm.verts.new(p)
        tot = sum(w.values())
        for k, val in w.items():
            v[self.dl][GROUPS.index(k)] = val / tot
        self.vcol[v] = col
        if uv is not None:
            self.vuv[v] = uv
        return v

    def face(self, vs, mat=0):
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = mat
        f.smooth = True
        return f

    def finish(self, name):
        for f in self.bm.faces:
            for lp in f.loops:
                c = self.vcol[lp.vert]
                lp[self.cl] = (c[0], c[1], c[2], 1.0)
                lp[self.uv].uv = self.vuv.get(lp.vert, (0.5, 0.5))
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        return me


def frames(pts):
    """Parallel-transport frames along a polyline: list of (tangent, u, v)."""
    out = []
    n = len(pts)
    t0 = (pts[1] - pts[0]).normalized()
    ref = V((0, 0, 1)) if abs(t0.z) < 0.9 else V((1, 0, 0))
    u = t0.cross(ref).normalized()
    for i in range(n):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        u = (u - t * u.dot(t)).normalized()
        out.append((t, u, t.cross(u).normalized()))
    return out


def tube(b, pts, radii, cols, wts, n=12, mat=0, caps=(True, True), fixed_u=None):
    """A tube along pts. radii: per ring r or (ru, rv). cols/wts: per ring or single."""
    fr = frames(pts)
    rings = []
    for i, p in enumerate(pts):
        t, u, v = fr[i]
        if fixed_u is not None:
            u = (fixed_u - t * fixed_u.dot(t)).normalized(); v = t.cross(u).normalized()
        r = radii[i] if isinstance(radii, list) else radii
        ru, rv = r if isinstance(r, tuple) else (r, r)
        col = cols[i] if isinstance(cols, list) else cols
        w = wts[i] if isinstance(wts, list) else wts
        ring = [b.vert(p + u * (math.cos(a) * ru) + v * (math.sin(a) * rv), col, w)
                for a in [2 * math.pi * k / n for k in range(n)]]
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(n):
            b.face([rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]], mat)
    for end, flag in ((0, caps[0]), (-1, caps[1])):
        if flag:
            col = cols[end] if isinstance(cols, list) else cols
            w = wts[end] if isinstance(wts, list) else wts
            c = b.vert(pts[end], col, w)
            ring = rings[end]
            for k in range(n):
                b.face([c, ring[k], ring[(k + 1) % n]], mat)
    return rings


def ellipsoid(b, c, rad, col, w, n=12, m=7, mat=0, rot=None, col2=None):
    """UV ellipsoid; col2 (optional) shades the lower half darker."""
    rot = rot or Matrix.Identity(3)
    rows = []
    for j in range(1, m):
        th = math.pi * j / m
        cc = col if (col2 is None or j <= m // 2) else col2
        rows.append([b.vert(c + rot @ V((rad[0] * math.sin(th) * math.cos(a), rad[1] * math.sin(th) * math.sin(a), rad[2] * math.cos(th))), cc, w)
                     for a in [2 * math.pi * k / n for k in range(n)]])
    top = b.vert(c + rot @ V((0, 0, rad[2])), col, w)
    bot = b.vert(c + rot @ V((0, 0, -rad[2])), col2 or col, w)
    for k in range(n):
        b.face([top, rows[0][k], rows[0][(k + 1) % n]], mat)
        b.face([bot, rows[-1][(k + 1) % n], rows[-1][k]], mat)
    for j in range(len(rows) - 1):
        for k in range(n):
            b.face([rows[j][k], rows[j + 1][k], rows[j + 1][(k + 1) % n], rows[j][(k + 1) % n]], mat)


def lerp(a, b_, t):
    return a + (b_ - a) * t


def mixc(a, b_, t):
    return tuple(a[i] + (b_[i] - a[i]) * t for i in range(3))


def limb(b, A, K, E, r0, r1, r2, bone_a, bone_b, col, col_d, n=12, per=6, puff=0.0, flare=0.0):
    """Two-segment limb A->K->E with a rounded bend and blended weights at the joint."""
    pts, radii, cols, wts = [], [], [], []
    total = per * 2
    for i in range(total + 1):
        s = i / total
        if s <= 0.5:
            t = s * 2; p = lerp(A, K, t); r = lerp(r0, r1, t)
        else:
            t = (s - 0.5) * 2; p = lerp(K, E, t); r = lerp(r1, r2, t)
        # round the corner a little
        bend = max(0.0, 1 - abs(s - 0.5) * 6)
        p = p + ((A + E) * 0.5 - K) * 0.10 * bend
        pinch = (i % 2 == 1) and puff > 0
        r *= (1 - puff) if pinch else 1.0
        if flare and s > 0.86:
            r *= 1 + flare * (s - 0.86) / 0.14
        wb = min(1.0, max(0.0, (s - 0.5) * 4.5 + 0.5))
        pts.append(p); radii.append(r); cols.append(col_d if pinch else col)
        wts.append({bone_a: 1 - wb + 1e-4, bone_b: wb + 1e-4})
    tube(b, pts, radii, cols, wts, n=n, caps=(True, True))


def build_body(b):
    # legs (baggy trousers, cuff flares over the boot)
    for s in ("L", "R"):
        limb(b, J["hip" + s], J["knee" + s], J["ank" + s] + V((0, 0, 0.03)), 0.128, 0.1, 0.09, "thigh." + s, "shin." + s, PANTS, PANTS_D, flare=0.16)
        a = J["ank" + s]
        # boot: shaft and foot, toes toward -X
        tube(b, [a + V((0.005, 0, 0.12)), a + V((0.0, 0, 0.0)), a + V((-0.01, 0, -0.06))], [0.074, 0.07, 0.068], BOOT, {"foot." + s: 1}, n=10)
        ellipsoid(b, a + V((-0.055, 0, -0.065)), (0.15, 0.062, 0.05), BOOT, {"foot." + s: 1}, n=12, m=6, col2=SOLE)
        # bindings: base, highback, two straps
        tube(b, [a + V((-0.04, 0, -0.115)), a + V((-0.04, 0, -0.092))], [(0.15, 0.085), (0.15, 0.085)], BIND, {"root": 1}, n=12, fixed_u=V((1, 0, 0)))
        ellipsoid(b, a + V((0.092, 0, 0.03)), (0.022, 0.068, 0.13), BIND, {"root": 1}, n=8, m=6)
        ellipsoid(b, a + V((-0.03, 0, 0.0)), (0.035, 0.082, 0.05), ACCENT, {"foot." + s: 1}, n=10, m=6)
        ellipsoid(b, a + V((-0.135, 0, -0.045)), (0.03, 0.076, 0.045), ACCENT, {"foot." + s: 1}, n=10, m=6)
    # pelvis
    ellipsoid(b, J["hipC"] + V((0, 0, -0.03)), (0.155, 0.185, 0.13), PANTS, {"hips": 1}, n=12, m=6)

    # torso: a quilted jacket from hem to collar
    path = [J["hipC"] + V((0.0, 0, -0.06)), J["hipC"] + V((0.0, 0, 0.02)), J["waist"], lerp(J["waist"], J["chest"], 0.5), J["chest"], lerp(J["chest"], J["neck"], 0.45), lerp(J["chest"], J["neck"], 0.8), J["neck"] + V((0, 0, 0.02))]
    prof = [0.168, 0.186, 0.178, 0.182, 0.19, 0.185, 0.14, 0.085]
    pts, radii, cols, wts = [], [], [], []
    N = 15
    for i in range(N + 1):
        s = i / N * (len(path) - 1)
        k = min(int(s), len(path) - 2); t = s - k
        p = lerp(path[k], path[k + 1], t); r = lerp(prof[k], prof[k + 1], t)
        pinch = i % 3 == 0 and 0 < i < N - 2
        if pinch: r *= 0.955
        h = i / N
        w = {"hips": max(0.0, 1 - h * 3.2), "spine": max(0.0, 1 - abs(h - 0.36) * 3.2), "chest": max(0.0, min(1.0, (h - 0.36) * 3.2))}
        pts.append(p); radii.append((r * 0.84, r * 1.16)); cols.append(JACKET_D if pinch else JACKET); wts.append({k_: v + 1e-4 for k_, v in w.items()})
    tube(b, pts, radii, cols, wts, n=16, fixed_u=V((1, 0, 0)))

    # arms and mittens
    for s in ("L", "R"):
        sh, el, ha = J["sh" + s], J["el" + s], J["ha" + s]
        ellipsoid(b, sh + V((0, 0, -0.01)), (0.092, 0.092, 0.09), JACKET, {"chest": 0.5, "uarm." + s: 0.5}, n=10, m=6)
        limb(b, sh, el, ha, 0.082, 0.072, 0.062, "uarm." + s, "farm." + s, JACKET, JACKET_D, n=10, per=6, puff=0.06)
        d = (ha - el).normalized()
        tube(b, [ha - d * 0.03, ha + d * 0.02], [0.066, 0.064], MITT, {"farm." + s: 1}, n=10)  # cuff
        rot = d.to_track_quat('Z', 'Y').to_matrix()
        ellipsoid(b, ha + d * 0.075, (0.05, 0.04, 0.075), MITT, {"farm." + s: 1}, n=10, m=6, rot=rot)
        ellipsoid(b, ha + d * 0.05 + rot @ V((0.045, 0, 0)), (0.022, 0.022, 0.04), MITT, {"farm." + s: 1}, n=6, m=4, rot=rot)  # thumb

    # head: face, scarf pulled up, beanie with cuff and pompom, goggles
    hc = J["headC"]
    ellipsoid(b, hc, (0.1, 0.105, 0.115), SKIN, {"head": 1}, n=12, m=8)
    ellipsoid(b, hc + V((0, 0.0, 0.035)), (0.112, 0.116, 0.105), BEANIE, {"head": 1}, n=14, m=8)
    tube(b, [hc + V((0, 0.004, 0.012)), hc + V((0, 0.004, 0.058))], [(0.118, 0.122), (0.116, 0.12)], BEANIE_D, {"head": 1}, n=16, caps=(False, False), fixed_u=V((1, 0, 0)))
    ellipsoid(b, hc + V((0.01, 0.01, 0.16)), (0.045, 0.045, 0.045), BEANIE, {"head": 1}, n=8, m=6)
    tube(b, [hc + V((0, 0.0, -0.03)), hc + V((0, 0.0, 0.005))], [(0.106, 0.111), (0.107, 0.112)], STRAP, {"head": 1}, n=16, caps=(False, False), fixed_u=V((1, 0, 0)))
    ellipsoid(b, hc + V((0, -0.083, -0.012)), (0.082, 0.036, 0.04), ACCENT, {"head": 1}, n=12, m=6, mat=MAT["Lens"])
    ellipsoid(b, hc + V((0, -0.076, -0.012)), (0.092, 0.034, 0.048), STRAP, {"head": 1}, n=12, m=6)
    ellipsoid(b, hc + V((0, -0.04, -0.085)), (0.092, 0.085, 0.06), SCARF, {"head": 0.6, "chest": 0.4}, n=12, m=6, col2=SCARF_D)
    # scarf wrap and tail
    ellipsoid(b, J["neck"] + V((0.0, 0, 0.025)), (0.125, 0.13, 0.06), SCARF, {"chest": 1}, n=14, m=6, col2=SCARF_D)
    pts, radii, cols, wts = [], [], [], []
    for i in range(10):
        s = i / 9 * 3
        k = min(int(s), 2); t = s - k
        pts.append(lerp(SC[k], SC[k + 1], t)); radii.append((0.012, 0.05 - 0.01 * (i / 9)))
        cols.append(SCARF_D if i % 3 == 2 else SCARF)
        wts.append({"scarf%d" % (k + 1): 1 - t * 0.5 + 1e-4, "scarf%d" % min(3, k + 2): t * 0.5 + 1e-4} if i > 0 else {"chest": 1})
    tube(b, pts, radii, cols, wts, n=8)

    # backpack with a bedroll, and the iron hook the lantern hangs from
    bc = J["chest"] + V((0.185, 0.01, 0.02))
    tube(b, [bc + V((0.0, 0, -0.17)), bc + V((0.01, 0, -0.13)), bc + V((0.01, 0, 0.1)), bc + V((-0.01, 0, 0.16))], [(0.07, 0.12), (0.095, 0.135), (0.09, 0.13), (0.06, 0.1)], [PACK_D, PACK, PACK, PACK_D], {"chest": 1}, n=12, fixed_u=V((1, 0, 0)))
    tube(b, [bc + V((0.0, -0.17, 0.19)), bc + V((0.0, 0.17, 0.19))], [0.05, 0.05], [SCARF_D, SCARF_D], {"chest": 1}, n=10)  # bedroll
    for y in (-0.1, 0.1):
        tube(b, [bc + V((0.0, y, 0.19)), bc + V((0.0, y, 0.19))+V((0,0.001,0))], [0.054, 0.054], STRAP, {"chest": 1}, n=10)
        tube(b, [J["chest"] + V((-0.13, y * 1.2, 0.02)), J["chest"] + V((-0.10, y * 1.25, 0.16)), J["chest"] + V((0.02, y * 1.2, 0.235)), bc + V((-0.04, y, 0.12))], [(0.012, 0.028)] * 4, PACK_D, {"chest": 1}, n=6)
    hk = [bc + V((0.07, 0, 0.05)), bc + V((0.10, 0, 0.22)), bc + V((0.13, 0, 0.36)), J["hook"] + V((-0.07, 0, 0.07)), J["hook"] + V((-0.02, 0, 0.075)), J["hook"] + V((0.012, 0, 0.045)), J["hook"] + V((0.0, 0, 0.012))]
    tube(b, hk, [0.011] * len(hk), IRON, {"chest": 1}, n=6, mat=MAT["Iron"])

    # the lantern (hangs from the hook; its own bone so it can swing)
    L = {"lantern": 1}; h = J["hook"]; I = MAT["Iron"]
    tube(b, [h + V((0, 0, 0.012)), h + V((0, 0, -0.035))], [0.006, 0.006], IRON, L, n=5, mat=I)
    tube(b, [h + V((0, 0, -0.03)), h + V((0, 0, -0.045)), h + V((0, 0, -0.075)), h + V((0, 0, -0.082))], [0.012, 0.03, 0.068, 0.07], IRON, L, n=4, mat=I)  # roof
    tube(b, [h + V((0, 0, -0.082)), h + V((0, 0, -0.205))], [0.05, 0.05], (1.0, 0.62, 0.22), L, n=4, mat=MAT["LanternGlass"], caps=(False, False))
    tube(b, [h + V((0, 0, -0.205)), h + V((0, 0, -0.225)), h + V((0, 0, -0.235))], [0.066, 0.066, 0.045], IRON, L, n=4, mat=I)
    for k in range(4):
        a = math.pi / 2 * k
        o = V((math.cos(a) * 0.05, math.sin(a) * 0.05, 0))
        tube(b, [h + o + V((0, 0, -0.08)), h + o + V((0, 0, -0.21))], [0.007, 0.007], IRON, L, n=4, mat=I, caps=(False, False))


def build_board(b):
    """Board along Y, nose at -Y. Real outline (sidecut, round ends) and upturned tips."""
    Lh, NY, NX, TH = 0.78, 40, 6, 0.011
    w = {"root": 1}
    def hw(t):
        a = abs(t)
        if a < 0.74:
            return 0.127 + 0.021 * (a / 0.74) ** 2
        return 0.148 * math.sqrt(max(0.0, 1 - ((a - 0.74) / 0.26) ** 2)) + 0.0
    def lift(t):
        a = abs(t)
        return 0.075 * max(0.0, (a - 0.70) / 0.30) ** 2
    u0, u1 = 54 / 512, 458 / 512
    top, bot = [], []
    for j in range(NY + 1):
        t = -1 + 2 * j / NY
        t = math.copysign(abs(t) ** 0.9, t)  # more rows near the tips
        y, z, half = t * Lh, lift(t), max(hw(t), 0.004)
        rt, rb = [], []
        for i in range(NX + 1):
            sx = -1 + 2 * i / NX
            x = sx * half
            uv = (u0 + (u1 - u0) * (0.5 + 0.5 * sx * half / 0.148), 0.5 + 0.5 * t)
            rt.append(b.vert(V((x, y, z + TH)), (1, 1, 1), w, uv))
            edge = abs(sx) > 0.99
            rb.append(b.vert(V((x * 0.985, y, z)), ACCENT if edge else (0.03, 0.03, 0.035), w))
        top.append(rt); bot.append(rb)
    T, Bm = MAT["BoardTop"], MAT["BoardBase"]
    for j in range(NY):
        for i in range(NX):
            b.face([top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]], T)
            b.face([bot[j][i], bot[j + 1][i], bot[j + 1][i + 1], bot[j][i + 1]], Bm)
        b.face([top[j][0], top[j + 1][0], bot[j + 1][0], bot[j][0]], Bm)
        b.face([top[j][NX], bot[j][NX], bot[j + 1][NX], top[j + 1][NX]], Bm)
    for j in (0, NY):
        for i in range(NX):
            b.face([top[j][i], bot[j][i], bot[j][i + 1], top[j][i + 1]], Bm)


def make_material(name, rough, metal, tex=None, emit=None, use_col=True):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    for l in list(bsdf.inputs["Base Color"].links):
        nt.links.remove(l)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if tex:
        tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = tex
        nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
    elif use_col:
        cn = nt.nodes.new("ShaderNodeVertexColor"); cn.layer_name = "Col"
        nt.links.new(cn.outputs["Color"], bsdf.inputs["Base Color"])
    if emit:
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (*emit, 1); break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 4.0
    return m


def main():
    for name in ("Rider", "RiderRig"):
        ob = bpy.data.objects.get(name)
        if ob:
            bpy.data.objects.remove(ob, do_unlink=True)
    b = Build()
    build_body(b)
    build_board(b)
    me = b.finish("Rider")
    ob = bpy.data.objects.new("Rider", me)
    bpy.context.scene.collection.objects.link(ob)
    for g in GROUPS:
        ob.vertex_groups.new(name=g)
    # bmesh deform layer indices map to the groups in creation order
    img_path = os.path.join(REPO, "blender", "textures", "board_top.png")
    img = bpy.data.images.load(img_path, check_existing=True) if os.path.exists(img_path) else None
    mats = [make_material("Cloth", 0.85, 0.0), make_material("Lens", 0.12, 1.0), make_material("BoardTop", 0.35, 0.0, tex=img),
            make_material("BoardBase", 0.4, 0.0), make_material("Iron", 0.5, 0.9), make_material("LanternGlass", 0.3, 0.0, emit=(1.0, 0.55, 0.15))]
    for m in mats:
        me.materials.append(m)
    # armature
    arm = bpy.data.armatures.new("RiderRig")
    rig = bpy.data.objects.new("RiderRig", arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head, tail, parent in BONES:
        eb = arm.edit_bones.new(name)
        eb.head, eb.tail = head, tail
        if parent:
            eb.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    ob.parent = rig
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = rig
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    print("rider tris", tris, "verts", len(me.vertices))
    return ob, rig


def export(ob, rig):
    path = os.path.join(REPO, "public", "models", "rider.glb")
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    wanted = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
                  export_normals=True, export_tangents=False, export_materials="EXPORT", export_vertex_color="MATERIAL",
                  export_all_vertex_colors=False, export_image_format="JPEG", export_jpeg_quality=88, export_image_quality=88,
                  export_cameras=False, export_lights=False, export_animations=False, export_skins=True, export_morph=False,
                  export_texcoords=True, export_def_bones=False)
    kw = {}
    for k, val in wanted.items():
        if k in props:
            p = props[k]
            if p.type == "ENUM" and p.enum_items and val not in [e.identifier for e in p.enum_items]:
                continue
            kw[k] = val
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True); rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(**kw)
    print("exported", path, os.path.getsize(path))


ob, rig = main()
if os.environ.get("LANTERN_EXPORT", "1") == "1":
    export(ob, rig)
