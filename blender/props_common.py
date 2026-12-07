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
        tex.location = (-400, 200)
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


def derived_image(repo, name, src_path, size, non_color=False, fn=None):
    """Load src_path, resize to size x size, optionally run fn(numpy RGBA array)
    on it, save as JPEG next to the cache and return the packed image."""
    import numpy as np
    folder = os.path.join(repo, "blender", "textures")
    out_path = os.path.join(folder, name + ".jpg")
    old = bpy.data.images.get(name)
    if old is not None:
        bpy.data.images.remove(old)
    src = bpy.data.images.load(src_path, check_existing=False)
    src.scale(size, size)
    px = np.empty(size * size * 4, dtype=np.float32)
    src.pixels.foreach_get(px)
    px = px.reshape(size, size, 4)
    if fn is not None:
        px = fn(px)
    img = bpy.data.images.new(name, size, size, alpha=False)
    img.pixels.foreach_set(np.clip(px, 0.0, 1.0).astype(np.float32).ravel())
    img.filepath_raw = out_path
    img.file_format = "JPEG"
    scene = bpy.context.scene
    q = scene.render.image_settings.quality
    scene.render.image_settings.quality = 88
    img.save()
    scene.render.image_settings.quality = q
    bpy.data.images.remove(src)
    bpy.data.images.remove(img)
    img = bpy.data.images.load(out_path, check_existing=False)
    img.name = name
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    img.pack()
    return img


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
