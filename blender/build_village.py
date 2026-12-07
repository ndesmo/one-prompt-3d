"""Build the village and summit pieces: chalet, brazier, shrine.
Exports public/models/chalet.glb, brazier.glb, shrine.glb. Run inside Blender.
Set LANTERN_REPO to the repository root. Blender axes: Z up; fronts face -Y.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, noise

REPO = os.environ.get("LANTERN_REPO", os.getcwd())  # set LANTERN_REPO to the repository root
V = Vector
MATS = ["Paint", "Snow", "WindowGlow", "FlameBowl", "Iron"]
TIMBER = (0.20, 0.10, 0.045); TIMBER_D = (0.11, 0.055, 0.025); STONE = (0.30, 0.29, 0.28); STONE_D = (0.19, 0.185, 0.18)
SNOW = (0.90, 0.93, 0.98); SNOW_D = (0.70, 0.76, 0.90); SHUTTER = (0.42, 0.09, 0.06); IRON = (0.03, 0.03, 0.035)
FLAGS = [(0.75, 0.12, 0.08), (0.90, 0.60, 0.10), (0.85, 0.82, 0.70), (0.15, 0.35, 0.45)]


class B:
    def __init__(self, seed=1):
        self.bm = bmesh.new(); self.cl = self.bm.loops.layers.color.new("Col"); self.rng = random.Random(seed)

    def _paint(self, faces, col, mat, shade=0.0):
        for f in faces:
            f.material_index = MATS.index(mat)
            for lp in f.loops:
                k = 1.0 - shade * self.rng.random()
                lp[self.cl] = (col[0] * k, col[1] * k, col[2] * k, 1.0)

    def box(self, c, size, col, mat="Paint", rot=0.0, bevel=0.0, shade=0.12, smooth=False):
        r = bmesh.ops.create_cube(self.bm, size=1.0)
        vs = r["verts"]
        m = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Diagonal((size[0], size[1], size[2], 1))
        bmesh.ops.transform(self.bm, matrix=m, verts=vs)
        faces = list({f for v in vs for f in v.link_faces})
        if bevel > 0:
            edges = list({e for v in vs for e in v.link_edges})
            res = bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=1, affect="EDGES")
            faces = list({f for f in res["faces"]} | {f for v in res["verts"] for f in v.link_faces})
        self._paint(faces, col, mat, shade)
        for f in faces:
            f.smooth = smooth
        return faces

    def cyl(self, c, r, h, n, col, mat="Paint", r2=None, shade=0.1, smooth=True, caps=True):
        res = bmesh.ops.create_cone(self.bm, cap_ends=caps, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
        bmesh.ops.translate(self.bm, verts=res["verts"], vec=c)
        faces = list({f for v in res["verts"] for f in v.link_faces})
        self._paint(faces, col, mat, shade)
        for f in faces:
            f.smooth = smooth and len(f.verts) == 4
        return res["verts"]

    def blob(self, c, rad, col, mat="Paint", sub=2, rough=0.18, shade=0.2, squash=1.0, col_top=None):
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=1.0)
        seed = V((self.rng.random() * 50, self.rng.random() * 50, self.rng.random() * 50))
        for v in res["verts"]:
            n = noise.noise(v.co * 1.6 + seed)
            v.co = v.co * (1 + rough * n)
            v.co = V((v.co.x * rad[0], v.co.y * rad[1], v.co.z * rad[2] * squash)) + c
        faces = list({f for v in res["verts"] for f in v.link_faces})
        for f in faces:
            top = col_top is not None and f.normal.z > 0.45
            self._paint([f], col_top if top else col, "Snow" if top else mat, 0.0 if top else shade)
            f.smooth = top
        return faces

    def quad(self, pts, col, mat="Paint", shade=0.0):
        vs = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vs)
        self._paint([f], col, mat, shade)
        return f

    def finish(self, name, loc):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me); self.bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = loc
        for m in MATS:
            me.materials.append(material(m))
        print(name, "tris", sum(len(p.vertices) - 2 for p in me.polygons))
        return ob


def material(name):
    # other scripts in the same file may own "Snow" or "Iron": keep ours separate
    key = "Village" + name if name in ("Paint", "Snow", "Iron") else name
    m = bpy.data.materials.get(key)
    if m and m.get("village"):
        return m
    m = bpy.data.materials.new(key); m.use_nodes = True; m["village"] = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    cn = nt.nodes.new("ShaderNodeVertexColor"); cn.layer_name = "Col"
    nt.links.new(cn.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = {"Snow": 0.7, "Iron": 0.5}.get(name, 0.9)
    bsdf.inputs["Metallic"].default_value = 0.8 if name == "Iron" else 0.0
    if name in ("WindowGlow", "FlameBowl"):
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (1.0, 0.6, 0.2, 1); break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 3.0
    return m


def chalet():
    b = B(11)
    W, D = 8.0, 6.4  # width (X), depth (Y)
    b.box(V((0, 0, 0.4)), (W + 0.3, D + 0.3, 1.8), STONE, bevel=0.06, shade=0.25)  # stone base (sunk)
    b.box(V((0, 0, 2.55)), (W, D, 2.5), TIMBER, shade=0.18)
    for z in (1.45, 2.1, 2.75, 3.4):  # log courses
        b.box(V((0, 0, z)), (W + 0.12, D + 0.12, 0.09), TIMBER_D, shade=0.2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(V((sx * W / 2, sy * D / 2, 2.55)), (0.28, 0.28, 2.6), TIMBER_D)
    # gable roof: ridge along X, generous overhang, thick snow on top
    hw, ridge, eave, ov = D / 2 + 0.9, 5.9, 3.7, 0.7
    for sy in (-1, 1):
        x0, x1 = -W / 2 - ov, W / 2 + ov
        a = [V((x0, 0, ridge)), V((x1, 0, ridge)), V((x1, sy * hw, eave)), V((x0, sy * hw, eave))]
        n = (a[1] - a[0]).cross(a[3] - a[0]).normalized()
        if n.z < 0: n = -n
        b.quad([p - n * 0.02 for p in a], TIMBER_D, shade=0.15)
        b.quad([p - n * 0.2 for p in reversed(a)], TIMBER_D, shade=0.15)
        # snow slab, slightly smaller, with a soft rounded lip
        s = [V((x0 + 0.05, 0, ridge)), V((x1 - 0.05, 0, ridge)), V((x1 - 0.05, sy * (hw - 0.05), eave)), V((x0 + 0.05, sy * (hw - 0.05), eave))]
        top = [p + n * 0.42 for p in s]
        top[2] = top[2] + V((0, -sy * 0.18, -0.06)); top[3] = top[3] + V((0, -sy * 0.18, -0.06))
        f = b.quad(top, SNOW, "Snow"); f.smooth = True
        b.quad([s[3], s[2], top[2], top[3]], SNOW_D, "Snow")
        b.quad([s[0], s[3], top[3], top[0]], SNOW_D, "Snow"); b.quad([s[2], s[1], top[1], top[2]], SNOW_D, "Snow")
    for sx in (-1, 1):  # gable ends
        x = sx * W / 2
        b.quad([V((x, -D / 2, 3.8)), V((x, D / 2, 3.8)), V((x, 0, ridge - 0.1))], TIMBER, shade=0.1)
        b.quad([V((x + sx * 0.02, -0.5, 4.2)), V((x + sx * 0.02, 0.5, 4.2)), V((x + sx * 0.02, 0.5, 4.9)), V((x + sx * 0.02, -0.5, 4.9))], (1.0, 0.72, 0.36), "WindowGlow")
    # windows with frames and shutters, door, on the front (-Y) and back
    for sy in (-1, 1):
        y = sy * (D / 2 + 0.03)
        for x in ((-2.6, 0.2, 2.6) if sy < 0 else (-2.4, 2.4)):
            if sy < 0 and abs(x - 0.2) < 0.01:
                b.box(V((x, y, 1.95)), (1.1, 0.12, 1.9), TIMBER_D); b.box(V((x, y - 0.4 * 1, 1.02)), (1.6, 0.9, 0.16), STONE_D)
                continue
            b.quad([V((x - 0.5, y, 2.1)), V((x + 0.5, y, 2.1)), V((x + 0.5, y, 3.2)), V((x - 0.5, y, 3.2))], (1.0, 0.72, 0.36), "WindowGlow")
            b.box(V((x, y, 2.65)), (0.07, 0.06, 1.1), TIMBER_D); b.box(V((x, y, 2.65)), (1.0, 0.06, 0.07), TIMBER_D)
            b.box(V((x, y + sy * 0.02, 2.05)), (1.25, 0.2, 0.09), TIMBER_D); b.box(V((x, y + sy * 0.1, 2.14)), (1.2, 0.22, 0.1), SNOW, "Snow", shade=0)
            for s2 in (-1, 1):
                b.box(V((x + s2 * 0.78, y, 2.65)), (0.5, 0.07, 1.15), SHUTTER, shade=0.2)
    # balcony on the front, chimney, woodpile, snow drift at the base
    b.box(V((2.2, -D / 2 - 0.55, 2.0)), (3.4, 1.1, 0.12), TIMBER_D); b.box(V((2.2, -D / 2 - 1.05, 2.5)), (3.4, 0.08, 0.1), TIMBER_D)
    for i in range(8):
        b.box(V((0.6 + i * 0.46, -D / 2 - 1.05, 2.25)), (0.07, 0.06, 0.5), TIMBER)
    b.box(V((2.2, -D / 2 - 1.0, 2.6)), (3.4, 0.3, 0.14), SNOW, "Snow", shade=0)
    b.box(V((-2.0, 1.0, 5.6)), (0.9, 0.9, 2.2), STONE, bevel=0.05, shade=0.25); b.box(V((-2.0, 1.0, 6.8)), (1.05, 1.05, 0.28), SNOW, "Snow", bevel=0.08, shade=0, smooth=True)
    for i in range(5):
        for j in range(3 - (i % 2)):
            v = b.cyl(V((-W / 2 - 0.45, -1.5 + i * 0.3 + (j % 2) * 0.02, 1.35 + j * 0.27)), 0.13, 0.9, 6, TIMBER, shade=0.3)
            bmesh.ops.rotate(b.bm, verts=v, cent=V((-W / 2 - 0.45, -1.5 + i * 0.3, 1.35 + j * 0.27)), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    for k in range(7):
        a = k / 7 * 6.283
        b.blob(V((math.cos(a) * (W / 2 + 0.5), math.sin(a) * (D / 2 + 0.5), 1.15)), (1.8, 1.6, 0.5), SNOW_D, "Snow", sub=1, rough=0.25, shade=0.05, col_top=SNOW)
    return b.finish("chalet", V((30, 0, -1.2)))


def brazier():
    b = B(5)
    for k in range(10):  # ring of plinth stones
        a = k / 10 * 6.283
        b.box(V((math.cos(a) * 1.25, math.sin(a) * 1.25, 0.3)), (0.85, 0.6, 0.75), STONE if k % 2 else STONE_D, rot=a + math.pi / 2, bevel=0.07, shade=0.25)
        b.blob(V((math.cos(a) * 1.25, math.sin(a) * 1.25, 0.72)), (0.42, 0.3, 0.09), SNOW, "Snow", sub=1, rough=0.2, shade=0)
    b.cyl(V((0, 0, 0.35)), 1.1, 0.7, 10, STONE_D, shade=0.2, smooth=False)
    for k in range(3):  # iron legs
        a = k / 3 * 6.283 + 0.5
        b.box(V((math.cos(a) * 0.55, math.sin(a) * 0.55, 1.0)), (0.09, 0.09, 0.8), IRON, "Iron", rot=a)
    b.cyl(V((0, 0, 1.55)), 0.45, 0.5, 14, IRON, "Iron", r2=1.0, caps=False)  # bowl
    b.cyl(V((0, 0, 1.79)), 1.03, 0.05, 14, IRON, "Iron", caps=True)
    b.cyl(V((0, 0, 1.83)), 0.9, 0.02, 14, (1.0, 0.5, 0.15), "FlameBowl")
    for k in range(6):  # logs stacked as a cone
        a = k / 6 * 6.283
        c = V((math.cos(a) * 0.3, math.sin(a) * 0.3, 2.15))
        v = b.cyl(c, 0.09, 1.0, 6, TIMBER, shade=0.3)
        bmesh.ops.rotate(b.bm, verts=v, cent=c, matrix=Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(0.5, 3, "Y"))
    return b.finish("brazier", V((45, 0, 0)))


def shrine():
    b = B(9)
    rng = b.rng
    for layer, (r, n, z) in enumerate(((1.25, 8, 0.25), (0.95, 7, 0.75), (0.65, 5, 1.2))):
        for k in range(n):
            a = k / n * 6.283 + layer * 0.4
            b.blob(V((math.cos(a) * r, math.sin(a) * r, z)), (0.5 + rng.random() * 0.15, 0.42, 0.3), STONE if (k + layer) % 2 else STONE_D, sub=1, rough=0.3, col_top=SNOW if layer < 2 else None)
        b.cyl(V((0, 0, z)), r * 0.85, 0.5, 8, STONE_D, shade=0.2, smooth=False)
    b.cyl(V((0, 0, 1.62)), 0.36, 0.34, 10, STONE, r2=0.62, shade=0.15, smooth=False)  # stone bowl
    b.cyl(V((0, 0, 1.78)), 0.5, 0.02, 10, (1.0, 0.5, 0.15), "FlameBowl")
    # two leaning poles and a line of flags between them
    tops = []
    for sx in (-1, 1):
        base, top = V((sx * 1.9, 0.2, 0.0)), V((sx * 2.3, 0.1, 3.3))
        mid = (base + top) / 2
        v = b.cyl(mid, 0.05, (top - base).length, 6, TIMBER_D, r2=0.035)
        bmesh.ops.rotate(b.bm, verts=v, cent=mid, matrix=(top - base).to_track_quat("Z", "Y").to_matrix())
        b.blob(base + V((0, 0, 0.15)), (0.45, 0.4, 0.28), STONE_D, sub=1, rough=0.3, col_top=SNOW)
        tops.append(top)
    N = 11
    for i in range(N):
        t0, t1 = (i + 0.12) / N, (i + 0.88) / N
        sag = lambda t: tops[0].lerp(tops[1], t) + V((0, 0, -1.25 * 4 * t * (1 - t)))
        p0, p1 = sag(t0), sag(t1)
        col = FLAGS[i % len(FLAGS)]
        b.quad([p0, p1, p1 + V((0, 0.03, -0.42)), p0 + V((0, -0.03, -0.42))], col, shade=0.15)
        b.quad([p0 + V((0, -0.03, -0.42)), p1 + V((0, 0.03, -0.42)), p1, p0], col, shade=0.15)
    return b.finish("shrine", V((55, 0, 0)))


def export(ob):
    path = os.path.join(REPO, "public", "models", ob.name + ".glb")
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    wanted = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_normals=True,
                  export_materials="EXPORT", export_vertex_color="MATERIAL", export_all_vertex_colors=False, export_cameras=False,
                  export_lights=False, export_animations=False, export_skins=False)
    kw = {k: v for k, v in wanted.items() if k in props and not (props[k].type == "ENUM" and props[k].enum_items and v not in [e.identifier for e in props[k].enum_items])}
    keep = ob.location.copy(); ob.location = (0, 0, 0)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(**kw)
    ob.location = keep
    print("exported", ob.name, os.path.getsize(path))


OBJS = [chalet(), brazier(), shrine()]
if os.environ.get("LANTERN_EXPORT", "1") == "1":
    for o in OBJS:
        export(o)
