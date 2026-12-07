"""Snow-laden spruce trees: spruce_a / spruce_b, each with a LOD1.

Run inside Blender (Text editor or `exec(open(path).read())`). Rebuilds the four
tree objects, exports them to REPO/public/models and prints their statistics.

Construction: a trunk, a dark inner core so the crown is never see-through, and
whorls of drooping, forked bough sheets. Each bough carries its own raised snow
pad. Colour is per-vertex (COLOR_0), no textures. Bough sheets are single
sided geometry with a double-sided material.
"""
import os
import sys
import math
import random
import importlib

REPO = os.environ.get("LANTERN_REPO", os.getcwd())  # set LANTERN_REPO to the repository root

sys.path.insert(0, os.path.join(REPO, "blender"))
import props_common as pc  # noqa: E402
importlib.reload(pc)
from mathutils import Vector  # noqa: E402

# linear RGB
NEEDLE_DARK = (0.007, 0.020, 0.020)
NEEDLE_MID = (0.016, 0.048, 0.042)
NEEDLE_TIP = (0.034, 0.088, 0.072)
SNOW = (0.86, 0.90, 0.97)
SNOW_SHADE = (0.52, 0.62, 0.80)
BARK = (0.060, 0.040, 0.030)
BARK_DARK = (0.028, 0.020, 0.017)
CORE = (0.004, 0.011, 0.012)
GROUND_CLEAR = 0.80      # boughs never hang lower than this

SPECS = {
    "spruce_a": dict(seed=11, height=12.0, radius=2.05, first=1.9, whorls=21,
                     per_whorl=(5, 6), power=0.74, trunk_r=0.24, skirt_r=1.35),
    "spruce_b": dict(seed=23, height=9.0, radius=2.75, first=2.05, whorls=18,
                     per_whorl=(6, 7), power=0.66, trunk_r=0.27, skirt_r=1.6),
}


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def profile(spec, h):
    """Crown radius at height h (0 above the tip)."""
    t = (h - spec["first"]) / (spec["height"] - spec["first"])
    t = min(max(t, 0.0), 1.0)
    return spec["radius"] * (1.0 - t) ** spec["power"] * (0.9 + 0.1 * (1.0 - t))


def whorl_heights(spec):
    """Whorl spacing shrinks towards the top."""
    n = spec["whorls"]
    top = spec["height"] - 0.55
    hs = []
    for i in range(n):
        u = i / (n - 1)
        hs.append(spec["first"] + (top - spec["first"]) * (1.0 - (1.0 - u) ** 1.25))
    return hs


