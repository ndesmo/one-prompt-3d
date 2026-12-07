"""Shared helpers for the environment-prop build scripts (run inside Blender).

Each build_*.py sets REPO, puts REPO/blender on sys.path and imports this module.
Everything here is deterministic; nothing depends on object or node names that
Blender localises (shader nodes are looked up by type).
"""
import os
import math
import urllib.request

import bpy
import bmesh
from mathutils import Vector

COLLECTION = "Props"

# Where each asset is parked in the working scene (Blender Z-up, metres).
# Export always happens with the object temporarily at the world origin.
DISPLAY = {
    "spruce_a": (0, 0, 0), "spruce_a_lod1": (6, 0, 0),
    "spruce_b": (13, 0, 0), "spruce_b_lod1": (20, 0, 0),
    "rock_a": (26, 0, 0), "rock_b": (29.5, 0, 0), "rock_c": (33, 0, 0),
    "lantern_post": (37, 0, 0),
    "shrine": (43, 0, 0),
}


# --------------------------------------------------------------------------
# scene plumbing
# --------------------------------------------------------------------------
def collection():
    col = bpy.data.collections.get(COLLECTION)
    if col is None:
        col = bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(col)
    return col


def remove_object(name):
    ob = bpy.data.objects.get(name)
    if ob is not None:
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if me is not None and me.users == 0:
            bpy.data.meshes.remove(me)


def link(ob):
    col = collection()
    if ob.name not in col.objects:
        col.objects.link(ob)
    return ob


def new_object(name, mesh):
    remove_object(name)
    ob = bpy.data.objects.new(name, mesh)
    link(ob)
    ob.location = DISPLAY.get(name, (0, 0, 0))
    return ob


def tri_count(ob):
    me = ob.data
    return sum(len(p.vertices) - 2 for p in me.polygons)


def bounds(ob):
    """Object-space bounding box as (min, max) in Blender axes."""
    xs = [v.co for v in ob.data.vertices]
    mn = Vector((min(v.x for v in xs), min(v.y for v in xs), min(v.z for v in xs)))
    mx = Vector((max(v.x for v in xs), max(v.y for v in xs), max(v.z for v in xs)))
    return mn, mx


def view3d_override():
    for win in bpy.context.window_manager.windows:
        for area in win.screen.areas:
            if area.type == "VIEW_3D":
                for region in area.regions:
                    if region.type == "WINDOW":
                        return dict(window=win, area=area, region=region)
    return None


def frame(objs):
    """Select the objects and frame the owner's viewport on them."""
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    ov = view3d_override()
    if ov:
        try:
            with bpy.context.temp_override(**ov):
                bpy.ops.view3d.view_selected()
        except Exception as exc:  # framing is a courtesy, never fatal
            print("frame failed:", exc)


def setup_preview_light():
    """A cool sky and a low warm sun so `look` renders resemble the game."""
    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg is not None:
        bg.inputs[0].default_value = (0.22, 0.33, 0.55, 1.0)
        bg.inputs[1].default_value = 0.9
    if bpy.data.objects.get("PreviewSun") is None:
        ld = bpy.data.lights.new("PreviewSun", "SUN")
        ld.energy = 3.2
        ld.color = (1.0, 0.82, 0.62)
        ob = bpy.data.objects.new("PreviewSun", ld)
        link(ob)
        ob.rotation_euler = (math.radians(62), 0.0, math.radians(35))
        ob.location = (0, -6, 14)


# --------------------------------------------------------------------------
# materials
# --------------------------------------------------------------------------
def _principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def _input(node, *identifiers):
    for s in node.inputs:
        if s.identifier in identifiers or s.name in identifiers:
            return s
    return None


