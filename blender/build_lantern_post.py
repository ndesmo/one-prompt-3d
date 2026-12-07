"""Trail lantern post: lantern_post.

Run inside Blender. A hewn timber post (about 2.4 m) with two iron collars, an
iron arm with a curved brace, and a hanging four-pane lantern. Snow lies on
the post top, the arm, the lantern roof and round the foot.

Materials: Wood (Poly Haven "wood_planks_grey", CC0, one plank as a 256x1024
strip), Iron, Snow, LanternGlass (the game swaps this one's emission).
The arm points along +X (glTF +X); the post stands on the origin.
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

WOOD, IRON, SNOW, GLASS = 0, 1, 2, 3
MAX_TRIS = 900

POST_H = 2.40
POST_FOOT = -0.25
LX = 0.47               # lantern centre, distance from the post axis
ARM_Z = 2.14


def octagon(cx, cy, z, half, chamfer):
    """A square with cut corners, counter-clockwise from above."""
    h, c = half, chamfer
    pts = [(h, -h + c), (h, h - c), (h - c, h), (-h + c, h),
           (-h, h - c), (-h, -h + c), (-h + c, -h), (h - c, -h)]
    return [Vector((cx + x, cy + y, z)) for x, y in pts]


def post(b, rng):
    levels = [(POST_FOOT, 0.088), (0.55, 0.086), (1.30, 0.082), (1.95, 0.079), (POST_H, 0.075)]
    rings = []
    for z, half in levels:
        ox, oy = rng.uniform(-0.006, 0.006), rng.uniform(-0.006, 0.006)
        ring = octagon(ox, oy, z, half * rng.uniform(0.97, 1.03), 0.022)
        rings.append(ring)
    span = POST_H - POST_FOOT

    def uv(i, j):
        u = 1.0 - abs(2.0 * (j % 8) / 8.0 - 1.0) if j < 8 else 0.0
        return (0.04 + 0.92 * u, (levels[i][0] - POST_FOOT) / span * 0.98 + 0.01)

    def col(i, p):
        # weather-darkened towards the foot and just under the snow cap
        z = p.z
        g = 0.72 + 0.28 * min(1.0, max(0.0, z / 0.9))
        if z > POST_H - 0.01:
            g *= 0.8
        return (g, g, g)

    pc.tube(b, rings, WOOD, col, uv=uv)
    # end grain: a low pyramid so the top is not a flat octagon
    top = rings[-1]
    c = b.v((0, 0, POST_H + 0.02), (0.6, 0.6, 0.6))
    ids = [b.v(p, (0.6, 0.6, 0.6)) for p in top]
    for j in range(8):
        k = (j + 1) % 8
        b.f((ids[j], ids[k], c), WOOD, uv=[(0.3, 0.02), (0.7, 0.02), (0.5, 0.06)])


def collar(b, z, half, height):
    """An iron band clamped round the post."""
    inner = half - 0.004
    outer = half + 0.012
    rings = [octagon(0, 0, z - height / 2, inner, 0.022),
             octagon(0, 0, z - height / 2 + 0.004, outer, 0.026),
             octagon(0, 0, z + height / 2 - 0.004, outer, 0.026),
             octagon(0, 0, z + height / 2, inner, 0.022)]
    pc.tube(b, rings, IRON)


def arm(b):
    iron = (1, 1, 1)
    # the bar, with an upturned tip
    pc.path_bar(b, [(0.07, 0, ARM_Z), (LX + 0.06, 0, ARM_Z), (LX + 0.13, 0, ARM_Z + 0.025),
                    (LX + 0.17, 0, ARM_Z + 0.075), (LX + 0.165, 0, ARM_Z + 0.125)],
                0.013, 0.019, IRON, iron)
    # curved brace below it
    pts = []
    z0, x1 = 1.74, LX - 0.02
    for i in range(6):
        a = math.radians(90.0 * i / 5)
        pts.append((0.08 + (x1 - 0.08) * (1 - math.cos(a)) ** 0.9 * 1.0,
                    0, z0 + (ARM_Z - 0.02 - z0) * math.sin(a)))
    pc.path_bar(b, pts, 0.011, 0.011, IRON, iron)
    # hanger: a rod through the arm and a ring that the lantern hangs from
    pc.path_bar(b, [(LX, 0, ARM_Z - 0.015), (LX, 0, ARM_Z - 0.075)], 0.006, 0.006, IRON, iron,
                side_axis=(0, 1, 0), caps=False)
    pc.torus(b, (LX, 0, ARM_Z - 0.105), 0.030, 0.0065, 8, 4, IRON, iron, axis="y")


def lantern(b):
    cx = LX
    top = ARM_Z - 0.135          # top of the roof finial ring seat
    z_peak = top - 0.005
    z_eave = z_peak - 0.135
    z_body_top = z_eave - 0.012
    z_body_bot = z_body_top - 0.275
    hw = 0.098                   # half-width of the cage
    # roof: swept-back eaves up to a small cap
    roof = [pc.rect_ring(cx, 0, z_eave - 0.012, hw + 0.048, hw + 0.048),
            pc.rect_ring(cx, 0, z_eave, hw + 0.050, hw + 0.050),
            pc.rect_ring(cx, 0, z_eave + 0.045, hw - 0.020, hw - 0.020),
            pc.rect_ring(cx, 0, z_peak - 0.03, 0.036, 0.036),
            pc.rect_ring(cx, 0, z_peak, 0.022, 0.022)]
    pc.tube(b, roof, IRON, cap_start=True, cap_end=True)
    # vent collar under the roof and the top rail
    pc.box(b, (cx, 0, z_body_top + 0.0005), (hw + 0.012, hw + 0.012, 0.012), IRON)
    # bottom tray, stepping in to a small foot
    tray = [pc.rect_ring(cx, 0, z_body_bot - 0.050, 0.045, 0.045),
            pc.rect_ring(cx, 0, z_body_bot - 0.028, hw - 0.01, hw - 0.01),
            pc.rect_ring(cx, 0, z_body_bot - 0.022, hw + 0.016, hw + 0.016),
            pc.rect_ring(cx, 0, z_body_bot + 0.004, hw + 0.016, hw + 0.016),
            pc.rect_ring(cx, 0, z_body_bot + 0.004, hw + 0.002, hw + 0.002)]
    pc.tube(b, tray, IRON, cap_start=True, cap_end=True)
    # corner posts
    zc = (z_body_top + z_body_bot) / 2
    hh = (z_body_top - z_body_bot) / 2
    for sx in (1, -1):
        for sy in (1, -1):
            pc.box(b, (cx + sx * hw, sy * hw, zc), (0.011, 0.011, hh), IRON)
    # glazing bars: one upright and one cross rail per pane
    for k in range(4):
        a = math.pi / 2 * k
        ox, oy = math.cos(a) * (hw + 0.001), math.sin(a) * (hw + 0.001)
        pc.box(b, (cx + ox, oy, zc), (0.0055, 0.0055, hh), IRON, rot=a)
        tx, ty = -math.sin(a), math.cos(a)
        pc.path_bar(b, [(cx + ox - tx * hw, oy - ty * hw, zc + 0.045),
                        (cx + ox + tx * hw, oy + ty * hw, zc + 0.045)],
                    0.0055, 0.0055, IRON, side_axis=(math.cos(a), math.sin(a), 0), caps=False)
    # the glass: four panes just inside the bars
    g = hw - 0.004
    pc.tube(b, [pc.rect_ring(cx, 0, z_body_bot + 0.004, g, g),
                pc.rect_ring(cx, 0, z_body_top - 0.011, g, g)], GLASS)


def snow_ridge(b, rng, p0, p1, width, height, n=4):
    """A soft strip of snow along a bar."""
    p0, p1 = Vector(p0), Vector(p1)
    side = Vector((0, 1, 0))
    rows = []
    for i in range(n + 1):
        t = i / n
        p = p0.lerp(p1, t)
        k = math.sin(math.pi * (0.12 + 0.76 * t)) * rng.uniform(0.8, 1.15)
        w, h = width * (0.55 + 0.45 * k), height * k
        rows.append([b.v(p + side * w - Vector((0, 0, 0.004)), pc.SNOW_SHADE),
                     b.v(p + Vector((0, 0, h)), pc.SNOW),
                     b.v(p - side * w - Vector((0, 0, 0.004)), pc.SNOW_SHADE)])
    up = (0, 0, 1)
    for r0, r1 in zip(rows, rows[1:]):
        b.f((r0[0], r1[0], r1[1], r0[1]), SNOW, up=up)
        b.f((r0[1], r1[1], r1[2], r0[2]), SNOW, up=up)
    b.f((rows[0][0], rows[0][1], rows[0][2]), SNOW, up=(-1, 0, 0.3))
    b.f((rows[-1][0], rows[-1][1], rows[-1][2]), SNOW, up=(1, 0, 0.3))


def foot_mound(b, rng):
    """Drifted snow round the foot of the post."""
    n = 9
    prof = [(0.46, -0.05), (0.30, 0.07), (0.15, 0.17)]
    rings = []
    off = rng.uniform(0, 6.28)
    for rr, z in prof:
        ring = []
        for i in range(n):
            a = off + 2 * math.pi * i / n
            k = rr * rng.uniform(0.85, 1.18)
            # the drift is deeper on one side
            zz = z * (1.0 + 0.35 * math.cos(a - 0.8)) if z > 0 else z
            ring.append(Vector((math.cos(a) * k, math.sin(a) * k, zz)))
        rings.append(ring)
    rings.append(pc.circle_ring(0, 0, 0.23, 0.07, n, off))
    pc.tube(b, rings, SNOW, lambda i, p: pc.SNOW if i >= 1 else pc.SNOW_SHADE)


def build():
    rng = random.Random(41)
    b = pc.Builder()
    post(b, rng)
    collar(b, ARM_Z, 0.080, 0.05)
    collar(b, 1.74, 0.082, 0.045)
    arm(b)
    lantern(b)
    bvh = pc.bvh_from_builder(b)
    # snow: post top, lantern roof, along the arm, round the foot
    pc.drape_cap(b, bvh, rng, (0.0, 0.0), 0.085, mat=SNOW, segs=8, rings=2, thick=0.085,
                 min_nz=0.3, max_drop=0.2, overhang=0.035)
    pc.drape_cap(b, bvh, rng, (LX, 0.0), 0.148, mat=SNOW, segs=8, rings=3, thick=0.03,
                 min_nz=0.3, max_drop=0.4, top=ARM_Z - 0.139, overhang=0.012)
    snow_ridge(b, rng, (0.10, 0, ARM_Z + 0.019), (LX - 0.05, 0, ARM_Z + 0.019), 0.022, 0.04)
    foot_mound(b, rng)
    diff, nor = pc.wood_images(REPO)
    mats = [
        pc.material("Wood", color=(0.30, 0.24, 0.19), roughness=0.88, vertex_color="Color",
                    base_tex=diff, normal_tex=nor, normal_strength=1.2),
        pc.material("Iron", color=(0.030, 0.030, 0.034), roughness=0.55, metallic=0.35),
        pc.material("Snow", color=(0.86, 0.90, 0.97), roughness=0.65, vertex_color="Color"),
        pc.material("LanternGlass", color=(1.0, 0.66, 0.30), roughness=0.25,
                    emission=(1.0, 0.52, 0.16), emission_strength=3.0),
    ]
    ob = b.build("lantern_post", mats)
    pc.weld(ob)
    pc.triangulate(ob)
    pc.weighted_normals(ob, math.radians(50))
    assert pc.tri_count(ob) <= MAX_TRIS, "lantern_post over budget: %d" % pc.tri_count(ob)
    return ob


def main():
    pc.setup_preview_light()
    ob = build()
    out = [pc.export_glb(REPO, ob)]
    pc.frame([ob])
    pc.save_blend(REPO)
    return out


RESULT = main()
