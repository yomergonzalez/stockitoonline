"""Utilidades de modelado (Blender como módulo). Unidades: 1 = 10 cm. x derecha, -y frente, z arriba."""
import bpy, bmesh, math
from mathutils import Vector
pi = math.pi

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def lin(h):
    h = h.lstrip("#"); f = lambda c: c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4
    return tuple(f(int(h[i:i+2], 16)/255) for i in (0, 2, 4)) + (1,)
_m = {}
def mat(name, col, rough=.3, metal=0, coat=0, trans=0, alpha=1, ior=1.45):
    k = (name, col, rough, metal, coat, trans, alpha)
    m = bpy.data.materials.get(repr(k))
    if m: return m
    m = bpy.data.materials.new(repr(k)); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"].inputs
    b["Base Color"].default_value = lin(col); b["Roughness"].default_value = rough; b["Metallic"].default_value = metal
    b["Coat Weight"].default_value = coat; b["Coat Roughness"].default_value = .08
    b["Transmission Weight"].default_value = trans; b["Alpha"].default_value = alpha; b["IOR"].default_value = ior
    return m
def gloss(c): return mat("gloss", c, .22, 0, .8)
def matte(c): return mat("matte", c, .42, 0, .15)
BLK = lambda: mat("blk", "#0c0c0d", .2, 0, .8)
BLKM = lambda: mat("blkm", "#121213", .38, 0, .2)
DARK = lambda: mat("dark", "#050506", .5)
CHROME = lambda: mat("chrome", "#f1f2f4", .2, 1)
STEEL = lambda: mat("steel", "#b9bbbe", .32, 1)
def _glass(name, tint, a):
    """cristal: transparente con un velo de color y reflejos de fresnel"""
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N = t.nodes; L = t.links; N.clear()
    tr, df, gl, fr, m1, m2, o = (N.new("ShaderNode"+x) for x in ("BsdfTransparent", "BsdfDiffuse", "BsdfGlossy", "Fresnel", "MixShader", "MixShader", "OutputMaterial"))
    df.inputs[0].default_value = lin(tint); gl.inputs["Roughness"].default_value = .05; fr.inputs[0].default_value = 1.35; m1.inputs[0].default_value = a
    L.new(tr.outputs[0], m1.inputs[1]); L.new(df.outputs[0], m1.inputs[2]); L.new(fr.outputs[0], m2.inputs[0])
    L.new(m1.outputs[0], m2.inputs[1]); L.new(gl.outputs[0], m2.inputs[2]); L.new(m2.outputs[0], o.inputs[0]); return m
CUPG = lambda: _glass("cupg", "#cfd8dc", .015)
CARAFE = lambda: _glass("caraf", "#c9d3d8", .07)
GLASS = lambda: _glass("glass", "#aebac0", .20)
WATER = lambda: _glass("water", "#b9c9d1", .28)
MILK = lambda: mat("milk", "#f6f3ee", .35)

def _finish(me, name, m, bevel=0, seg=4, angle=35):
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"
        b.angle_limit = math.radians(angle); b.harden_normals = True; b.use_clamp_overlap = True
    else:
        for e in me.edges: pass
        me.set_sharp_from_angle(angle=math.radians(40))
    return o
