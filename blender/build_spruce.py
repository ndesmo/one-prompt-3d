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

REPO = os.environ.get("LANTERN_REPO", "C:/Users/nicho/one-prompt-3d")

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

SPECS = {
    "spruce_a": dict(seed=11, height=12.0, radius=2.05, first=1.9, whorls=21,
                     per_whorl=(5, 6), power=0.74, trunk_r=0.24, skirt_r=1.35,
                     lod1_tiers=11, lod1_n=7),
    "spruce_b": dict(seed=23, height=9.0, radius=2.75, first=1.45, whorls=17,
                     per_whorl=(6, 7), power=0.66, trunk_r=0.27, skirt_r=1.6,
                     lod1_tiers=10, lod1_n=8),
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
    """One drooping bough: a forked, ridge-folded needle sheet plus a snow pad."""
    ca, sa = math.cos(az), math.sin(az)
    radial = Vector((ca, sa, 0.0))
    side = Vector((-sa, ca, 0.0))
    up = Vector((0, 0, 1))
    rise = rng.uniform(0.02, 0.16)
    tip_lift = rng.uniform(0.0, 0.10)

    def spine(t):
        z = length * (rise * t - droop * t * t + tip_lift * max(0.0, t - 0.75) * 2.0)
        return radial * (length * t) + up * max(0.38, h + z)

    def nrm(p, lift):
        d = Vector((p.x, p.y, 0.0))
        d = d.normalized() if d.length > 1e-4 else radial
        return (d * (1.0 - lift) + up * lift).normalized()

    tint = rng.uniform(-0.25, 0.25)

    def ncol(t, edge):
        c = mix(NEEDLE_DARK, NEEDLE_MID, min(1.0, t * 1.6))
        c = mix(c, NEEDLE_TIP, max(0.0, (t - 0.45) * 0.9 + edge * 0.35))
        return tuple(max(0.0, ch * (1.0 + tint)) for ch in c)

    # --- needle sheet -----------------------------------------------------
    ts = [0.10, 0.46, 0.80]
    ws = [0.22, 1.0, 0.70]
    sp, le, ri = [], [], []
    for t, w in zip(ts, ws):
        p = spine(t)
        sp.append(b.v(p, ncol(t, 0.0), nrm(p, 0.75)))
        for sgn, store in ((1.0, le), (-1.0, ri)):
            hw = half_w * w * rng.uniform(0.78, 1.25)
            tt = t + rng.uniform(-0.05, 0.10) * (1.0 if w > 0.3 else 0.0)
            q = spine(tt) + side * (sgn * hw) - up * (hw * rng.uniform(0.35, 0.65))
            store.append(b.v(q, ncol(tt, 1.0), nrm(q, 0.35)))
    ptip = spine(1.0 + rng.uniform(-0.04, 0.08))
    tip = b.v(ptip, ncol(1.0, 1.0), nrm(ptip, 0.45))
    # root segment
    b.f((sp[0], le[0], le[1], sp[1]), up=up)
    b.f((sp[0], sp[1], ri[1], ri[0]), up=up)
    if detail:
        # notches make the outline forked instead of a plain kite
        nl, nr = [], []
        for sgn, store in ((1.0, nl), (-1.0, nr)):
            tt = rng.uniform(0.60, 0.70)
            hw = half_w * rng.uniform(0.28, 0.45)
            q = spine(tt) + side * (sgn * hw) - up * (hw * 0.35)
            store.append(b.v(q, ncol(tt, 0.2), nrm(q, 0.5)))
        b.f((sp[1], le[1], nl[0]), up=up)
        b.f((sp[1], nl[0], sp[2]), up=up)
        b.f((nl[0], le[2], sp[2]), up=up)
        b.f((sp[1], nr[0], ri[1]), up=up)
        b.f((sp[1], sp[2], nr[0]), up=up)
        b.f((nr[0], sp[2], ri[2]), up=up)
    else:
        b.f((sp[1], le[1], le[2], sp[2]), up=up)
        b.f((sp[1], sp[2], ri[2], ri[1]), up=up)
    b.f((sp[2], le[2], tip), up=up)
    b.f((sp[2], tip, ri[2]), up=up)

    # --- snow pad ---------------------------------------------------------
    if snow_amount <= 0.0:
        return
    thick = (0.12 + 0.16 * snow_amount) * min(1.0, 0.40 + length * 0.45)
    pw = half_w * (0.46 + 0.26 * snow_amount)
    t0 = rng.uniform(0.10, 0.22)
    t1 = rng.uniform(0.46, 0.60)
    t2 = min(0.97, t1 + rng.uniform(0.26, 0.40))

    def pad_pt(t, s, lift):
        w = abs(s)
        return spine(t) + side * s - up * (w * 0.42) + up * lift

    sc = mix(SNOW, SNOW_SHADE, rng.uniform(0.0, 0.25))
    edge_c = mix(sc, SNOW_SHADE, 0.55)
    a0 = b.v(pad_pt(t0, 0.0, thick * 0.6), sc, up)
    a1 = b.v(pad_pt(t1, 0.0, thick), sc, up)
    a2 = b.v(pad_pt(t2, 0.0, thick * 0.35), edge_c, nrm(spine(t2), 0.7))
    wl = pw * rng.uniform(0.8, 1.2)
    wr = pw * rng.uniform(0.8, 1.2)
    l0 = b.v(pad_pt(t0 + 0.04, wl * 0.45, 0.035), edge_c, (side * 0.6 + up * 0.8))
    r0 = b.v(pad_pt(t0 + 0.04, -wr * 0.45, 0.035), edge_c, (-side * 0.6 + up * 0.8))
    l1 = b.v(pad_pt(t1 + rng.uniform(-0.05, 0.08), wl, 0.035), edge_c, (side * 0.7 + up * 0.7))
    r1 = b.v(pad_pt(t1 + rng.uniform(-0.05, 0.08), -wr, 0.035), edge_c, (-side * 0.7 + up * 0.7))
    b.f((a0, l0, l1, a1), up=up)
    b.f((a0, a1, r1, r0), up=up)
    b.f((a1, l1, a2), up=up)
    b.f((a1, a2, r1), up=up)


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
            rr = max(0.09, profile(spec, z) * 0.40 * rng.uniform(0.8, 1.15))
            c = mix(NEEDLE_DARK, NEEDLE_MID, rng.uniform(0.0, 0.35))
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
    core(b, rng, spec, 6, 5)
    leader(b, rng, spec)
    hs = whorl_heights(spec)
    az0 = rng.uniform(0, 6.28)
    n_wh = len(hs)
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
    ob = b.build(name, [mat])
    pc.triangulate(ob)
    return ob


def build_lod1(name, spec, mat):
    """Jagged snow-topped skirts that follow the same crown profile."""
    rng = random.Random(spec["seed"] + 1000)
    b = pc.Builder()
    up = Vector((0, 0, 1))
    trunk_and_skirt(b, rng, spec, 5, lod=True)
    H = spec["height"]
    tiers = spec["lod1_tiers"]
    first = spec["first"]
    az0 = rng.uniform(0, 6.28)
    for ti in range(tiers):
        u = ti / (tiers - 1)
        h = first + 0.15 + (H - 1.0 - first) * (1.0 - (1.0 - u) ** 1.2)
        nxt = first + 0.15 + (H - 1.0 - first) * (1.0 - (1.0 - min(1.0, (ti + 1) / (tiers - 1))) ** 1.2)
        gap = max(0.5, nxt - h)
        n = spec["lod1_n"] if u < 0.72 else max(4, spec["lod1_n"] - 3)
        R = profile(spec, h)
        az0 += rng.uniform(0.3, 0.7)
        droop = 0.52 - 0.30 * u
        apex_z = h + gap * 1.25 if ti < tiers - 1 else H
        apex = b.v((0, 0, apex_z), SNOW if ti == tiers - 1 else mix(SNOW, SNOW_SHADE, 0.3), up)
        mids, tips = [], []
        for k in range(n):
            a = az0 + 2 * math.pi * (k + rng.uniform(-0.2, 0.2)) / n
            L = max(0.3, R * rng.uniform(0.82, 1.14))
            if k % 2:
                L *= rng.uniform(0.62, 0.8)      # star points: long, short, long
            rm = L * rng.uniform(0.42, 0.56)
            zm = h + L * (0.08 - droop * 0.36)
            zt = h - L * droop * rng.uniform(0.75, 1.15)
            ca, sa = math.cos(a), math.sin(a)
            mids.append(b.v((ca * rm, sa * rm, zm), mix(SNOW, SNOW_SHADE, rng.uniform(0.15, 0.6)),
                            (ca * 0.5, sa * 0.5, 0.85)))
            tips.append((ca, sa, L, zt, rm, zm))
        for k in range(n):
            j = (k + 1) % n
            b.f((apex, mids[k], mids[j]), up=up)
        # green fringe: its own vertices so the snow edge stays crisp
        for k in range(n):
            j = (k + 1) % n
            ca, sa, L, zt, rm, zm = tips[k]
            cj, sj, Lj, ztj, rmj, zmj = tips[j]
            tint = rng.uniform(0.8, 1.25)
            cin = tuple(c * tint for c in NEEDLE_MID)
            ctip = tuple(c * tint for c in NEEDLE_TIP)
            g0 = b.v((ca * rm, sa * rm, zm - 0.02), cin, (ca * 0.7, sa * 0.7, 0.7))
            g1 = b.v((cj * rmj, sj * rmj, zmj - 0.02), cin, (cj * 0.7, sj * 0.7, 0.7))
            t0 = b.v((ca * L, sa * L, zt), ctip, (ca * 0.85, sa * 0.85, 0.5))
            # the valley between two tips is pulled in and down
            am = math.atan2(sa + sj, ca + cj)
            Lv = min(L, Lj) * rng.uniform(0.55, 0.7)
            v0 = b.v((math.cos(am) * Lv, math.sin(am) * Lv, min(zt, ztj) - 0.1 * Lv),
                     tuple(c * tint for c in NEEDLE_DARK), (math.cos(am), math.sin(am), 0.2))
            b.f((g0, t0, v0), up=up)
            b.f((g0, v0, g1), up=up)
            # share the next tip by re-creating it (keeps code simple, costs no triangles)
            t1 = b.v((cj * Lj, sj * Lj, ztj), ctip, (cj * 0.85, sj * 0.85, 0.5))
            b.f((g1, v0, t1), up=up)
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
        o0 = build_lod0(name, spec, mat)
        o1 = build_lod1(name + "_lod1", spec, mat)
        objs += [o0, o1]
        out.append(pc.export_glb(REPO, o0))
        out.append(pc.export_glb(REPO, o1))
    pc.frame(objs)
    pc.save_blend(REPO)
    return out


RESULT = main()
