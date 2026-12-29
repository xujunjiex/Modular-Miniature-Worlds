"""
zones/10_west_dam_river/design/blender_build_dam_refined.py
============================================================
Headless Blender 5.3.1 builder for the refined Stage-5-grade Showa Concrete Gravity Dam
of Zone 10 (`10_west_dam_river`), Scope A (Dam + Crane + Abutments + Granite Cliffs +
Powerhouse Empty Concrete Terrace Pad), T2 Moderate Weathering.

Strict frozen waterfall interface coordinates (zero conflict with parallel waterfall agent):
  - Dam body: x ∈ [-33.60, -30.80], z ∈ [-34.70, -18.50], crestY = 3.65, botY = -4.40
  - Twin gates: z = -28.60, -26.00 (clear width = 1.85m, spillway lip <= y=2.45 tucked behind x=-30.84, y=2.46)
  - 3 cutwater piers: z = -29.76, -27.30, -24.84 extending to x = -28.65 (yMax = 0.72)
  - Powerhouse terrace: x ∈ [-30.40, -24.80], z ∈ [-22.60, -18.80], y = -0.35
    * Tailrace outfall portal centered at x = -28.25, z = -22.60 (iron grate recessed to z = -22.40!)
  - North apron: x ∈ [-30.80, -22.20], z ∈ [-34.65, -31.10], y = -0.25

Outputs:
  - zone10_dam_refined.glb           (archival Blender export)
  - zone10_dam_refined_payload.json  (6 J2 quantized slots: <= 6 DC, <= 12k tris)
  - zone10_dam_blender_check.png     (headless Workbench close-up verification render)
"""
import base64
import json
import math
import os
import struct
import numpy as np
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

WORK_DIR = r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\10_west_dam_river\design"
TERRAIN_PAYLOAD = os.path.join(WORK_DIR, "zone10_blender_payload.json")
OUT_GLB = os.path.join(WORK_DIR, "zone10_dam_refined.glb")
OUT_PAYLOAD = os.path.join(WORK_DIR, "zone10_dam_refined_payload.json")
OUT_PNG = os.path.join(WORK_DIR, "zone10_dam_blender_check.png")

# World bounds & frozen hydraulic constants (Three.js Y-up)
BX0, BX1 = -41.25, -19.25
BZ0, BZ1 = -34.75, -7.25
BOT_Y = -4.40

DAM_X0, DAM_X1 = -33.60, -30.80
DAM_ZN, DAM_ZS = -34.70, -18.50
CREST_Y = 3.65
DECK_TOP_Y = 3.82
GATES_Z = [-28.60, -26.00]
GATE_W = 1.85
HALF_GW = GATE_W * 0.5  # 0.925

PH_X0, PH_X1 = -30.40, -24.80
PH_Z0, PH_Z1 = -22.60, -18.80
PH_Y = -0.35
TAIL_X = (PH_X0 + PH_X1) * 0.5 - 0.65  # -28.25

NA_X0, NA_X1 = -30.80, -22.20
NA_Z0, NA_Z1 = -34.65, -31.10
NA_Y = -0.25


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def mix(a, b, t):
    return a * (1.0 - t) + b * t


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0) if abs(e1 - e0) > 1e-8 else 0.0, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def t2b(tx, ty, tz):
    return Vector((tx, -tz, ty))


def b2t(bx, by, bz):
    return (bx, bz, -by)


def srgb_u8_to_linear(u):
    c = clamp(u / 255.0, 0.0, 1.0)
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb_u8(c):
    c = clamp(c, 0.0, 1.0)
    s = c * 12.92 if c <= 0.0031308 else 1.055 * (c ** (1.0 / 2.4)) - 0.055
    return int(round(clamp(s, 0.0, 1.0) * 255.0))


def hex_lin(r8, g8, b8):
    return (srgb_u8_to_linear(r8), srgb_u8_to_linear(g8), srgb_u8_to_linear(b8))


def h2(ix, iz):
    n = ((ix * 374761393) ^ (iz * 668265263)) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 4294967295.0


def vnoise(x, z):
    ix, iz = math.floor(x), math.floor(z)
    fx, fz = x - ix, z - iz
    ux, uz = fx * fx * (3.0 - 2.0 * fx), fz * fz * (3.0 - 2.0 * fz)
    a, b = h2(ix, iz), h2(ix + 1, iz)
    c, d = h2(ix, iz + 1), h2(ix + 1, iz + 1)
    return mix(mix(a, b, ux), mix(c, d, ux), uz)


def fbm(x, z, octs=3):
    s, amp, freq, norm = 0.0, 0.5, 1.0, 0.0
    px, pz = x, z
    for _ in range(octs):
        s += amp * (vnoise(px * freq, pz * freq) * 2.0 - 1.0)
        norm += amp
        amp *= 0.5
        freq *= 2.07
        px, pz = px * 0.80 - pz * 0.60 + 13.7, px * 0.60 + pz * 0.80 - 7.3
    return s / norm


# Load live terrain heightfield so wing walls & granite cliffs root deeply into real ground
def load_terrain_sampler():
    tp = json.load(open(TERRAIN_PAYLOAD, "r", encoding="utf-8"))
    hg = tp["hGrid"]
    nx, nz = hg["nx"], hg["nz"]
    hmin, hmax = hg["hMin"], hg["hMax"]
    raw = base64.b64decode(hg["b64"])
    arr = np.frombuffer(raw, dtype=np.uint16).astype(np.float32) / 65535.0
    arr = hmin + arr * (hmax - hmin)

    def sample(x, z):
        fx = clamp((x - BX0) / (BX1 - BX0), 0.0, 1.0) * nx
        fz = clamp((z - BZ0) / (BZ1 - BZ0), 0.0, 1.0) * nz
        ix0 = min(nx - 1, int(fx))
        iz0 = min(nz - 1, int(fz))
        tx, tz = fx - ix0, fz - iz0
        s = nx + 1
        r0, r1 = iz0 * s + ix0, (iz0 + 1) * s + ix0
        return float(mix(mix(arr[r0], arr[r0 + 1], tx), mix(arr[r1], arr[r1 + 1], tx), tz))

    return sample


sample_terrain = load_terrain_sampler()