def bough(b, rng, h, az, length, half_w, droop, snow_amount, detail=True):
    """One drooping bough: a steep, forked tent of needles with a snow pad
    lying along its ridge (16 triangles)."""
    ca, sa = math.cos(az), math.sin(az)
    radial = Vector((ca, sa, 0.0))
    side = Vector((-sa, ca, 0.0))
    up = Vector((0, 0, 1))
    rise = rng.uniform(0.04, 0.20)
    tent = rng.uniform(0.62, 0.95)          # how steeply the sides hang

    def spine(t):
        z = length * (rise * t - droop * t * t)
        return radial * (length * t) + up * max(GROUND_CLEAR, h + z, 0.62 * h)

    def surf(t, s, lift=0.0):
        p = spine(t) + side * s - up * (abs(s) * tent) + up * lift
        p.z = max(GROUND_CLEAR - 0.12, p.z)
        return p

    def out(p, lift):
        d = Vector((p.x, p.y, 0.0))
        d = d.normalized() if d.length > 1e-4 else radial
        return (d * (1.0 - lift) + up * lift).normalized()

    tint = 1.0 + rng.uniform(-0.28, 0.28)

    def ncol(t, edge):
        c = mix(NEEDLE_DARK, NEEDLE_MID, min(1.0, t * 1.5))
        c = mix(c, NEEDLE_TIP, min(1.0, max(0.0, (t - 0.5) * 0.8 + edge * 0.55)))
        return tuple(ch * tint for ch in c)

    NW = 0.45
    hw1 = [half_w * rng.uniform(0.80, 1.25) for _ in range(2)]
    hw2 = [half_w * rng.uniform(0.50, 0.85) for _ in range(2)]
    root = b.v(spine(0.05), ncol(0.0, 0.0), out(spine(0.05), 0.6), NW)
    sp1 = b.v(spine(0.43), ncol(0.43, 0.0), out(spine(0.43), 0.7), NW)
    sp2 = b.v(spine(0.78), ncol(0.78, 0.0), out(spine(0.78), 0.7), NW)
    ptip = spine(1.0 + rng.uniform(-0.03, 0.10)) - up * (length * rng.uniform(0.02, 0.10))
    ptip.z = max(GROUND_CLEAR - 0.12, ptip.z)
    tip = b.v(ptip, ncol(1.0, 1.0), out(ptip, 0.3), NW)
    e1, e2, nt = [], [], []
    for k, sgn in enumerate((1.0, -1.0)):
        t1 = 0.40 + rng.uniform(-0.04, 0.12)
        t2 = 0.80 + rng.uniform(-0.05, 0.10)
        q = surf(t1, sgn * hw1[k])
        e1.append(b.v(q, ncol(t1, 1.0), out(q, 0.15), NW))
        q = surf(t2, sgn * hw2[k])
        e2.append(b.v(q, ncol(t2, 1.0), out(q, 0.15), NW))
        if detail:
            tn = rng.uniform(0.58, 0.68)
            q = surf(tn, sgn * half_w * rng.uniform(0.25, 0.40))
            nt.append(b.v(q, ncol(tn, 0.1), out(q, 0.4), NW))
    b.f((root, e1[0], sp1), up=up)
    b.f((root, sp1, e1[1]), up=up)
    if detail:
        # the notch between the two side tips forks the outline
        for k in range(2):
            b.f((sp1, e1[k], nt[k]), up=up)
            b.f((sp1, nt[k], sp2), up=up)
            b.f((nt[k], e2[k], sp2), up=up)
    else:
        for k in range(2):
            b.f((sp1, e1[k], e2[k], sp2), up=up)
    b.f((sp2, e2[0], tip), up=up)
    b.f((sp2, tip, e2[1]), up=up)

    # --- snow pad along the ridge ------------------------------------------
    if snow_amount <= 0.0:
        return
    thick = (0.10 + 0.17 * snow_amount) * min(1.0, 0.35 + length * 0.42)
    cover = 0.48 + 0.30 * snow_amount
    sc = mix(SNOW, SNOW_SHADE, rng.uniform(0.0, 0.22))
    ec = mix(sc, SNOW_SHADE, 0.75)
    SW = 0.35
    ta = rng.uniform(0.10, 0.20)
    tb = rng.uniform(0.44, 0.56)
    tc = min(0.99, tb + rng.uniform(0.34, 0.46))
    a0 = b.v(surf(ta, 0.0, thick * 0.55), sc, up, SW)
    a1 = b.v(surf(tb, 0.0, thick), sc, up, SW)
    a2 = b.v(surf(tc, 0.0, thick * 0.30), ec, up, SW)
    pl, pr = [], []
    for k, (sgn, store) in enumerate(((1.0, pl), (-1.0, pr))):
        w1 = hw1[k] * cover * rng.uniform(0.85, 1.1)
        w2 = hw2[k] * cover * rng.uniform(0.75, 1.1)
        store.append(b.v(surf(0.40 + rng.uniform(-0.05, 0.06), sgn * w1, 0.045), ec, up, SW))
        if detail:
            store.append(b.v(surf(0.76 + rng.uniform(-0.05, 0.06), sgn * w2, 0.045), ec, up, SW))
    if detail:
        b.f((a0, pl[0], a1), up=up)
        b.f((a0, a1, pr[0]), up=up)
        b.f((a1, pl[0], pl[1]), up=up)
        b.f((a1, pl[1], a2), up=up)
        b.f((a1, a2, pr[1]), up=up)
        b.f((a1, pr[1], pr[0]), up=up)
    else:
        b.f((a0, pl[0], a1), up=up)
        b.f((a0, a1, pr[0]), up=up)
        b.f((a1, pl[0], a2), up=up)
        b.f((a1, a2, pr[0]), up=up)