def material(name, color=(0.8, 0.8, 0.8), roughness=0.8, metallic=0.0,
             emission=None, emission_strength=0.0, double_sided=False,
             vertex_color=None, base_tex=None, normal_tex=None, normal_strength=1.0):
    """Create (or rebuild) a Principled BSDF material.

    vertex_color: name of a colour attribute wired into Base Color.
    base_tex / normal_tex: bpy.types.Image wired through the first UV map.
    """
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type not in ("BSDF_PRINCIPLED", "OUTPUT_MATERIAL"):
            nt.nodes.remove(n)
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    if out is None:
        out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    base = _input(bsdf, "Base Color")
    for l in list(base.links):
        nt.links.remove(l)
    base.default_value = (color[0], color[1], color[2], 1.0)
    _input(bsdf, "Roughness").default_value = roughness
    _input(bsdf, "Metallic").default_value = metallic
    em = _input(bsdf, "Emission Color", "Emission")
    es = _input(bsdf, "Emission Strength")
    if em is not None:
        e = emission or (0.0, 0.0, 0.0)
        em.default_value = (e[0], e[1], e[2], 1.0)
    if es is not None:
        es.default_value = emission_strength if emission else 0.0
    if vertex_color:
        vc = nt.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = vertex_color
        vc.location = (-300, 200)
        nt.links.new(vc.outputs[0], base)
    if base_tex is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = base_tex
        tex.location = (-700, 200)
        if vertex_color:
            # base colour = texture x vertex colour (glTF: baseColorTexture x COLOR_0)
            mixn = nt.nodes.new("ShaderNodeMix")
            mixn.location = (-250, 200)
            for prop, want in (("data_type", "RGBA"), ("blend_type", "MULTIPLY")):
                ids = [e.identifier for e in mixn.bl_rna.properties[prop].enum_items]
                if want in ids:
                    setattr(mixn, prop, want)
            ins = [i for i in mixn.inputs if i.type == "RGBA" and i.enabled]
            fac = next(i for i in mixn.inputs if i.type == "VALUE" and i.enabled)
            fac.default_value = 1.0
            col_out = next(o for o in mixn.outputs if o.type == "RGBA" and o.enabled)
            for l in list(base.links):
                nt.links.remove(l)
            nt.links.new(tex.outputs[0], ins[0])
            nt.links.new(vc.outputs[0], ins[1])
            nt.links.new(col_out, base)
        else:
            nt.links.new(tex.outputs[0], base)
    nrm_in = _input(bsdf, "Normal")
    if normal_tex is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = normal_tex
        tex.location = (-700, -200)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.location = (-350, -200)
        nm.inputs[0].default_value = normal_strength
        nt.links.new(tex.outputs[0], _input(nm, "Color"))
        nt.links.new(nm.outputs[0], nrm_in)
    mat.use_backface_culling = not double_sided
    mat.diffuse_color = (color[0], color[1], color[2], 1.0)
    return mat


# --------------------------------------------------------------------------
# textures (Poly Haven, CC0), cached under REPO/blender/textures
# --------------------------------------------------------------------------
def polyhaven_file(repo, asset_id, map_name, res="1k", ext="jpg"):
    """Path of a cached Poly Haven texture map, downloading it when missing."""
    folder = os.path.join(repo, "blender", "textures")
    os.makedirs(folder, exist_ok=True)
    fname = "%s_%s_%s.%s" % (asset_id, map_name, res, ext)
    path = os.path.join(folder, fname)
    if not os.path.exists(path):
        url = "https://dl.polyhaven.org/file/ph-assets/Textures/%s/%s/%s/%s" % (
            ext, res, asset_id, fname)
        req = urllib.request.Request(url, headers={"User-Agent": "prop-build-script"})
        with urllib.request.urlopen(req, timeout=60) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


def derived_image(repo, name, src_path, size, non_color=False, fn=None, crop=None):
    """Load src_path, optionally crop it (x0, y0, x1, y1 in pixels, y up),
    resize to `size` (an int or (w, h)), optionally run fn(numpy RGBA array)
    on it, save as JPEG next to the cache and return the packed image."""
    import numpy as np
    folder = os.path.join(repo, "blender", "textures")
    out_path = os.path.join(folder, name + ".jpg")
    w, h = (size, size) if isinstance(size, int) else size
    old = bpy.data.images.get(name)
    if old is not None:
        bpy.data.images.remove(old)
    src = bpy.data.images.load(src_path, check_existing=False)
    sw, sh = src.size
    px = np.empty(sw * sh * 4, dtype=np.float32)
    src.pixels.foreach_get(px)
    px = px.reshape(sh, sw, 4)
    bpy.data.images.remove(src)
    if crop is not None:
        x0, y0, x1, y1 = crop
        px = px[y0:y1, x0:x1, :]
    if fn is not None:
        px = fn(px.copy())
    ch, cw = px.shape[0], px.shape[1]
    img = bpy.data.images.new(name + "_tmp", cw, ch, alpha=False)
    img.pixels.foreach_set(np.clip(px, 0.0, 1.0).astype(np.float32).ravel())
    if (cw, ch) != (w, h):
        img.scale(w, h)
    img.filepath_raw = out_path
    img.file_format = "JPEG"
    scene = bpy.context.scene
    q = scene.render.image_settings.quality
    scene.render.image_settings.quality = 88
    img.save()
    scene.render.image_settings.quality = q
    bpy.data.images.remove(img)
    img = bpy.data.images.load(out_path, check_existing=False)
    img.name = name
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    img.pack()
    return img