# ---------------------------------------------------------------------------
# Lightweight bmesh Slot Builder (Three.js Y-up coords passed directly!)
# ---------------------------------------------------------------------------
class SlotBuilder:
    def __init__(self, name, color_fn, uv_scale=0.68, bevel_width=0.0):
        self.name = name
        self.bm = bmesh.new()
        self.color_fn = color_fn
        self.uv_scale = uv_scale
        self.bevel_width = bevel_width

    def _add_xform(self, tx, ty, tz, rx=0.0, ry=0.0, rz=0.0):
        # Build rotation in Three.js Y-up, convert vertices via t2b
        e = Euler((rx, ry, rz), "YXZ")
        return e.to_matrix().to_4x4(), Vector((tx, ty, tz))

    def box(self, tx, ty, tz, w, h, d, rx=0.0, ry=0.0, rz=0.0, bev=0.0, segs=1):
        mat_rot, off = self._add_xform(tx, ty, tz, rx, ry, rz)
        # Create in local Three.js axes, rotate, translate, convert to Blender Z-up
        hw, hh, hd = w * 0.5, h * 0.5, d * 0.5
        corners = [
            Vector((-hw, -hh, -hd)), Vector((hw, -hh, -hd)),
            Vector((hw, hh, -hd)), Vector((-hw, hh, -hd)),
            Vector((-hw, -hh, hd)), Vector((hw, -hh, hd)),
            Vector((hw, hh, hd)), Vector((-hw, hh, hd)),
        ]
        vs = []
        for c in corners:
            p = (mat_rot @ c) + off
            vs.append(self.bm.verts.new(t2b(p.x, p.y, p.z)))
        faces = [
            (vs[0], vs[3], vs[2], vs[1]),
            (vs[4], vs[5], vs[6], vs[7]),
            (vs[0], vs[1], vs[5], vs[4]),
            (vs[2], vs[3], vs[7], vs[6]),
            (vs[0], vs[4], vs[7], vs[3]),
            (vs[1], vs[2], vs[6], vs[5]),
        ]
        fs = [self.bm.faces.new(fv) for fv in faces]
        bmesh.ops.recalc_face_normals(self.bm, faces=fs)
        if bev > 0.0:
            edges = list({e for f in fs for e in f.edges})
            bmesh.ops.bevel(self.bm, geom=edges, offset=bev, segments=segs, affect="EDGES", clamp_overlap=True)
        return fs

    def extrude_xy_along_z(self, pts_xy, z0, z1):
        """Extrude a 2D polygon defined in Three.js (x, y) from z0 to z1."""
        ring0 = [self.bm.verts.new(t2b(x, y, z0)) for (x, y) in pts_xy]
        ring1 = [self.bm.verts.new(t2b(x, y, z1)) for (x, y) in pts_xy]
        n = len(pts_xy)
        fs = [
            self.bm.faces.new(ring0),
            self.bm.faces.new(list(reversed(ring1))),
        ]
        for i in range(n):
            j = (i + 1) % n
            fs.append(self.bm.faces.new((ring0[i], ring1[i], ring1[j], ring0[j])))
        bmesh.ops.recalc_face_normals(self.bm, faces=fs)
        return fs

    def extrude_xz_along_y(self, pts_xz, y0, y1):
        """Extrude a 2D horizontal polygon defined in Three.js (x, z) from y0 to y1."""
        ring0 = [self.bm.verts.new(t2b(x, y0, z)) for (x, z) in pts_xz]
        ring1 = [self.bm.verts.new(t2b(x, y1, z)) for (x, z) in pts_xz]
        n = len(pts_xz)
        fs = [
            self.bm.faces.new(list(reversed(ring0))),
            self.bm.faces.new(ring1),
        ]
        for i in range(n):
            j = (i + 1) % n
            fs.append(self.bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i])))
        bmesh.ops.recalc_face_normals(self.bm, faces=fs)
        return fs

    def cylinder_y(self, tx, y0, y1, tz, r0, r1=None, segs=10):
        if r1 is None:
            r1 = r0
        ring0 = []
        ring1 = []
        for i in range(segs):
            a = (i / segs) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            ring0.append(self.bm.verts.new(t2b(tx + ca * r0, y0, tz + sa * r0)))
            ring1.append(self.bm.verts.new(t2b(tx + ca * r1, y1, tz + sa * r1)))
        fs = [
            self.bm.faces.new(list(reversed(ring0))),
            self.bm.faces.new(ring1),
        ]
        for i in range(segs):
            j = (i + 1) % segs
            fs.append(self.bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i])))
        bmesh.ops.recalc_face_normals(self.bm, faces=fs)
        return fs

    def cylinder_between(self, p0_xyz, p1_xyz, r, segs=8):
        p0 = Vector(p0_xyz)
        p1 = Vector(p1_xyz)
        axis = p1 - p0
        length = axis.length
        if length < 1e-5:
            return []
        d = axis / length
        ref = Vector((0, 1, 0)) if abs(d.y) < 0.92 else Vector((1, 0, 0))
        u = d.cross(ref).normalized()
        v = d.cross(u).normalized()
        ring0, ring1 = [], []
        for i in range(segs):
            a = (i / segs) * math.tau
            off = u * (math.cos(a) * r) + v * (math.sin(a) * r)
            a0 = p0 + off
            a1 = p1 + off
            ring0.append(self.bm.verts.new(t2b(a0.x, a0.y, a0.z)))
            ring1.append(self.bm.verts.new(t2b(a1.x, a1.y, a1.z)))
        fs = [self.bm.faces.new(list(reversed(ring0))), self.bm.faces.new(ring1)]
        for i in range(segs):
            j = (i + 1) % segs
            fs.append(self.bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i])))
        bmesh.ops.recalc_face_normals(self.bm, faces=fs)
        return fs

    def pyramid_cap(self, tx, y0, y1, tz, w, d):
        hw, hd = w * 0.5, d * 0.5
        b0 = self.bm.verts.new(t2b(tx - hw, y0, tz - hd))
        b1 = self.bm.verts.new(t2b(tx + hw, y0, tz - hd))
        b2 = self.bm.verts.new(t2b(tx + hw, y0, tz + hd))
        b3 = self.bm.verts.new(t2b(tx - hw, y0, tz + hd))
        apex = self.bm.verts.new(t2b(tx, y1, tz))
        fs = [
            self.bm.faces.new((b0, b3, b2, b1)),
            self.bm.faces.new((b0, b1, apex)),
            self.bm.faces.new((b1, b2, apex)),
            self.bm.faces.new((b2, b3, apex)),
            self.bm.faces.new((b3, b0, apex)),
        ]
        bmesh.ops.recalc_face_normals(self.bm, faces=fs)
        return fs

    def finalize_object(self):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()

        # Box UV projection in world meters
        if not me.uv_layers:
            me.uv_layers.new(name="UVMap")
        uv_layer = me.uv_layers.active.data
        s = self.uv_scale
        for poly in me.polygons:
            n = poly.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                tx, ty, tz = b2t(co.x, co.y, co.z)
                if az >= ax and az >= ay:
                    uv_layer[li].uv = ((tx - BX0) * s, (tz - BZ0) * s)
                elif ax >= ay:
                    uv_layer[li].uv = ((tz - BZ0) * s, (ty + 4.75) * s)
                else:
                    uv_layer[li].uv = ((tx - BX0) * s, (ty + 4.75) * s)

        # True-linear procedural vertex colors (per-corner for crisp crease AO / strata)
        vcol = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
        for poly in me.polygons:
            pn = poly.normal
            tn = b2t(pn.x, pn.y, pn.z)
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                tx, ty, tz = b2t(co.x, co.y, co.z)
                r, g, b = self.color_fn(tx, ty, tz, tn)
                vcol.data[li].color = (clamp(r, 0.0, 1.0), clamp(g, 0.0, 1.0), clamp(b, 0.0, 1.0), 1.0)

        obj = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(obj)
        return obj