def prism(pts, axis, lo, hi, m, bevel=.03, seg=4, name="p", scale_hi=1.0, centre=None):
    """Extruye un polígono 2D. axis 'y': pts=(x,z); 'z': pts=(x,y); 'x': pts=(y,z)."""
    P = {"y": lambda a, b, t: (a, t, b), "z": lambda a, b, t: (a, b, t), "x": lambda a, b, t: (t, a, b)}[axis]
    bm = bmesh.new(); c = centre or (sum(p[0] for p in pts)/len(pts), sum(p[1] for p in pts)/len(pts))
    A = [bm.verts.new(P(a, b, lo)) for a, b in pts]
    B = [bm.verts.new(P(c[0]+(a-c[0])*scale_hi, c[1]+(b-c[1])*scale_hi, hi)) for a, b in pts]
    bm.faces.new(A); bm.faces.new(B[::-1]); n = len(pts)
    for i in range(n): bm.faces.new((A[i], B[i], B[(i+1) % n], A[(i+1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return _finish(me, name, m, bevel, seg)
def arc(cx, cy, r, a0, a1, n=24, ry=None):
    ry = r if ry is None else ry
    return [(cx+r*math.cos(math.radians(a0+(a1-a0)*i/n)), cy+ry*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def rrect(x0, y0, x1, y1, r):
    """radios: (abajo-izq, abajo-der, arriba-der, arriba-izq)"""
    if not isinstance(r, (tuple, list)): r = (r,)*4
    out = []
    for (cx, cy, a), q in zip((((x0, y0, 180)), ((x1, y0, 270)), ((x1, y1, 0)), ((x0, y1, 90))), r):
        if q <= 0: out.append((cx, cy)); continue
        sx = cx+q if cx == x0 else cx-q; sy = cy+q if cy == y0 else cy-q
        out += arc(sx, sy, q, a, a+90, 14)
    return out
def arch(w, z0, z1, cx=0, ry=None):
    r = w/2; ry = ry or r
    return [(cx-r, z0), (cx+r, z0)] + arc(cx, z1-ry, r, 0, 180, 40, ry)
def bullet(w, yf, yb, cx=0, ry=None, rb=.08):
    """planta con el frente redondeado (hacia -y)"""
    r = w/2; ry = ry or r
    return arc(cx, yf+ry, r, 180, 360, 48, ry) + arc(cx+r-rb, yb-rb, rb, 0, 90, 8) + arc(cx-r+rb, yb-rb, rb, 90, 180, 8)
def circle(cx, cy, r, n=64): return arc(cx, cy, r, 0, 360, n)[:-1]
def box(x0, x1, y0, y1, z0, z1, m, bevel=.04, seg=4):
    return prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], "z", z0, z1, m, bevel, seg)
def cyl(cx, cy, r, z0, z1, m, bevel=.03, r2=None):
    return prism(circle(cx, cy, r), "z", z0, z1, m, bevel, scale_hi=(r2/r if r2 else 1), centre=(cx, cy))
def disc_y(cx, cz, r, y0, y1, m, bevel=.03, r2=None):
    """disco mirando al frente; y0 = cara delantera"""
    return prism(circle(cx, cz, r), "y", y1, y0, m, bevel, scale_hi=(r2/r if r2 else 1), centre=(cx, cz))
def tube(pts, r, m, cyclic=False, flat=None):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; s = cu.splines.new("POLY"); s.points.add(len(pts)-1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    s.use_cyclic_u = cyclic
    if flat:
        prof = bpy.data.curves.new("pf", "CURVE"); prof.dimensions = "2D"; ps = prof.splines.new("POLY")
        P = rrect(-flat[0]/2, -flat[1]/2, flat[0]/2, flat[1]/2, min(flat)*.45); ps.points.add(len(P)-1)
        for p, q in zip(ps.points, P): p.co = (q[0], q[1], 0, 1)
        ps.use_cyclic_u = True; po = bpy.data.objects.new("pf", prof); bpy.context.collection.objects.link(po); po.hide_render = True
        cu.bevel_mode = "OBJECT"; cu.bevel_object = po
    else: cu.bevel_depth = r; cu.bevel_resolution = 6
    cu.use_fill_caps = True; cu.twist_mode = "Z_UP"
    o = bpy.data.objects.new("t", cu); bpy.context.collection.objects.link(o); cu.materials.append(m)
    for s in cu.splines: s.use_smooth = True
    return o
def lathe(cx, cy, prof, m, n=64):
    bm = bmesh.new(); rings = [[bm.verts.new((cx+r*math.cos(2*pi*i/n), cy+r*math.sin(2*pi*i/n), z)) for i in range(n)] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("l"); bm.to_mesh(me); bm.free(); return _finish(me, "l", m)
def cut(o, tool):
    b = o.modifiers.new("c", "BOOLEAN"); b.object = tool; b.operation = "DIFFERENCE"; b.solver = "EXACT"
    o.modifiers.move(len(o.modifiers)-1, 0); tool.hide_render = True; tool.hide_viewport = False
    return o

def cup(cx, cy, z, r=.3, h=.55, kind="espresso", handle=1):
    """vaso de cristal con café: borde claro, crema y café"""
    if kind == "espresso":
        cof, cre = mat("cof", "#3a1507", .35), mat("cre", "#d2923f", .6)
        lathe(cx, cy, [(r*.80, z+.03), (r*.86, z+h*.52)], cof); lathe(cx, cy, [(r*.86, z+h*.52), (r*.9, z+h*.75)], cre)
    else:
        lathe(cx, cy, [(r*.78, z+.03), (r*.82, z+h*.22)], mat("l1", "#efdcc4", .4))
        lathe(cx, cy, [(r*.82, z+h*.22), (r*.9, z+h*.66)], mat("l2", "#b97a42", .4)); lathe(cx, cy, [(r*.9, z+h*.66), (r*.94, z+h*.97)], MILK())
    lathe(cx, cy, [(r*.84, z), (r*.92, z+h*.55), (r, z+h)], CUPG())
    tube([(cx+r*math.cos(2*pi*i/48), cy+r*math.sin(2*pi*i/48), z+h) for i in range(48)], .012, mat("rim", "#f4f7f8", .1, 0, 0, 0, .8), True)
    if handle:
        tube([(cx+handle*(r*.92+.17*math.sin(pi*i/16)), cy, z+h*(.22+.56*i/16)) for i in range(17)], .028, mat("rim", "#e6ecee", .08, 0, 0, 0, .6))

def tank(x0, x1, y0, y1, z0, z1, lid=None, r=.08):
    prism(rrect(x0, y0, x1, y1, r), "z", z0, z1, GLASS(), .02)
    prism(rrect(x0+.03, y0+.03, x1-.03, y1-.03, r*.8), "z", z0+.03, z0+(z1-z0)*.72, WATER(), .01)
    prism(rrect(x0-.01, y0-.01, x1+.01, y1+.01, r), "z", z1-.02, z1+.07, lid or BLK(), .025)

def render(path, yaw=34, pitch=17, res=512, samples=48, pad=1.06):
    sc = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in sc.objects:
        if o.hide_render or o.type not in ("MESH", "CURVE"): continue
        e = o.evaluated_get(dg); me = e.to_mesh(); pts += [o.matrix_world @ v.co for v in me.vertices]; e.to_mesh_clear()
    lo = [min(p[i] for p in pts) for i in range(3)]; hi = [max(p[i] for p in pts) for i in range(3)]
    c = Vector([(a+b)/2 for a, b in zip(lo, hi)])
    y, p = math.radians(yaw), math.radians(pitch)
    d = Vector((math.sin(y)*math.cos(p), -math.cos(y)*math.cos(p), math.sin(p))); dist = 13
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    q = (-d).to_track_quat("-Z", "Y"); cam.rotation_euler = q.to_euler(); R, U = q @ Vector((1, 0, 0)), q @ Vector((0, 1, 0))
    for _ in range(4):   # encuadre: centra y ajusta con perspectiva
        pos = c+d*dist; S = [((v-pos).dot(R)/-(v-pos).dot(d), (v-pos).dot(U)/-(v-pos).dot(d)) for v in pts]
        x0, x1 = min(s[0] for s in S), max(s[0] for s in S); y0, y1 = min(s[1] for s in S), max(s[1] for s in S)
        c = c + R*((x0+x1)/2*dist) + U*((y0+y1)/2*dist)
    cam.location = c+d*dist; cam.data.angle = 2*math.atan(max(x1-x0, y1-y0)/2*pad)
    def area(loc, size, e, tgt=None, col=(1, 1, 1)):
        l = bpy.data.lights.new("a", "AREA"); l.size = size[0]; l.shape = "RECTANGLE"; l.size_y = size[1]; l.energy = e; l.color = col
        o = bpy.data.objects.new("a", l); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = ((tgt or Vector((0, 0, 1.2)))-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    area((-3.6, -4.6, 4.6), (1.5, 4), 170); area((5.2, -1.6, 3.6), (1.6, 4.4), 95); area((0, 1, 6.5), (3, 4), 120); area((0, -7, 1.6), (3, 1), 14)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; t = w.node_tree
    bg = t.nodes["Background"]; bg.inputs[0].default_value = (.95, .96, 1, 1)
    lp = t.nodes.new("ShaderNodeLightPath"); mr = t.nodes.new("ShaderNodeMapRange")   # reflejos oscuros, relleno claro
    mr.inputs[3].default_value = .42; mr.inputs[4].default_value = .10
    t.links.new(lp.outputs["Is Glossy Ray"], mr.inputs[0]); t.links.new(mr.outputs[0], bg.inputs[1])
    sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 16
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = res
    sc.view_settings.view_transform = "Standard"; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