def wood_images(repo):
    """Poly Haven 'wood_planks_grey' (CC0): one plank cut out of the 1k maps
    (no seams, no screws) as a 256 x 1024 strip, grain along V."""
    import numpy as np

    def warm(px):
        rgb = np.power(np.clip(px[:, :, :3], 0, 1), 0.85) * 1.2
        px[:, :, :3] = rgb * np.array([1.08, 1.0, 0.90], dtype=np.float32)
        return px

    crop = (628, 0, 808, 800)
    diff = bpy.data.images.get("wood_diff") or derived_image(
        repo, "wood_diff", polyhaven_file(repo, "wood_planks_grey", "diff"), (256, 1024),
        fn=warm, crop=crop)
    nor = bpy.data.images.get("wood_nor") or derived_image(
        repo, "wood_nor", polyhaven_file(repo, "wood_planks_grey", "nor_gl"), (256, 1024),
        non_color=True, crop=crop)
    return diff, nor


# --------------------------------------------------------------------------
# mesh building
# --------------------------------------------------------------------------
class Builder:
    """Accumulates vertices, faces, per-vertex colours, optional UVs and
    material slots, then makes one mesh object."""

    def __init__(self):
        self.verts = []
        self.cols = []
        self.faces = []
        self.fmat = []
        self.uvs = {}       # (face index, corner) -> (u, v)
        self.normals = {}   # vertex index -> Vector (optional custom normal)

    def v(self, co, col=(1, 1, 1), normal=None, nw=1.0):
        """Add a vertex. `normal` is an optional shading direction that is
        blended over the geometric vertex normal with weight `nw`."""
        self.verts.append(Vector(co))
        self.cols.append((col[0], col[1], col[2], 1.0))
        if normal is not None:
            self.normals[len(self.verts) - 1] = (Vector(normal), nw)
        return len(self.verts) - 1

    def f(self, idx, mat=0, up=None, uv=None):
        """Add a face. If `up` is a vector the winding is flipped so the face
        normal agrees with it."""
        idx = list(idx)
        if up is not None and len(idx) >= 3:
            a, b, c = (self.verts[i] for i in idx[:3])
            if (b - a).cross(c - a).dot(Vector(up)) < 0:
                idx.reverse()
                if uv is not None:
                    uv = list(reversed(uv))
        self.faces.append(idx)
        self.fmat.append(mat)
        if uv is not None:
            for k, t in enumerate(uv):
                self.uvs[(len(self.faces) - 1, k)] = t
        return len(self.faces) - 1

    def append_mesh(self, mesh, mat=0, col=(1, 1, 1), matrix=None):
        """Append a bpy mesh datablock (with optional first UV map)."""
        base = len(self.verts)
        for vert in mesh.vertices:
            co = matrix @ vert.co if matrix is not None else vert.co
            self.v(co, col)
        uvl = mesh.uv_layers.active
        for p in mesh.polygons:
            fi = self.f([base + i for i in p.vertices], mat)
            if uvl is not None:
                for k, li in enumerate(p.loop_indices):
                    self.uvs[(fi, k)] = tuple(uvl.data[li].uv)
        return base

    def tris(self):
        return sum(len(f) - 2 for f in self.faces)

    def build(self, name, materials, color_attr="Color", sharp_angle=None,
              use_colors=True):
        remove_object(name)
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        for m in materials:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", self.fmat)
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        if use_colors:
            ca = me.color_attributes.new(color_attr, "FLOAT_COLOR", "POINT")
            flat = [c for col in self.cols for c in col]
            ca.data.foreach_set("color", flat)
            me.color_attributes.active_color = ca
            me.color_attributes.render_color_index = 0
        if self.uvs:
            uvl = me.uv_layers.new(name="UVMap")
            for p in me.polygons:
                for k, li in enumerate(p.loop_indices):
                    uvl.data[li].uv = self.uvs.get((p.index, k), (0.0, 0.0))
        me.update()
        me.validate()
        if sharp_angle is not None:
            me.set_sharp_from_angle(angle=sharp_angle)
        if self.normals:
            me.update()
            nrm = [tuple(v.normal) for v in me.vertices]
            for i, (n, w) in self.normals.items():
                if n.length > 1e-6:
                    g = me.vertices[i].normal
                    m = g * (1.0 - w) + n.normalized() * w
                    if m.length > 1e-6:
                        nrm[i] = tuple(m.normalized())
            me.normals_split_custom_set_from_vertices(nrm)
        me.update()
        return new_object(name, me)