def trunk_and_skirt(b, rng, spec, sides, lod):
    """Tapered trunk up into the crown and a snow mound round its foot."""
    up = Vector((0, 0, 1))
    H = spec["height"]
    r0 = spec["trunk_r"]
    levels = [(-0.15, 1.25), (0.5, 1.0), (spec["first"] + 0.6, 0.86)] if not lod else \
             [(-0.1, 1.15), (spec["first"] + 0.5, 0.86)]
    rings = []
    for z, k in levels:
        ring = []
        for i in range(sides):
            a = 2 * math.pi * i / sides
            rr = r0 * k * rng.uniform(0.93, 1.07)
            c = mix(BARK_DARK, BARK, rng.uniform(0.2, 1.0))
            if z > spec["first"]:
                c = BARK_DARK
            ring.append(b.v((math.cos(a) * rr, math.sin(a) * rr, z), c,
                            (math.cos(a), math.sin(a), 0)))
        rings.append(ring)
    for r_a, r_b in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            b.f((r_a[i], r_a[j], r_b[j], r_b[i]))

    # snow mound: an uneven low dome, pulled up against the trunk
    n = 9 if not lod else 6
    R = spec["skirt_r"]
    prof = [(1.0, -0.06), (0.62, 0.20), (0.22, 0.42)] if not lod else [(1.0, -0.05), (0.3, 0.36)]
    rings = []
    off = rng.uniform(0, 6.28)
    for rr, z in prof:
        ring = []
        for i in range(n):
            a = off + 2 * math.pi * i / n
            k = R * rr * rng.uniform(0.86, 1.14)
            zz = z * rng.uniform(0.85, 1.2) if z > 0 else z
            c = mix(SNOW_SHADE, SNOW, 0.35 + 0.65 * min(1.0, max(0.0, z * 3.0)))
            nz = 0.9 if rr < 0.9 else 0.55
            ring.append(b.v((math.cos(a) * k, math.sin(a) * k, zz), c,
                            (math.cos(a) * (1 - nz), math.sin(a) * (1 - nz), nz)))
        rings.append(ring)
    for r_a, r_b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.f((r_a[i], r_a[j], r_b[j], r_b[i]), up=up)
    top = b.v((0, 0, prof[-1][1] + 0.12), SNOW, up)
    for i in range(n):
        b.f((rings[-1][i], rings[-1][(i + 1) % n], top), up=up)


def core(b, rng, spec, sides, levels):
    """Dark ragged cone inside the crown; hides the far side of the tree."""
    H = spec["height"]
    first = spec["first"]
    rings = []
    for k in range(levels):
        u = k / (levels - 1)
        z = first + 0.25 + (H - 1.2 - first) * u
        ring = []
        for i in range(sides):
            a = 2 * math.pi * (i + 0.5 * (k % 2)) / sides
            star = 1.0 if (i + k) % 2 else 0.55
            rr = max(0.09, profile(spec, z) * 0.52 * star * rng.uniform(0.8, 1.15))
            c = mix(CORE, NEEDLE_DARK, rng.uniform(0.0, 0.6))
            ring.append(b.v((math.cos(a) * rr, math.sin(a) * rr, z - rr * 0.35), c,
                            (math.cos(a) * 0.8, math.sin(a) * 0.8, 0.6)))
        rings.append(ring)
    for r_a, r_b in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            b.f((r_a[i], r_a[j], r_b[j]))
            b.f((r_a[i], r_b[j], r_b[i]))


def leader(b, rng, spec):
    """The top spike with a snow cap."""
    H = spec["height"]
    up = Vector((0, 0, 1))
    z0 = H - 1.25
    ring = []
    for i in range(4):
        a = 2 * math.pi * i / 4 + 0.4
        ring.append(b.v((math.cos(a) * 0.20, math.sin(a) * 0.20, z0), NEEDLE_MID,
                        (math.cos(a), math.sin(a), 0.3)))
    mid = []
    for i in range(4):
        a = 2 * math.pi * i / 4 + 0.4
        mid.append(b.v((math.cos(a) * 0.11, math.sin(a) * 0.11, H - 0.42), SNOW_SHADE,
                       (math.cos(a), math.sin(a), 0.5)))
    tip = b.v((rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), H), SNOW, up)
    for i in range(4):
        j = (i + 1) % 4
        b.f((ring[i], ring[j], mid[j], mid[i]))
        b.f((mid[i], mid[j], tip))


def build_lod0(name, spec, mat):
    rng = random.Random(spec["seed"])
    b = pc.Builder()
    trunk_and_skirt(b, rng, spec, 7, lod=False)
    core(b, rng, spec, 8, 7)
    leader(b, rng, spec)
    hs = whorl_heights(spec)
    az0 = rng.uniform(0, 6.28)
    n_wh = len(hs)
    plan = []
    for wi, h in enumerate(hs):
        u = wi / (n_wh - 1)
        lo, hi = spec["per_whorl"]
        count = rng.randint(lo, hi)
        if u > 0.8:
            count = max(4, count - 1)
        az0 += rng.uniform(0.45, 0.85)
        R = profile(spec, h)
        for k in range(count):
            az = az0 + 2 * math.pi * (k + rng.uniform(-0.28, 0.28)) / count
            length = max(0.34, R * rng.uniform(0.74, 1.16))
            if rng.random() < 0.12:
                length *= 0.68          # a broken / short bough
            half_w = length * rng.uniform(0.30, 0.42) + 0.06
            # low boughs hang, upper ones stand nearly level
            droop = (0.58 - 0.36 * u) * rng.uniform(0.75, 1.3)
            snow = rng.uniform(0.35, 1.0) if rng.random() < 0.90 else 0.0
            hh = h + rng.uniform(-0.14, 0.14)
            bough(b, rng, hh, az, length, half_w, droop, snow, detail=(u < 0.86))
            plan.append((hh, az, length, half_w, droop, snow))
        # short filler boughs between whorls keep the trunk line covered
        if wi < n_wh - 1 and u < 0.7:
            for k in range(1):
                az = rng.uniform(0, 6.28)
                length = R * rng.uniform(0.42, 0.62)
                hh = h + (hs[wi + 1] - h) * rng.uniform(0.35, 0.65)
                bough(b, rng, hh, az, length, length * 0.42 + 0.05,
                      (0.5 - 0.3 * u), rng.uniform(0.3, 0.8), detail=False)
    ob = b.build(name, [mat])
    pc.triangulate(ob)
    return ob, plan