# ---------------------------------------------------------------------------
# True-Linear T2 Moderate Weathering Color Functions
# ---------------------------------------------------------------------------
def col_dam_concrete(x, y, z, n):
    # Sunlit warm cream-grey concrete near crest -> damp olive moss near waterline & gates -> dark toe AO
    base_hi = hex_lin(218, 214, 198)
    base_mid = hex_lin(186, 182, 168)
    moss_dk = hex_lin(96, 112, 84)
    wet_ao = hex_lin(76, 80, 72)

    h_k = smoothstep(-2.4, 3.2, y)
    c = [mix(base_mid[i], base_hi[i], h_k) for i in range(3)]

    # Subtle formwork lift banding (very gentle, realistic Showa concrete pours)
    band = 0.5 + 0.5 * math.sin(y * 3.85 + fbm(x * 0.4, z * 0.4, 2) * 0.4)
    b_mul = 0.94 + 0.08 * band
    c = [v * b_mul for v in c]

    # Broad non-periodic weathering blotches
    n_w = fbm(x * 0.65 + 3.1, z * 0.55 + y * 0.45, 3) * 0.5 + 0.5
    c = [v * (0.90 + 0.14 * n_w) for v in c]

    # Vertical damp streak & moss below spillway gate sills and along river waterline
    near_gate = max(
        1.0 - smoothstep(0.6, 2.2, abs(z - GATES_Z[0])),
        1.0 - smoothstep(0.6, 2.2, abs(z - GATES_Z[1])),
    )
    gate_damp = near_gate * smoothstep(2.9, 1.4, y) * 0.42
    wl_moss = (1.0 - smoothstep(-2.15, -0.45, y)) * smoothstep(-3.8, -2.1, y) * (0.42 + 0.25 * n_w)
    damp_k = clamp(max(gate_damp, wl_moss), 0.0, 0.72)
    c = [mix(c[i], moss_dk[i], damp_k) for i in range(3)]

    # Base toe & deep under-overhang AO
    toe_ao = 1.0 - smoothstep(-4.35, -2.6, y)
    c = [mix(c[i], wet_ao[i], toe_ao * 0.65) for i in range(3)]

    # Slightly brighten top-facing caps/ledges
    if n[1] > 0.65:
        c = [min(1.0, v * 1.06) for v in c]
    return tuple(c)


def col_dam_coping(x, y, z, n):
    hi = hex_lin(232, 228, 214)
    mid = hex_lin(198, 194, 180)
    stain = hex_lin(134, 138, 122)
    nv = fbm(x * 0.8 + 1.7, z * 0.8 - 2.3, 3) * 0.5 + 0.5
    c = [mix(mid[i], hi[i], 0.4 + 0.55 * max(0.0, n[1])) for i in range(3)]
    c = [v * (0.93 + 0.10 * nv) for v in c]
    if nv < 0.35 and n[1] > 0.5:
        c = [mix(c[i], stain[i], (0.35 - nv) * 0.85) for i in range(3)]
    return tuple(c)


def col_gate_iron(x, y, z, n):
    dark = hex_lin(44, 50, 56)
    rust = hex_lin(102, 66, 48)
    nv = fbm(x * 1.4, z * 1.4 + y * 1.2, 3) * 0.5 + 0.5
    k = smoothstep(0.56, 0.88, nv) * 0.55
    return tuple(mix(dark[i], rust[i], k) for i in range(3))


def col_gantry_steel(x, y, z, n):
    slate = hex_lin(68, 78, 86)
    edge = hex_lin(96, 108, 114)
    rust = hex_lin(112, 74, 54)
    nv = fbm(x * 1.2 - 1.1, z * 1.2 + y * 0.9, 3) * 0.5 + 0.5
    c = [mix(slate[i], edge[i], max(0.0, n[1]) * 0.45) for i in range(3)]
    rk = smoothstep(0.62, 0.92, nv) * 0.45
    return tuple(mix(c[i], rust[i], rk) for i in range(3))


def col_rust_iron(x, y, z, n):
    r_dk = hex_lin(88, 52, 36)
    r_hi = hex_lin(142, 86, 56)
    nv = fbm(x * 2.1 + 4.0, z * 2.1 + y * 1.8, 3) * 0.5 + 0.5
    return tuple(mix(r_dk[i], r_hi[i], nv * 0.85) for i in range(3))


def col_cliff_granite(x, y, z, n):
    dk = hex_lin(84, 80, 72)
    mid = hex_lin(126, 120, 108)
    hi = hex_lin(158, 152, 138)
    moss = hex_lin(76, 106, 40)
    nv = fbm(x * 0.85 + 2.4, z * 0.85 + y * 0.65, 3) * 0.5 + 0.5
    if nv < 0.45:
        c = [mix(dk[i], mid[i], nv / 0.45) for i in range(3)]
    else:
        c = [mix(mid[i], hi[i], (nv - 0.45) / 0.55) for i in range(3)]
    # Moss dust on upward-facing granite ledges (authentic satoyama look!)
    if n[1] > 0.52:
        mk = smoothstep(0.52, 0.88, n[1]) * (0.45 + 0.35 * nv)
        c = [mix(c[i], moss[i], clamp(mk, 0.0, 0.82)) for i in range(3)]
    return tuple(c)