def triangulate(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


# --------------------------------------------------------------------------
# primitives (all add to a Builder)
# --------------------------------------------------------------------------
def tube(b, rings, mat=0, col=(1, 1, 1), cap_start=False, cap_end=False, uv=None,
         closed=True):
    """Skin a list of rings (each a list of points, same count). `col` is a
    colour or a function (ring index, point) -> colour. `uv` is an optional
    function (ring index, corner index 0..n) -> (u, v)."""
    n = len(rings[0])
    ids = []
    for i, ring in enumerate(rings):
        ids.append([b.v(p, col(i, p) if callable(col) else col) for p in ring])
    span = n if closed else n - 1
    for i in range(len(rings) - 1):
        for j in range(span):
            k = (j + 1) % n
            quad = (ids[i][j], ids[i][k], ids[i + 1][k], ids[i + 1][j])
            uvq = None
            if uv is not None:
                uvq = [uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)]
            b.f(quad, mat, uv=uvq)
    if cap_start:
        b.f(list(reversed(ids[0])), mat,
            uv=[uv(0, j) for j in reversed(range(n))] if uv else None)
    if cap_end:
        b.f(ids[-1], mat, uv=[uv(len(rings) - 1, j) for j in range(n)] if uv else None)
    return ids


def rect_ring(cx, cy, z, hx, hy, rot=0.0):
    """Four corners of a rectangle, counter-clockwise seen from above."""
    c, s = math.cos(rot), math.sin(rot)
    out = []
    for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        x, y = sx * hx, sy * hy
        out.append(Vector((cx + x * c - y * s, cy + x * s + y * c, z)))
    return out


def circle_ring(cx, cy, z, r, n, phase=0.0, ry=None):
    ry = r if ry is None else ry
    return [Vector((cx + math.cos(phase + 2 * math.pi * i / n) * r,
                    cy + math.sin(phase + 2 * math.pi * i / n) * ry, z)) for i in range(n)]


def box(b, centre, half, mat=0, col=(1, 1, 1), rot=0.0, uv=None):
    cx, cy, cz = centre
    tube(b, [rect_ring(cx, cy, cz - half[2], half[0], half[1], rot),
             rect_ring(cx, cy, cz + half[2], half[0], half[1], rot)],
         mat, col, cap_start=True, cap_end=True, uv=uv)


def path_bar(b, pts, half_w, half_h, mat=0, col=(1, 1, 1), sides=4, side_axis=(0, 1, 0),
             caps=True, uv=None):
    """Sweep a rectangular (sides=4) or round section along a polyline. The
    section's width axis stays along `side_axis`."""
    pts = [Vector(p) for p in pts]
    side = Vector(side_axis).normalized()
    rings = []
    for i, p in enumerate(pts):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == len(pts) - 1:
            t = pts[-1] - pts[-2]
        else:
            t = (pts[i + 1] - pts[i]).normalized() + (pts[i] - pts[i - 1]).normalized()
        t.normalize()
        up = t.cross(side)
        if up.length < 1e-6:
            up = Vector((0, 0, 1))
        up.normalize()
        sd = up.cross(t).normalized()
        ring = []
        for k in range(sides):
            a = 2 * math.pi * (k + 0.5) / sides
            if sides == 4:
                sx = 1.0 if math.cos(a) > 0 else -1.0
                sy = 1.0 if math.sin(a) > 0 else -1.0
            else:
                sx, sy = math.cos(a), math.sin(a)
            ring.append(p + sd * (sx * half_w) + up * (sy * half_h))
        rings.append(ring)
    # make the winding face outwards
    a, c, d = rings[0][0], rings[0][1], rings[1][0]
    centre0 = sum(rings[0], Vector((0, 0, 0))) / sides
    if (c - a).cross(d - a).dot(a - centre0) < 0:
        rings = [list(reversed(r)) for r in rings]
    tube(b, rings, mat, col, cap_start=caps, cap_end=caps, uv=uv)