def build_lod1(name, spec, mat, plan):
    """The same boughs as LOD0 (same positions, lengths and droop), each cut
    down to a two-triangle tent: one face needles, the other snow."""
    rng = random.Random(spec["seed"] + 1000)
    b = pc.Builder()
    up = Vector((0, 0, 1))
    trunk_and_skirt(b, rng, spec, 5, lod=True)
    H = spec["height"]
    first = spec["first"]
    # inner cone so the crown stays opaque
    ring = []
    for i in range(5):
        a = 2 * math.pi * i / 5
        rr = profile(spec, first) * 0.40
        ring.append(b.v((math.cos(a) * rr, math.sin(a) * rr, first + 0.2), CORE,
                        (math.cos(a), math.sin(a), 0.3)))
    tip = b.v((0, 0, H), SNOW, up)
    for i in range(5):
        b.f((ring[i], ring[(i + 1) % 5], tip))
    budget = (320 - b.tris()) // 2
    boughs = sorted(plan, key=lambda q: -q[2])[:budget]
    for (h, az, length, half_w, droop, snow) in boughs:
        ca, sa = math.cos(az), math.sin(az)
        radial = Vector((ca, sa, 0.0))
        side = Vector((-sa, ca, 0.0))
        hw = half_w * 1.25

        def spine(t):
            z = length * (0.12 * t - droop * t * t)
            return radial * (length * t) + up * max(GROUND_CLEAR, h + z, 0.62 * h)

        tint = 1.0 + rng.uniform(-0.25, 0.25)
        green = tuple(c * tint for c in NEEDLE_MID)
        gtip = tuple(c * tint for c in NEEDLE_TIP)
        tent = 0.8
        m = rng.choice((1.0, -1.0))          # which side carries the snow
        t_tip = 1.03
        t_edge = rng.uniform(0.45, 0.6)
        p_root = spine(0.05) + up * 0.08
        p_tip = spine(t_tip) - up * (length * 0.05)
        p_tip.z = max(GROUND_CLEAR - 0.12, p_tip.z)

        def edge(sgn):
            w = hw * rng.uniform(0.85, 1.15)
            p = spine(t_edge) + side * (sgn * w) - up * (w * tent)
            p.z = max(GROUND_CLEAR - 0.12, p.z)
            return p

        # one tent face is needles ...
        n_side = radial * 0.6 - side * m * 0.5 + up * 0.5
        g0 = b.v(p_root, NEEDLE_DARK, n_side, 0.5)
        g1 = b.v(p_tip, gtip, n_side, 0.5)
        g2 = b.v(edge(-m), green, n_side, 0.5)
        b.f((g0, g1, g2), up=up)
        # ... the other carries the snow, fading to needles at its hanging corner
        s_side = radial * 0.4 + side * m * 0.3 + up * 0.8
        if snow > 0.0:
            sc = mix(SNOW, SNOW_SHADE, rng.uniform(0.0, 0.3))
            c0, c1, c2 = sc, mix(sc, gtip, 0.55 - 0.3 * snow), mix(green, sc, 0.25)
        else:
            c0, c1, c2 = NEEDLE_DARK, gtip, green
        s0 = b.v(p_root, c0, s_side, 0.5)
        s1 = b.v(p_tip, c1, s_side, 0.5)
        s2 = b.v(edge(m), c2, s_side, 0.5)
        b.f((s0, s1, s2), up=up)
    ob = b.build(name, [mat])
    pc.triangulate(ob)
    return ob


def main():
    pc.setup_preview_light()
    mat = pc.material("SpruceSnow", color=(0.5, 0.5, 0.5), roughness=0.82,
                      double_sided=True, vertex_color="Color")
    out = []
    objs = []
    for name, spec in SPECS.items():
        o0, plan = build_lod0(name, spec, mat)
        o1 = build_lod1(name + "_lod1", spec, mat, plan)
        objs += [o0, o1]
        out.append(pc.export_glb(REPO, o0))
        out.append(pc.export_glb(REPO, o1))
    pc.frame(objs)
    pc.save_blend(REPO)
    return out


RESULT = main()