# ---------------------------------------------------------------------------
# Build All 6 Dam & Cliff Modules
# ---------------------------------------------------------------------------
def build_all():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    s_conc = SlotBuilder("Zone10_DamConcrete", col_dam_concrete, uv_scale=0.55)
    s_cope = SlotBuilder("Zone10_DamCoping", col_dam_coping, uv_scale=0.68)
    s_gate = SlotBuilder("Zone10_GateIron", col_gate_iron, uv_scale=1.2)
    s_gant = SlotBuilder("Zone10_GantrySteel", col_gantry_steel, uv_scale=1.2)
    s_rust = SlotBuilder("Zone10_RustIron", col_rust_iron, uv_scale=1.4)
    s_rock = SlotBuilder("Zone10_CliffGranite", col_cliff_granite, uv_scale=0.68)

    # =========================================================================
    # 1. GRAVITY DAM MONOLITHS (curved toe fillet + vertical apron + batter)
    # =========================================================================
    dam_profile_xy = [
        (DAM_X0, BOT_Y),
        (DAM_X1 + 1.48, BOT_Y),        # solid flared foundation toe
        (DAM_X1 + 1.38, -3.70),        # lower anti-scour apron lip
        (DAM_X1 + 1.12, -3.05),        # curved toe fillet
        (DAM_X1 + 0.72, -1.65),
        (DAM_X1 + 0.30,  0.55),        # sloped gravity batter
        (DAM_X1 + 0.08,  2.55),
        (DAM_X1 + 0.08,  CREST_Y),     # vertical upper face
        (DAM_X0, CREST_Y),
    ]
    monoliths = [
        (DAM_ZN, GATES_Z[0] - HALF_GW),
        (GATES_Z[0] + HALF_GW, GATES_Z[1] - HALF_GW),
        (GATES_Z[1] + HALF_GW, DAM_ZS),
    ]
    for za, zb in monoliths:
        s_conc.extrude_xy_along_z(dam_profile_xy, za, zb)

    # Subtle construction-joint pilasters on downstream face (never encroaching into gate bays!)
    pilaster_zs = [-33.9, -32.1, -30.5, -24.0, -22.3, -20.5, -19.0]
    for pz in pilaster_zs:
        s_conc.extrude_xy_along_z([
            (DAM_X1 + 0.02, -4.38),
            (DAM_X1 + 1.38, -4.38),
            (DAM_X1 + 0.34,  1.20),
            (DAM_X1 + 0.24,  3.18),
            (DAM_X1 + 0.02,  3.18),
        ], pz - 0.16, pz + 0.16)

    # Cantilevered concrete corbel brackets supporting the downstream walkway deck
    corbel_zs = [-34.2, -32.8, -31.4, -30.0, -27.3, -24.5, -23.1, -21.7, -20.3, -18.9]
    for cz in corbel_zs:
        s_conc.extrude_xy_along_z([
            (DAM_X1 + 0.00, 3.12),
            (DAM_X1 + 0.30, 3.50),
            (DAM_X1 + 0.30, CREST_Y),
            (DAM_X1 + 0.00, CREST_Y),
        ], cz - 0.11, cz + 0.11)

    # =========================================================================
    # 2. SPILLWAY OGEE CHUTES & 3 CUTWATER-NOSE TRAINING PIERS (Waterfall-safe!)
    # =========================================================================
    # Ogee chute profile stays strictly BEHIND waterfall lip (x=-30.84, y=2.46, dir=[1,-0.18,0])!
    ogee_xy = [
        (DAM_X0, BOT_Y),
        (DAM_X1 + 1.48, BOT_Y),
        (DAM_X1 + 1.42, -3.55),
        (DAM_X1 + 1.05, -2.50),
        (DAM_X1 + 0.65, -1.00),
        (DAM_X1 + 0.30,  0.70),
        (DAM_X1 + 0.06,  1.95),
        (DAM_X1 - 0.12,  2.42),   # tucked neatly below/behind lip y=2.46, x=-30.84
        (DAM_X1 - 0.85,  2.42),
        (DAM_X0, 2.40),
    ]
    for gz in GATES_Z:
        s_conc.extrude_xy_along_z(ogee_xy, gz - HALF_GW, gz + HALF_GW)

    # 3 Cutwater-nose training piers flanking the two gates (exact obstacle parity x=-28.95, yMax<=0.75)
    pier_specs = [
        (-29.76, 0.48),   # north outer pier
        (-27.30, 0.75),   # central splitter pier
        (-24.84, 0.48),   # south outer pier
    ]
    for pz, pw in pier_specs:
        r = pw * 0.5
        nose_cx = -28.90
        pts = [(DAM_X1 - 0.10, pz - r), (nose_cx, pz - r)]
        for k in range(1, 6):
            a = -math.pi * 0.5 + (k / 6.0) * math.pi
            pts.append((nose_cx + math.cos(a) * r, pz + math.sin(a) * r))
        pts.append((nose_cx, pz + r))
        pts.append((DAM_X1 - 0.10, pz + r))
        s_conc.extrude_xz_along_y(pts, BOT_Y, 0.60)
        # Beveled coping cap slightly proud of pier body (yMax = 0.72 < obstacle 0.75!)
        rc = r + 0.045
        cpts = [(DAM_X1 - 0.05, pz - rc), (nose_cx, pz - rc)]
        for k in range(1, 6):
            a = -math.pi * 0.5 + (k / 6.0) * math.pi
            cpts.append((nose_cx + math.cos(a) * rc, pz + math.sin(a) * rc))
        cpts.append((nose_cx, pz + rc))
        cpts.append((DAM_X1 - 0.05, pz + rc))
        s_cope.extrude_xz_along_y(cpts, 0.58, 0.72)

    # =========================================================================
    # 3. EMBEDDED SOUTH & NORTH ABUTMENT WING WALLS
    # =========================================================================
    # South wing wall anchoring deep into hillside (z = -18.50 .. -16.80)
    s_conc.box(-32.20, 1.30, -17.65, 2.95, 5.20, 1.85, bev=0.04)
    # Angled abutment cheek wall guiding dirt footpath onto dam walkway
    s_conc.extrude_xy_along_z([
        (-30.90, -0.50), (-30.10, -0.50), (-30.10, 3.60), (-30.72, 4.10), (-30.90, 4.10)
    ], -18.55, -16.95)
    s_cope.box(-30.48, 3.92, -17.75, 0.68, 0.16, 1.65, rz=0.18, bev=0.02)

    # North stepped abutment wing wall embedding cleanly into +3.52m rocky north shoulder
    s_conc.box(-32.20, 1.50, -34.05, 3.05, 4.45, 1.35, bev=0.04)
    s_conc.box(-31.85, 2.95, -33.25, 2.40, 1.65, 1.95, bev=0.04)
    s_cope.box(-31.85, 3.74, -33.25, 2.52, 0.14, 2.08, bev=0.02)

    # =========================================================================
    # 4. CREST WALKWAY DECK, BALUSTRADE PIERS & SOUTH ENTRANCE PILLARS
    # =========================================================================
    dam_len = DAM_ZS - DAM_ZN
    dam_cz = (DAM_ZN + DAM_ZS) * 0.5
    deck_cx = (DAM_X0 + DAM_X1) * 0.5 + 0.04
    deck_w = (DAM_X1 - DAM_X0) + 0.48  # 3.28m cantilevered walkway
    s_cope.box(deck_cx, 3.735, dam_cz, deck_w, 0.17, dam_len + 0.16, bev=0.025)
    # Raised curb plinths on both edges of walkway
    for hx in (DAM_X0 - 0.12, DAM_X1 + 0.22):
        s_cope.box(hx, 3.87, dam_cz, 0.18, 0.12, dam_len + 0.10, bev=0.015)

    # Balustrade concrete piers with pyramid caps along crest walkway
    pier_z_list = [-34.55, -32.60, -30.65, -28.80, -25.80, -23.90, -22.00, -20.15, -18.60]
    for hx in (DAM_X0 - 0.12, DAM_X1 + 0.22):
        for pz in pier_z_list:
            # Skip south end piers (replaced by taller entrance gate pillars below!)
            if abs(pz - (-18.60)) < 0.1:
                continue
            s_cope.box(hx, 4.30, pz, 0.21, 0.80, 0.21, bev=0.02)
            s_cope.pyramid_cap(hx, 4.70, 4.82, pz, 0.25, 0.25)

    # Two taller Showa concrete entrance gate pillars at south dam entrance
    for hx in (-33.68, -30.62):
        s_conc.box(hx, 4.52, -18.58, 0.38, 1.44, 0.38, bev=0.03)
        s_cope.box(hx, 5.26, -18.58, 0.46, 0.10, 0.46, bev=0.018)
        s_cope.pyramid_cap(hx, 5.31, 5.44, -18.58, 0.42, 0.42)

    # =========================================================================
    # 5. TWIN RECESSED STEEL SLUICE GATES & U-CHANNEL GUIDE TRACKS
    # =========================================================================
    for gz in GATES_Z:
        # Left & right vertical steel U-channel guide rails embedded in pier slots
        for sgn in (-1, 1):
            rail_z = gz + sgn * (HALF_GW - 0.04)
            s_gate.box(-31.18, 3.16, rail_z, 0.24, 1.56, 0.09)
            s_gate.box(-31.02, 3.16, rail_z + sgn * -0.02, 0.06, 1.56, 0.14)
        # Main heavy steel sluice gate leaf (raised slightly above lip y=2.48 so water pours under!)
        s_gate.box(-31.18, 3.08, gz, 0.22, 1.18, GATE_W - 0.10)
        # 4 horizontal I-beam stiffening ribs
        for ry in (2.60, 2.92, 3.24, 3.56):
            s_gate.box(-31.04, ry, gz, 0.12, 0.08, GATE_W - 0.10)
        # 3 vertical web stiffener ribs
        for rz_off in (-0.60, 0.0, 0.60):
            s_gate.box(-31.04, 3.08, gz + rz_off, 0.09, 1.14, 0.07)
        # Top lifting clevis brackets (receive vertical rack rods from gantry crane!)
        for rz_off in (-0.52, 0.52):
            s_rust.box(-31.18, 3.72, gz + rz_off, 0.20, 0.16, 0.14)

    # =========================================================================
    # 6. INDUSTRIAL GANTRY CRANE, RAILS, CAGED LADDER, CATWALK & WINCH CANOPY
    # =========================================================================
    rx_w, rx_e = -33.22, -31.06
    # Embedded twin crane rails + bumper end stops
    for rx in (rx_w, rx_e):
        s_gant.box(rx, DECK_TOP_Y + 0.035, -26.85, 0.09, 0.07, 13.8)
        for end_z in (-33.75, -19.95):
            s_rust.box(rx, DECK_TOP_Y + 0.14, end_z, 0.18, 0.22, 0.16)

    cr_z0, cr_z1 = -29.85, -24.75
    cr_cz = (cr_z0 + cr_z1) * 0.5
    cr_base = DECK_TOP_Y + 0.07
    cr_top = cr_base + 2.48
    leg_x_w, leg_x_e = rx_w, rx_e
    cr_cx = (leg_x_w + leg_x_e) * 0.5

    # Wheeled rail bogie trucks on all 4 corners
    for lx in (leg_x_w, leg_x_e):
        for lz in (cr_z0, cr_z1):
            s_gant.box(lx, cr_base + 0.11, lz, 0.22, 0.18, 0.58, bev=0.015)
            # Flanged steel wheels
            for wz in (lz - 0.19, lz + 0.19):
                s_rust.cylinder_between((lx - 0.12, cr_base + 0.09, wz), (lx + 0.12, cr_base + 0.09, wz), 0.09, 8)
            # Flanged I-beam column leg
            s_gant.box(lx, (cr_base + 0.20 + cr_top) * 0.5, lz, 0.16, cr_top - (cr_base + 0.20), 0.16)
            # Flange strips
            s_gant.box(lx - 0.09, (cr_base + 0.20 + cr_top) * 0.5, lz, 0.03, cr_top - (cr_base + 0.20), 0.20)
            s_gant.box(lx + 0.09, (cr_base + 0.20 + cr_top) * 0.5, lz, 0.03, cr_top - (cr_base + 0.20), 0.20)

    # Portal cross-girders & diagonal cross-bracing struts on north & south ends
    for lz in (cr_z0, cr_z1):
        s_gant.box(cr_cx, cr_top, lz, (leg_x_e - leg_x_w) + 0.56, 0.24, 0.20)
        # Diagonal knee braces
        s_gant.cylinder_between((leg_x_w, cr_top - 0.95, lz), (leg_x_w + 0.72, cr_top - 0.05, lz), 0.04, 6)
        s_gant.cylinder_between((leg_x_e, cr_top - 0.95, lz), (leg_x_e - 0.72, cr_top - 0.05, lz), 0.04, 6)

    # Longitudinal twin main girders + side truss diagonals
    for lx in (leg_x_w, leg_x_e):
        s_gant.box(lx, cr_top, cr_cz, 0.20, 0.24, (cr_z1 - cr_z0) + 0.60)
        # Mid-height horizontal tie-bar + gentle X-brace hints on upper half
        s_gant.box(lx, cr_top - 0.72, cr_cz, 0.07, 0.07, cr_z1 - cr_z0)
        s_gant.cylinder_between((lx, cr_top - 0.72, cr_z0 + 0.1), (lx, cr_top - 0.06, cr_z0 + 1.05), 0.035, 6)
        s_gant.cylinder_between((lx, cr_top - 0.72, cr_z1 - 0.1), (lx, cr_top - 0.06, cr_z1 - 1.05), 0.035, 6)

    # Intermediate trolley cross-beams + overhead steel catwalk deck
    for bz in (-28.60, -27.30, -26.00):
        s_gant.box(cr_cx, cr_top - 0.02, bz, (leg_x_e - leg_x_w) + 0.12, 0.18, 0.16)
    s_gant.box(cr_cx, cr_top + 0.14, cr_cz, (leg_x_e - leg_x_w) + 0.36, 0.05, (cr_z1 - cr_z0) + 0.44)
    # Catwalk toe-boards & slender upper safety rail
    for rx in (leg_x_w - 0.14, leg_x_e + 0.14):
        s_gant.box(rx, cr_top + 0.56, cr_cz, 0.04, 0.04, (cr_z1 - cr_z0) + 0.42)
        s_gant.box(rx, cr_top + 0.90, cr_cz, 0.04, 0.04, (cr_z1 - cr_z0) + 0.42)
        for sz in (cr_z0 - 0.15, -28.0, -26.6, cr_z1 + 0.15):
            s_gant.box(rx, cr_top + 0.53, sz, 0.04, 0.78, 0.04)

    # Vertical caged access ladder climbing south-east crane leg
    lad_x = leg_x_e + 0.16
    lad_z = cr_z1
    for sz in (lad_z - 0.18, lad_z + 0.18):
        s_gant.box(lad_x, (cr_base + 0.1 + cr_top + 0.75) * 0.5, sz, 0.035, cr_top + 0.65 - cr_base, 0.035)
    for k in range(11):
        ry = cr_base + 0.30 + k * 0.27
        s_gant.box(lad_x, ry, lad_z, 0.025, 0.025, 0.36)
    # Safety cage hoops on upper ladder
    for hy in (cr_base + 1.55, cr_base + 2.05, cr_base + 2.55):
        s_gant.box(lad_x + 0.20, hy, lad_z, 0.36, 0.03, 0.52)

    # Winch trolley, twin cable drums, gearbox & pitched corrugated rusted rain canopy
    winch_y = cr_top + 0.40
    s_rust.box(cr_cx, winch_y - 0.14, cr_cz, 1.55, 0.12, 2.25)  # trolley bedplate
    for wz in GATES_Z:
        # Cable winch drum aligned right above each gate bay!
        s_rust.cylinder_between((cr_cx - 0.38, winch_y + 0.14, wz), (cr_cx + 0.38, winch_y + 0.14, wz), 0.20, 10)
        # 2 vertical lifting screw/rack rods descending straight into gate top clevis!
        for rz_off in (-0.52, 0.52):
            s_rust.cylinder_between((-31.18, 3.72, wz + rz_off), (-31.18, cr_top + 0.12, wz + rz_off), 0.036, 6)
    # Central reduction gearbox & motor housing
    s_gant.box(cr_cx, winch_y + 0.18, -27.30, 0.72, 0.46, 0.78, bev=0.02)
    s_rust.cylinder_between((cr_cx - 0.58, winch_y + 0.18, -27.30), (cr_cx - 0.34, winch_y + 0.18, -27.30), 0.16, 8)
    # Pitched rusted corrugated rain canopy covering winch assembly
    for side_sgn in (-1, 1):
        s_rust.box(cr_cx + side_sgn * 0.46, winch_y + 0.62, cr_cz, 1.06, 0.05, 3.55, rz=-side_sgn * 0.24)
    for cz in (-28.85, -27.30, -25.75):
        for lx in (cr_cx - 0.72, cr_cx + 0.72):
            s_gant.box(lx, winch_y + 0.25, cz, 0.055, 0.58, 0.055)

    # =========================================================================
    # 7. SLENDER 3-RAIL HANDRAILS & SAGGING ENTRANCE CHAIN
    # =========================================================================
    for hx in (DAM_X0 - 0.12, DAM_X1 + 0.22):
        # 3 slim rails between balustrade piers (y = 4.10, 4.38, 4.68)
        for ry, th in ((4.10, 0.030), (4.38, 0.030), (4.68, 0.044)):
            s_gant.box(hx, ry, dam_cz, th, th, dam_len - 0.10)
        # Intermediate stanchions (slight T2 aged micro-tilt on two posts)
        for idx, z in enumerate((-33.58, -31.62, -29.72, -27.30, -24.85, -22.95, -21.08, -19.38)):
            tilt = 0.026 if idx == 2 else (-0.022 if idx == 6 else 0.0)
            s_gant.box(hx, 4.30, z, 0.042, 0.80, 0.042, rx=tilt)

    # Sagging rusted chain guarding half of south dam entrance (leaves footpath gap)
    chain_pts = [
        (-33.50, 4.48, -18.58),
        (-33.05, 4.26, -18.58),
        (-32.60, 4.14, -18.58),
        (-32.15, 4.20, -18.58),
        (-31.72, 4.38, -18.58),
    ]
    for i in range(len(chain_pts) - 1):
        s_rust.cylinder_between(chain_pts[i], chain_pts[i + 1], 0.024, 6)

    # =========================================================================
    # 8. POWERHOUSE EMPTY CONCRETE TERRACE PAD & NORTH APRON (Zero tailrace clash!)
    # =========================================================================
    pw = PH_X1 - PH_X0
    pd = PH_Z1 - PH_Z0
    pcx = (PH_X0 + PH_X1) * 0.5
    pcz = (PH_Z0 + PH_Z1) * 0.5
    # Solid lower river wall up to y=-0.35 leaving crisp tailrace discharge portal at x=-28.25, z=-22.60!
    cul_half = 0.72
    s_conc.box((PH_X0 + (TAIL_X - cul_half)) * 0.5, (BOT_Y + PH_Y) * 0.5, pcz, (TAIL_X - cul_half) - PH_X0, PH_Y - BOT_Y, pd, bev=0.03)
    s_conc.box(((TAIL_X + cul_half) + PH_X1) * 0.5, (BOT_Y + PH_Y) * 0.5, pcz, PH_X1 - (TAIL_X + cul_half), PH_Y - BOT_Y, pd, bev=0.03)
    # Center section below culvert (-4.40 .. -2.32) and above (-0.98 .. -0.35), plus recessed back wall at z=-22.22
    s_conc.box(TAIL_X, (BOT_Y + -2.32) * 0.5, pcz, cul_half * 2 + 0.04, -2.32 - BOT_Y, pd)
    s_conc.box(TAIL_X, (-0.98 + PH_Y) * 0.5, pcz, cul_half * 2 + 0.04, PH_Y - (-0.98), pd)
    s_conc.box(TAIL_X, (-2.32 + -0.98) * 0.5, pcz + 0.25, cul_half * 2 + 0.04, 1.38, pd - 0.50)
    # Chamfered culvert lintel beam & side jambs facing river
    s_cope.box(TAIL_X, -0.90, PH_Z0 - 0.03, cul_half * 2 + 0.34, 0.16, 0.24, bev=0.02)
    # Recessed dark iron trash-rack bar grate safely INSIDE culvert at z = -22.40 (24cm behind waterfall lip!)
    for gx_off in (-0.50, -0.25, 0.0, 0.25, 0.50):
        s_gate.box(TAIL_X + gx_off, -1.65, -22.40, 0.045, 1.30, 0.05)
    for gy in (-2.05, -1.65, -1.25):
        s_gate.box(TAIL_X, gy, -22.40, 1.38, 0.04, 0.05)

    # Beveled concrete terrace deck slabs (3 neat expansion-joint bays!)
    bay_w = (pw + 0.14) / 3.0
    for bi in range(3):
        bx = PH_X0 - 0.07 + bay_w * (bi + 0.5)
        s_cope.box(bx, PH_Y + 0.075, pcz, bay_w - 0.04, 0.15, pd + 0.14, bev=0.018)
    # Raised coping edge curb along river face & east face
    s_cope.box(pcx, PH_Y + 0.21, PH_Z0 + 0.05, pw + 0.18, 0.14, 0.20, bev=0.018)
    s_cope.box(PH_X1 - 0.05, PH_Y + 0.21, pcz, 0.20, 0.14, pd + 0.14, bev=0.018)
    # Short 3-step concrete service stair on south-east corner connecting terrace to grassy bank
    for si in range(3):
        sy = PH_Y + 0.18 * (si + 0.5)
        s_cope.box(PH_X1 - 0.72, sy, PH_Z1 + 0.18 + si * 0.30, 1.10, 0.18, 0.32, bev=0.015)

    # Terrace perimeter 3-rail steel handrail + vertical inspection ladder + 2 rusted mooring rings
    for ry, th in ((PH_Y + 0.48, 0.03), (PH_Y + 0.76, 0.03), (PH_Y + 1.04, 0.042)):
        s_gant.box(pcx, ry, PH_Z0 + 0.05, pw - 0.10, th, th)
        s_gant.box(PH_X1 - 0.05, ry, pcz, th, th, pd - 0.10)
    for px in (-30.25, -28.90, -27.55, -26.20, -24.85):
        s_gant.box(px, PH_Y + 0.66, PH_Z0 + 0.05, 0.048, 0.80, 0.048)
    for pz in (-21.30, -20.05, -18.88):
        s_gant.box(PH_X1 - 0.05, PH_Y + 0.66, pz, 0.048, 0.80, 0.048)
    # River-wall vertical steel inspection ladder (east side, far from tailrace!)
    for lx in (-25.72, -25.36):
        s_gant.box(lx, -1.55, PH_Z0 - 0.07, 0.032, 2.55, 0.032)
    for k in range(8):
        s_gant.box(-25.54, -2.55 + k * 0.30, PH_Z0 - 0.07, 0.36, 0.025, 0.025)
    # Two rusted cast-iron mooring rings along powerhouse river curb
    for mx in (-29.45, -26.45):
        s_rust.box(mx, PH_Y + 0.10, PH_Z0 - 0.06, 0.14, 0.14, 0.08)
        s_rust.cylinder_between((mx - 0.08, PH_Y - 0.02, PH_Z0 - 0.10), (mx + 0.08, PH_Y - 0.02, PH_Z0 - 0.10), 0.035, 6)

    # North bank sturdy low concrete retaining apron + return wing wall
    nw = NA_X1 - NA_X0
    ncx = (NA_X0 + NA_X1) * 0.5
    s_conc.box(ncx, (BOT_Y + NA_Y) * 0.5, NA_Z1, nw, NA_Y - BOT_Y, 0.68, bev=0.03)
    s_cope.box(ncx, NA_Y + 0.085, NA_Z1, nw + 0.18, 0.17, 0.84, bev=0.02)
    s_conc.box(NA_X1, (BOT_Y + NA_Y) * 0.5, (NA_Z0 + NA_Z1) * 0.5, 0.62, NA_Y - BOT_Y, NA_Z1 - NA_Z0, bev=0.03)
    s_cope.box(NA_X1, NA_Y + 0.085, (NA_Z0 + NA_Z1) * 0.5, 0.78, 0.17, NA_Z1 - NA_Z0 + 0.14, bev=0.02)

    # =========================================================================
    # 9. SCULPTED ANGULAR GRANITE CLIFF LEDGES (Deeply rooted >= 0.5m into ground!)
    # =========================================================================
    def add_granite_prism(tx, tz, w, h, d, ry, seed_val, base_y=None):
        gy = sample_terrain(tx, tz) if base_y is None else base_y
        y0 = max(BOT_Y + 0.05, gy - 0.75)
        y1 = gy + h
        # 6-7 sided faceted angular rock column with slight geological tilt
        n_sides = 6 + (seed_val % 2)
        ring0, ring1 = [], []
        ca_r, sa_r = math.cos(ry), math.sin(ry)
        for i in range(n_sides):
            a = (i / n_sides) * math.tau
            rad_mul = 0.78 + 0.34 * h2(seed_val + i, 11)
            lx = math.cos(a) * w * 0.5 * rad_mul
            lz = math.sin(a) * d * 0.5 * rad_mul
            rx = lx * ca_r - lz * sa_r
            rz = lx * sa_r + lz * ca_r
            # Slight inward batter/stepped cap for sharp anime granite facet silhouette
            taper = 0.66 + 0.24 * h2(seed_val + i, 23)
            y_top_j = y1 + (h2(seed_val + i, 37) - 0.45) * h * 0.38
            ring0.append(s_rock.bm.verts.new(t2b(tx + rx, y0, tz + rz)))
            ring1.append(s_rock.bm.verts.new(t2b(tx + rx * taper, y_top_j, tz + rz * taper)))
        fs = [s_rock.bm.faces.new(list(reversed(ring0))), s_rock.bm.faces.new(ring1)]
        for i in range(n_sides):
            j = (i + 1) % n_sides
            fs.append(s_rock.bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i])))
        bmesh.ops.recalc_face_normals(s_rock.bm, faces=fs)

    # A) Granite cliff retaining ledges directly behind powerhouse terrace (matches View 1 v4 drama!)
    cliff_formations = [
        (-29.7, -18.2, 1.9, 1.85, 1.5, 0.3, 101),
        (-28.1, -18.0, 2.2, 2.25, 1.7, 0.8, 107),
        (-26.4, -18.2, 1.8, 1.65, 1.5, 1.4, 113),
        (-25.0, -18.5, 1.6, 1.15, 1.3, 2.0, 121),
        # South dam abutment rock buttress hugging south wing wall
        (-31.2, -17.6, 1.8, 1.45, 1.5, 0.5, 131),
        # North bank bedded low granite ledges (deeply buried inside north shoulder)
        (-29.4, -32.2, 2.0, 0.58, 1.6, 0.4, 201),
        (-27.2, -32.0, 2.2, 0.65, 1.7, 1.2, 207),
        (-24.8, -31.8, 1.9, 0.54, 1.5, 2.1, 213),
        # Upper reservoir south rocky shore outcrops
        (-35.4, -20.5, 2.1, 0.85, 1.6, 0.7, 301),
        (-37.6, -21.2, 2.4, 0.92, 1.7, 1.5, 307),
        (-39.6, -22.2, 2.0, 0.75, 1.5, 2.3, 313),
    ]
    for (cx, cz, cw, ch, cd, cry, cseed) in cliff_formations:
        add_granite_prism(cx, cz, cw, ch, cd, cry, cseed)

    objs = {
        "damConcrete": s_conc.finalize_object(),
        "damCoping": s_cope.finalize_object(),
        "gateIron": s_gate.finalize_object(),
        "gantrySteel": s_gant.finalize_object(),
        "rustIron": s_rust.finalize_object(),
        "cliffGranite": s_rock.finalize_object(),
    }
    return objs


