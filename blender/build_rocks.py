"""Granite boulders with snow caps: rock_a, rock_b, rock_c.

Run inside Blender. Each rock is one or two fractured convex chunks (random
hull, planar fracture cuts, chamfered edges) with snow draped over the
up-facing surfaces. The origin is at ground level: the lower third of each
rock is below z = 0 and is meant to be buried.

Texture: Poly Haven "dark_rock_02" (CC0), 1k base colour + normal map,
box-projected; multiplied by a vertex-colour gradient that darkens the foot.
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
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

UV_SCALE = 1.9          # metres per texture repeat
MAX_TRIS = 450

SPECS = {
    # chunks: (centre, half-size, hull points, fracture cuts, chamfer)
    "rock_a": dict(seed=3, chunks=[((0.0, 0.0, 0.38), (1.15, 0.95, 0.92), 10, 4, 0.035),
                                   ((0.85, -0.50, 0.05), (0.60, 0.50, 0.52), 8, 3, 0.03),
                                   ((-0.55, 0.62, -0.02), (0.42, 0.36, 0.34), 7, 2, 0.025)],
                   caps=[((0.0, 0.0), 0.95, 12, 3, 0.14), ((0.85, -0.50), 0.48, 8, 2, 0.09)]),
    "rock_b": dict(seed=6, chunks=[((0.0, 0.0, 0.16), (1.25, 0.85, 0.62), 10, 4, 0.035),
                                   ((-0.32, 0.20, 0.66), (0.70, 0.60, 0.60), 9, 3, 0.03)],
                   caps=[((-0.30, 0.2), 0.62, 11, 3, 0.13), ((0.62, -0.1), 0.60, 10, 3, 0.11)]),
    "rock_c": dict(seed=17, chunks=[((0.0, 0.0, 0.52), (0.92, 1.02, 1.18), 11, 5, 0.04),
                                    ((0.62, 0.55, 0.0), (0.46, 0.50, 0.42), 8, 2, 0.03)],
                   caps=[((0.0, 0.0), 0.85, 12, 3, 0.14), ((0.62, 0.55), 0.42, 8, 2, 0.09)]),
}


def cut(bm, co, no):
    """Slice everything on the positive side of a plane off and cap the hole."""
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                           plane_co=co, plane_no=no, clear_outer=True, dist=0.0005)
    edges = [e for e in bm.edges if e.is_boundary]
    if edges:
        bmesh.ops.holes_fill(bm, edges=edges, sides=0)


def chunk(rng, centre, half, n_pts, n_cuts, chamfer):
    """A fractured convex block as a bmesh."""
    bm = bmesh.new()
    pts = []
    for _ in range(n_pts):
        d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))
        d.normalize()
        # push the directions towards the corners of a box: blockier hulls
        d = Vector([math.copysign(abs(c) ** 0.55, c) for c in d])
        r = rng.uniform(0.80, 1.0)
        # wider at the foot than at the crown, so the rock sits in the ground
        spread = 1.12 if d.z < 0 else 1.0 - 0.22 * d.z
        pts.append(bm.verts.new((d.x * half[0] * r * spread, d.y * half[1] * r * spread,
                                 d.z * half[2] * r)))
    res = bmesh.ops.convex_hull(bm, input=pts)
    junk = list({g for g in res.get("geom_interior", []) + res.get("geom_unused", [])
                 if isinstance(g, bmesh.types.BMVert)})
    if junk:
        bmesh.ops.delete(bm, geom=junk, context="VERTS")
    # planar fracture cuts
    for _ in range(n_cuts):
        d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), abs(rng.gauss(0, 0.55))))
        d.normalize()
        ext = math.sqrt((d.x * half[0]) ** 2 + (d.y * half[1]) ** 2 + (d.z * half[2]) ** 2)
        cut(bm, d * ext * rng.uniform(0.50, 0.72), d)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.07)
    bmesh.ops.dissolve_degenerate(bm, dist=0.01, edges=bm.edges[:])
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(9), verts=bm.verts[:], edges=bm.edges[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    # chamfer every hard edge with its own plane cut: the block stays convex
    # and each chipped edge gets a different width
    chips = []
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        n1, n2 = e.link_faces[0].normal, e.link_faces[1].normal
        if n1.dot(n2) > math.cos(math.radians(22)):
            continue
        n = (n1 + n2).normalized()
        mid = (e.verts[0].co + e.verts[1].co) * 0.5
        chips.append((mid.copy(), n.copy(), chamfer * rng.uniform(0.45, 1.9)))
    for mid, n, depth in chips:
        cut(bm, mid - n * depth, n)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.02)
    bmesh.ops.dissolve_degenerate(bm, dist=0.005, edges=bm.edges[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for v in bm.verts:
        v.co += Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.012
        v.co += Vector(centre)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def build_rock(name, spec, mats):
    rng = random.Random(spec["seed"])
    b = pc.Builder()
    for (centre, half, n_pts, n_cuts, chamfer) in spec["chunks"]:
        bm = chunk(rng, centre, half, n_pts, n_cuts, chamfer)
        base = len(b.verts)
        for v in bm.verts:
            # vertex colour: darker towards and below the snow line
            k = min(1.0, max(0.0, (v.co.z + 0.15) / 0.75))
            g = 0.50 + 0.50 * k
            b.v(v.co, (g, g, g * 1.02))
        for f in bm.faces:
            idx = [base + v.index for v in f.verts]
            uv = [pc.box_uv(v.co, f.normal, UV_SCALE) for v in f.verts]
            b.f(idx, 0, uv=uv)
        bm.free()
    rock_tris = b.tris()
    bvh = pc.bvh_from_builder(b)
    for (centre, radius, segs, rings, thick) in spec["caps"]:
        pc.drape_cap(b, bvh, rng, centre, radius, mat=1, segs=segs, rings=rings,
                     thick=thick, min_nz=0.42, max_drop=0.6)
    ob = b.build(name, mats)
    pc.triangulate(ob)
    pc.weighted_normals(ob, math.radians(55))
    print(name, "rock tris", rock_tris, "total", pc.tri_count(ob))
    assert pc.tri_count(ob) <= MAX_TRIS, "%s over budget" % name
    return ob


def main():
    pc.setup_preview_light()
    diff, nor = pc.stone_images(REPO)
    granite = pc.material("Granite", color=(0.25, 0.23, 0.22), roughness=0.9,
                          vertex_color="Color", base_tex=diff, normal_tex=nor,
                          normal_strength=1.0)
    snow = pc.material("Snow", color=(0.86, 0.90, 0.97), roughness=0.65, vertex_color="Color")
    out, objs = [], []
    for name, spec in SPECS.items():
        ob = build_rock(name, spec, [granite, snow])
        objs.append(ob)
        out.append(pc.export_glb(REPO, ob))
    pc.frame(objs)
    pc.save_blend(REPO)
    return out


RESULT = main()