def torus(b, centre, R, r, n_major, n_minor, mat=0, col=(1, 1, 1), axis="y"):
    """A ring. axis is the direction of the hole."""
    cx, cy, cz = centre
    rings = []
    for i in range(n_major + 1):
        a = 2 * math.pi * i / n_major
        ring = []
        for j in range(n_minor):
            p = 2 * math.pi * j / n_minor
            rr = R + r * math.cos(p)
            h = r * math.sin(p)
            if axis == "y":
                ring.append(Vector((cx + math.cos(a) * rr, cy + h, cz + math.sin(a) * rr)))
            elif axis == "x":
                ring.append(Vector((cx + h, cy + math.cos(a) * rr, cz + math.sin(a) * rr)))
            else:
                ring.append(Vector((cx + math.cos(a) * rr, cy + math.sin(a) * rr, cz + h)))
        rings.append(ring)
    a, c, d = rings[0][0], rings[0][1], rings[1][0]
    mid = sum(rings[0], Vector((0, 0, 0))) / n_minor
    if (c - a).cross(d - a).dot(a - mid) < 0:
        rings = [list(reversed(rg)) for rg in rings]
    tube(b, rings, mat, col)


def weld(ob, dist=0.0005):
    """Merge coincident vertices (keeps colours/UVs per corner as stored)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=dist)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def weighted_normals(ob, smooth_angle=math.radians(50.0)):
    """Area-weighted custom normals: big facets stay flat, bevels round off."""
    me = ob.data
    acc = {}
    for p in me.polygons:
        for vi in p.vertices:
            acc.setdefault(vi, []).append((p.normal.copy(), p.area))
    cos_lim = math.cos(smooth_angle)
    out = []
    for p in me.polygons:
        for vi in p.vertices:
            n = Vector((0, 0, 0))
            for fn, area in acc[vi]:
                if fn.dot(p.normal) >= cos_lim:
                    n += fn * area
            out.append(tuple(n.normalized()) if n.length > 1e-9 else tuple(p.normal))
    me.normals_split_custom_set(out)
    me.update()


def box_uv(co, normal, scale):
    """Box-projected UV for a point on a face with the given normal."""
    ax, ay, az = abs(normal[0]), abs(normal[1]), abs(normal[2])
    if az >= ax and az >= ay:
        return (co[0] / scale, co[1] / scale)
    if ax >= ay:
        return (co[1] / scale + 0.37, co[2] / scale)
    return (co[0] / scale + 0.71, co[2] / scale)


SNOW = (0.86, 0.90, 0.97)
SNOW_SHADE = (0.55, 0.64, 0.82)


def drape_cap(b, bvh, rng, centre, radius, mat=0, segs=10, rings=3, thick=0.14,
              min_nz=0.45, max_drop=0.6, top=50.0, squash=1.0, overhang=0.0):
    """Lay a snow cap on whatever `bvh` (a BVHTree) holds, under a disc at
    centre=(x, y). Each spoke is pulled in until it rests on an up-facing
    surface, so the snow sits on ledges and stops at steep faces."""
    cx, cy = centre
    down = Vector((0, 0, -1))
    hit0 = bvh.ray_cast(Vector((cx, cy, top)), down)
    if hit0[0] is None:
        return
    zc = hit0[0].z
    off = rng.uniform(0, 6.28)
    c = b.v((cx, cy, zc + thick), SNOW, (0, 0, 1), 0.4)
    prev = None
    first = None
    for i in range(segs):
        a = off + 2 * math.pi * i / segs
        ca, sa = math.cos(a), math.sin(a) * squash
        r_max = radius * rng.uniform(0.78, 1.15)
        # walk outwards until the surface turns steep, steps down or ends
        r_ok = r_max * 0.12
        z_last = zc
        steps = 14
        bad = 0
        for step in range(1, steps + 1):
            r = r_max * step / steps
            h = bvh.ray_cast(Vector((cx + ca * r, cy + sa * r, top)), down)
            if h[0] is None or abs(h[0].z - z_last) > max_drop * 0.4 or h[0].z < zc - max_drop:
                break
            if h[1].z < min_nz:
                bad += 1            # a narrow chamfer may be bridged, a wall may not
                if bad > 2:
                    break
                continue
            bad = 0
            r_ok = r
            z_last = h[0].z
        spoke = []
        zprev = zc
        for k in range(1, rings + 1):
            u = k / rings
            r = r_ok * u
            x, y = cx + ca * r, cy + sa * r
            h = bvh.ray_cast(Vector((x, y, top)), down)
            z = h[0].z if (h[0] is not None and h[0].z > zc - max_drop * 1.5) else zprev
            if k == rings and overhang > 0.0:
                # the rim pillows out past the edge it rests on
                x, y = cx + ca * (r + overhang), cy + sa * (r + overhang)
                z = zprev
            zprev = z
            lift = thick * (1.0 - u * u) + (0.035 if k < rings else -0.03)
            col = tuple(SNOW[j] + (SNOW_SHADE[j] - SNOW[j]) * (u ** 2) * 0.8 for j in range(3))
            nz = 1.0 - 0.6 * u
            spoke.append(b.v((x, y, z + lift), col, (ca * (1 - nz), sa * (1 - nz), nz), 0.5))
        if prev is not None:
            _cap_strip(b, c, prev, spoke, mat)
        else:
            first = spoke
        prev = spoke
    _cap_strip(b, c, prev, first, mat)


def _cap_strip(b, c, s0, s1, mat):
    up = (0, 0, 1)
    b.f((c, s0[0], s1[0]), mat, up=up)
    for k in range(len(s0) - 1):
        b.f((s0[k], s0[k + 1], s1[k + 1], s1[k]), mat, up=up)


def bvh_from_builder(b):
    from mathutils.bvhtree import BVHTree
    polys = []
    for f in b.faces:
        for k in range(1, len(f) - 1):
            polys.append((f[0], f[k], f[k + 1]))
    return BVHTree.FromPolygons([tuple(v) for v in b.verts], polys)


def stone_images(repo):
    """Poly Haven 'dark_rock_02' (CC0): base colour (1024, lifted to a dark
    grey-brown) and normal map (512), re-saved as JPEG and packed."""
    import numpy as np

    def lift(px):
        rgb = px[:, :, :3]
        grey = rgb.mean(axis=2, keepdims=True)
        rgb = grey + (rgb - grey) * 0.9            # slightly less saturated
        rgb = np.power(np.clip(rgb, 0, 1), 0.80) * 1.45
        rgb = rgb * np.array([1.03, 1.0, 0.96], dtype=np.float32)
        px[:, :, :3] = rgb
        return px

    diff = bpy.data.images.get("stone_diff") or derived_image(
        repo, "stone_diff", polyhaven_file(repo, "dark_rock_02", "diff"), 1024, fn=lift)
    nor = bpy.data.images.get("stone_nor") or derived_image(
        repo, "stone_nor", polyhaven_file(repo, "dark_rock_02", "nor_gl"), 512, non_color=True)
    return diff, nor


# --------------------------------------------------------------------------
# export
# --------------------------------------------------------------------------
def export_glb(repo, ob, name=None):
    """Export one object as REPO/public/models/<name>.glb with its origin at
    the world origin. Option names are checked against this Blender build."""
    name = name or ob.name
    folder = os.path.join(repo, "public", "models")
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name + ".glb")
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    wanted = dict(
        filepath=path, export_format="GLB", use_selection=True, export_apply=True,
        export_yup=True, export_normals=True, export_tangents=False,
        export_materials="EXPORT", export_vertex_color="MATERIAL",
        export_all_vertex_colors=False, export_image_format="JPEG",
        export_jpeg_quality=85, export_image_quality=85, export_cameras=False,
        export_lights=False, export_animations=False, export_extras=False,
        export_texcoords=True, export_skins=False, export_morph=False,
    )
    kwargs = {}
    for k, val in wanted.items():
        if k not in props:
            continue
        p = props[k]
        if p.type == "ENUM" and p.enum_items and val not in [e.identifier for e in p.enum_items]:
            continue
        kwargs[k] = val
    keep = ob.location.copy()
    ob.location = (0, 0, 0)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.context.view_layer.update()
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    finally:
        ob.location = keep
    mn, mx = bounds(ob)
    info = dict(
        name=name, bytes=os.path.getsize(path), tris=tri_count(ob),
        # glTF axes: X = Blender X, Y = Blender Z, Z = -Blender Y
        bbox_min=(round(mn.x, 2), round(mn.z, 2), round(-mx.y, 2)),
        bbox_max=(round(mx.x, 2), round(mx.z, 2), round(-mn.y, 2)),
        materials=[m.name for m in ob.data.materials],
    )
    print("EXPORT", info)
    return info


def save_blend(repo):
    folder = os.path.join(repo, "blend")
    os.makedirs(folder, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(folder, "props.blend"))