def pack_mesh_j2(obj):
    me = obj.data
    me.calc_loop_triangles()
    uv_data = me.uv_layers.active.data if me.uv_layers.active else None
    col_attr = me.color_attributes.active_color or (me.color_attributes[0] if len(me.color_attributes) > 0 else None)

    positions, uvs, colors, indices = [], [], [], []
    vmap = {}
    for tri in me.loop_triangles:
        tidx = []
        pn = me.polygons[tri.polygon_index].normal
        # Quantized normal bucket preserves crisp flat edges on concrete/rock without bloating vertex count!
        nq = (int(round(pn.x * 6)), int(round(pn.y * 6)), int(round(pn.z * 6)))
        for li in tri.loops:
            vi = me.loops[li].vertex_index
            co = obj.matrix_world @ me.vertices[vi].co
            tx, ty, tz = b2t(co.x, co.y, co.z)
            u, w = (uv_data[li].uv[0], uv_data[li].uv[1]) if uv_data else (0.0, 0.0)
            cc = col_attr.data[li].color if col_attr else (1.0, 1.0, 1.0, 1.0)
            cr, cg, cb = linear_to_srgb_u8(cc[0]), linear_to_srgb_u8(cc[1]), linear_to_srgb_u8(cc[2])
            key = (
                int(round(tx * 1000)), int(round(ty * 1000)), int(round(tz * 1000)),
                int(round(u * 100)), int(round(w * 100)),
                cr >> 1, cg >> 1, cb >> 1, nq,
            )
            if key not in vmap:
                vmap[key] = len(positions)
                positions.append((tx, ty, tz))
                uvs.append((u, w))
                colors.append((cr, cg, cb))
            tidx.append(vmap[key])
        indices.extend(tidx)

    px = [p[0] for p in positions]; py = [p[1] for p in positions]; pz = [p[2] for p in positions]
    pmin = [min(px), min(py), min(pz)]; pmax = [max(px), max(py), max(pz)]
    pspan = [max(pmax[i] - pmin[i], 1e-5) for i in range(3)]
    us = [u[0] for u in uvs]; ws = [u[1] for u in uvs]
    umin = [min(us), min(ws)]; umax = [max(us), max(ws)]
    uspan = [max(umax[i] - umin[i], 1e-5) for i in range(2)]

    pos_buf = bytearray(len(positions) * 6)
    uv_buf = bytearray(len(positions) * 4)
    col_buf = bytearray(len(colors) * 3)
    for i, (tx, ty, tz) in enumerate(positions):
        struct.pack_into("<HHH", pos_buf, i * 6,
            int(round(clamp((tx - pmin[0]) / pspan[0], 0.0, 1.0) * 65535)),
            int(round(clamp((ty - pmin[1]) / pspan[1], 0.0, 1.0) * 65535)),
            int(round(clamp((tz - pmin[2]) / pspan[2], 0.0, 1.0) * 65535)))
        struct.pack_into("<HH", uv_buf, i * 4,
            int(round(clamp((uvs[i][0] - umin[0]) / uspan[0], 0.0, 1.0) * 65535)),
            int(round(clamp((uvs[i][1] - umin[1]) / uspan[1], 0.0, 1.0) * 65535)))
        col_buf[i * 3] = colors[i][0]
        col_buf[i * 3 + 1] = colors[i][1]
        col_buf[i * 3 + 2] = colors[i][2]

    use_u32 = len(positions) > 65535
    idx_buf = bytearray(len(indices) * (4 if use_u32 else 2))
    fmt = "<I" if use_u32 else "<H"
    step = 4 if use_u32 else 2
    for i, ii in enumerate(indices):
        struct.pack_into(fmt, idx_buf, i * step, ii)

    return {
        "vCount": len(positions),
        "tCount": len(indices) // 3,
        "pMin": [round(x, 5) for x in pmin],
        "pMax": [round(x, 5) for x in pmax],
        "uMin": [round(x, 5) for x in umin],
        "uMax": [round(x, 5) for x in umax],
        "idx32": use_u32,
        "posB64": base64.b64encode(pos_buf).decode("ascii"),
        "uvB64": base64.b64encode(uv_buf).decode("ascii"),
        "colB64": base64.b64encode(col_buf).decode("ascii"),
        "idxB64": base64.b64encode(idx_buf).decode("ascii"),
    }


def main():
    objs = build_all()

    # Export archival GLB
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", export_yup=True, export_apply=True)

    # Pack all 6 slots & run strict budget/bounds assertions
    slots = {}
    total_v = 0
    total_t = 0
    for key, obj in objs.items():
        pack = pack_mesh_j2(obj)
        slots[key] = pack
        total_v += pack["vCount"]
        total_t += pack["tCount"]
        print(f"[dam-refined] {key:13s}: v={pack['vCount']:5d} t={pack['tCount']:5d}  X=[{pack['pMin'][0]:.2f},{pack['pMax'][0]:.2f}] Y=[{pack['pMin'][1]:.2f},{pack['pMax'][1]:.2f}] Z=[{pack['pMin'][2]:.2f},{pack['pMax'][2]:.2f}]")
        assert pack["pMin"][0] >= BX0 - 0.05 and pack["pMax"][0] <= BX1 + 0.05, f"{key} X out of bounds: {pack['pMin'][0]}..{pack['pMax'][0]}"
        assert pack["pMin"][2] >= BZ0 - 0.05 and pack["pMax"][2] <= BZ1 + 0.05, f"{key} Z out of bounds: {pack['pMin'][2]}..{pack['pMax'][2]}"
        assert pack["pMin"][1] >= -4.45, f"{key} dips below plinth top: {pack['pMin'][1]}"

    assert total_t <= 12000, f"Dam triangle budget exceeded: {total_t} > 12000"

    payload = {
        "zoneId": "10_west_dam_river",
        "version": "5.0-dam-refined-t2",
        "totalVerts": total_v,
        "totalTris": total_t,
        "slots": slots,
    }
    with open(OUT_PAYLOAD, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))
    psize = os.path.getsize(OUT_PAYLOAD)
    print(f"[dam-refined] TOTAL: {len(slots)} slots, v={total_v}, t={total_t}, json={psize:,} bytes")
    assert psize <= 450000, f"Payload exceeds 450KB cap: {psize}"

    # Quick headless Blender Workbench close-up render (also import terrain mesh for context!)
    bpy.ops.import_scene.gltf(filepath=os.path.join(WORK_DIR, "zone10_terrain_blender.glb"))
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "VERTEX"
    sc.display.shading.show_cavity = True
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 800
    sc.render.filepath = OUT_PNG

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 45.0
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    sc.collection.objects.link(cam_obj)
    sc.camera = cam_obj
    cam_obj.location = t2b(-14.0, 11.5, -28.0)
    direction = t2b(-31.2, 1.8, -26.5) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.ops.render.render(write_still=True)
    print(f"[dam-refined] Rendered close-up check -> {OUT_PNG}")


if __name__ == "__main__":
    main()
