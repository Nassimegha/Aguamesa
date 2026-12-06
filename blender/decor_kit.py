# Aguamesa - decor kit (Blender 5.2): reusable props + "bar level" decor tiers.
#
# Exec'd into build_loc_cafe.py's namespace (so box/cyl/sphere/... and mat() exist), and
# from there into build_loc_themed.py. Nothing runs on import.
#
# Coordinates (Blender, Z up): x = screen LEFT/right (+x = screen left in the game camera),
# y = depth (back wall at y ≈ -0.9, the player's side at +y), z = height (counter top = 0).
# The phone camera sees the back wall from about x -0.53 to x 0.47 and z -0.1 to 1.35.
#
# DECOR TIERS ("the bar grows as you level up")
#   with tier(n): ...props...      -> those props belong to tier n (2..5); tier 0/1 = always.
#   join_all()                     -> joins meshes for few draw calls:
#       tier 0  : one mesh per material, "M_<mat>"  (baked later by bake_pbr, as before)
#       tier n  : all matte props -> ONE vertex-coloured mesh "DECOR_T<n>_matte"
#                 glowing / metal / glass props -> one mesh per material "DECOR_T<n>_<mat>"
#                 all parented to an empty "DECOR_T<n>" that location.ts shows or hides.
import math
import bpy

CURRENT_TIER = [0]


class tier:
    """`with tier(3): ...` tags every primitive built inside as decor tier 3."""

    def __init__(self, n):
        self.n = n

    def __enter__(self):
        self.prev = CURRENT_TIER[0]
        CURRENT_TIER[0] = self.n

    def __exit__(self, *exc):
        CURRENT_TIER[0] = self.prev


PALETTE.update({  # noqa: F821  (PALETTE comes from build_loc_cafe.py)
    "mirror": ("#D8E2EA", 0.04, 1.0, 0.0),
    "mirror_dark": ("#4A5A52", 0.08, 1.0, 0.0),
    "gold_frame": ("#D9A845", 0.3, 1.0, 0.0),
    "silver_frame": ("#B8BCC4", 0.3, 1.0, 0.0),
    "frame_wood": ("#5A3420", 0.7, 0.0, 0.0),
    "frame_black": ("#1E1A1A", 0.6, 0.0, 0.0),
    "photo_sky": ("#F2A86B", 0.8, 0.0, 0.0),
    "photo_sky_blue": ("#7FB8E0", 0.8, 0.0, 0.0),
    "photo_sea": ("#2E6E9E", 0.8, 0.0, 0.0),
    "photo_sun": ("#FFE08A", 0.8, 0.0, 0.0),
    "photo_hill": ("#4E8A4A", 0.8, 0.0, 0.0),
    "photo_snow": ("#F4F8FF", 0.8, 0.0, 0.0),
    "photo_rock": ("#6E6A78", 0.8, 0.0, 0.0),
    "photo_face": ("#E8B48A", 0.8, 0.0, 0.0),
    "photo_coat": ("#3A2A5A", 0.8, 0.0, 0.0),
    "parchment": ("#E8D3A0", 0.9, 0.0, 0.0),
    "ink_red": ("#B8322B", 0.8, 0.0, 0.0),
    "pot_terracotta": ("#C46A3E", 0.85, 0.0, 0.0),
    "pot_white": ("#EDE6D8", 0.5, 0.0, 0.0),
    "soil": ("#3A2618", 0.95, 0.0, 0.0),
    "leaf_dark": ("#2F6B3A", 0.7, 0.0, 0.0),
    "leaf_light": ("#5FA34E", 0.7, 0.0, 0.0),
    "petal_pink": ("#F28AB0", 0.6, 0.0, 0.0),
    "petal_yellow": ("#FFD15A", 0.6, 0.0, 0.0),
    "petal_white": ("#FFF6EA", 0.6, 0.0, 0.0),
    "petal_red": ("#E0453A", 0.6, 0.0, 0.0),
    "vase_blue": ("#3E6FB0", 0.25, 0.0, 0.0),
    "fur_orange": ("#E8934A", 0.9, 0.0, 0.0),
    "fur_orange_dark": ("#B8662A", 0.9, 0.0, 0.0),
    "fur_cream": ("#F6E8D0", 0.9, 0.0, 0.0),
    "fur_black": ("#1C1A22", 0.85, 0.0, 0.0),
    "fur_grey": ("#8C8A94", 0.9, 0.0, 0.0),
    "nose_pink": ("#F0909A", 0.6, 0.0, 0.0),
    "eye_dark": ("#16121A", 0.3, 0.0, 0.0),
    "eye_glow_green": ("#7CFF9A", 0.3, 0.0, 6.0),
    "eye_glow_amber": ("#FFC24A", 0.3, 0.0, 5.0),
    "feather_red": ("#D93A2E", 0.8, 0.0, 0.0),
    "feather_green": ("#3AAE4E", 0.8, 0.0, 0.0),
    "feather_blue": ("#3A6ED9", 0.8, 0.0, 0.0),
    "beak": ("#F2C23A", 0.5, 0.0, 0.0),
    "crab_red": ("#E0503A", 0.6, 0.0, 0.0),
    "bowl_glass": ("#BFE6F2", 0.05, 0.0, 0.0),
    "water": ("#5FB8D9", 0.1, 0.0, 0.25),
    "fish_orange": ("#FF8A2A", 0.4, 0.0, 0.4),
    "pebble": ("#8A7E70", 0.9, 0.0, 0.0),
    "cushion_red": ("#A8323A", 0.95, 0.0, 0.0),
    "cushion_teal": ("#2F8A86", 0.95, 0.0, 0.0),
    "neon_pink": ("#FF5FA8", 0.3, 0.0, 9.0),
    "neon_cyan": ("#4FF2FF", 0.3, 0.0, 9.0),
    "neon_amber": ("#FFC14F", 0.3, 0.0, 9.0),
    "neon_green": ("#7CFF6A", 0.3, 0.0, 9.0),
    "neon_violet": ("#B07CFF", 0.3, 0.0, 9.0),
    "neon_white": ("#F4F6FF", 0.3, 0.0, 8.0),
    "fairy_warm": ("#FFD58A", 0.3, 0.0, 7.0),
    "fairy_pink": ("#FF9AC8", 0.3, 0.0, 6.0),
    "fairy_teal": ("#7AF2E0", 0.3, 0.0, 6.0),
    "fairy_green": ("#9CFF8A", 0.3, 0.0, 6.0),
    "fairy_violet": ("#C49AFF", 0.3, 0.0, 6.0),
    "cord": ("#2A2420", 0.8, 0.0, 0.0),
    "pennant_red": ("#E0453A", 0.85, 0.0, 0.0),
    "pennant_yellow": ("#F2C23A", 0.85, 0.0, 0.0),
    "pennant_teal": ("#2FA89E", 0.85, 0.0, 0.0),
    "pennant_white": ("#F4EEDF", 0.85, 0.0, 0.0),
    "candy_pink": ("#FFB3D1", 0.7, 0.0, 0.0),
    "jar_glass": ("#E6F4F8", 0.05, 0.0, 0.0),
    "ribbon_blue": ("#2E5FB8", 0.8, 0.0, 0.0),
    "trophy": ("#E5B84A", 0.2, 1.0, 0.0),
    "map_sea": ("#9CC7C2", 0.9, 0.0, 0.0),
    "map_land": ("#D9BE84", 0.9, 0.0, 0.0),
    "rug_red": ("#8E2A2E", 0.95, 0.0, 0.0),
    "rug_gold": ("#D9A845", 0.95, 0.0, 0.0),
    "clock_face": ("#F4ECD8", 0.6, 0.0, 0.0),
    "book_red": ("#8E2A2E", 0.85, 0.0, 0.0),
    "book_green": ("#2E5E3E", 0.85, 0.0, 0.0),
    "book_blue": ("#2E3E6E", 0.85, 0.0, 0.0),
    "book_tan": ("#B8945A", 0.85, 0.0, 0.0),
    "wisp_green": ("#9CFFB8", 0.3, 0.0, 4.0),
    "cactus": ("#4E9A5A", 0.8, 0.0, 0.0),
    "pineapple": ("#E8B83A", 0.8, 0.0, 0.0),
    "net": ("#C8B48A", 0.95, 0.0, 0.0),
    "float_red": ("#D9453A", 0.5, 0.0, 0.0),
    "pine_needle": ("#2E5E3A", 0.85, 0.0, 0.0),
})

# Materials that never go into the vertex-coloured matte mesh of a tier.
ALPHA_MATS = {"bowl_glass": 0.32, "jar_glass": 0.35}


def _is_special(mname):
    hexv, rough, metal, emis = PALETTE[mname]  # noqa: F821
    return emis > 0 or metal > 0.5 or mname in ALPHA_MATS


# ------------------------------------------------------------------ geometry helpers
def tube(name, a, b, r, material, verts=8):
    """A cylinder from point a to point b (3-tuples)."""
    ax, ay, az = a
    bx, by, bz = b
    dx, dy, dz = bx - ax, by - ay, bz - az
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    if length < 1e-6:
        return None
    mid = ((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=length, location=mid, vertices=verts)
    o = bpy.context.active_object
    # rotate the +Z axis onto the segment direction
    from mathutils import Vector
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector((dx, dy, dz)).normalized())
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return finish(o, name, material)  # noqa: F821


def polyline(name, points, r, material, joints=True, verts=8):
    """A bent tube through points (neon signs, cords, wire)."""
    for i in range(len(points) - 1):
        tube(f"{name}_s{i}", points[i], points[i + 1], r, material, verts)
        if joints and 0 < i:
            sphere(f"{name}_j{i}", r, points[i], material, seg=8, rings=6)  # noqa: F821


def arc_points(cx, cz, r, a0, a1, n, y, rz=None):
    rz = r if rz is None else rz
    return [(cx + math.cos(a0 + (a1 - a0) * k / n) * r, y, cz + math.sin(a0 + (a1 - a0) * k / n) * rz) for k in range(n + 1)]


def catenary(x0, x1, z, sag, y, n):
    return [(x0 + (x1 - x0) * k / n, y, z - math.sin(math.pi * k / n) * sag) for k in range(n + 1)]


# ------------------------------------------------------------------ wall pieces
PICTURES = {
    # each: list of (material, x0, z0, x1, z1) in 0..1 of the picture, back to front
    "sunset": [("photo_sky", 0, 0.45, 1, 1), ("photo_sea", 0, 0, 1, 0.45), ("photo_sun", 0.38, 0.38, 0.62, 0.62)],
    "hills": [("photo_sky_blue", 0, 0.4, 1, 1), ("photo_hill", 0, 0, 1, 0.5), ("photo_sun", 0.68, 0.68, 0.84, 0.84)],
    "mountain": [("photo_sky_blue", 0, 0, 1, 1), ("photo_rock", 0.1, 0, 0.9, 0.62), ("photo_snow", 0.36, 0.45, 0.64, 0.66)],
    "portrait": [("photo_coat", 0, 0, 1, 1), ("photo_face", 0.32, 0.45, 0.68, 0.82), ("photo_sky", 0.15, 0, 0.85, 0.42)],
    "sea": [("photo_sky_blue", 0, 0.5, 1, 1), ("photo_sea", 0, 0, 1, 0.5), ("sail", 0.45, 0.35, 0.6, 0.8)],
    "map": [("map_sea", 0, 0, 1, 1), ("map_land", 0.1, 0.2, 0.55, 0.75), ("map_land", 0.6, 0.1, 0.9, 0.45), ("ink_red", 0.42, 0.5, 0.5, 0.58)],
    "gothic": [("photo_coat", 0, 0, 1, 1), ("bone", 0.35, 0.5, 0.65, 0.8), ("banner", 0.2, 0, 0.8, 0.45)],
}


def picture(name, x, z, w, h, kind, frame="frame_wood", y=-0.9, t=0.018):
    """A framed picture on the back wall (centre x, z)."""
    for s in (-1, 1):
        box(f"{name}FrameV{s}", (t, 0.022, h + 2 * t), (x + s * (w / 2 + t / 2), y + 0.011, z), frame)  # noqa: F821
        box(f"{name}FrameH{s}", (w, 0.022, t), (x, y + 0.011, z + s * (h / 2 + t / 2)), frame)  # noqa: F821
    for k, (m, x0, z0, x1, z1) in enumerate(PICTURES[kind]):
        bw, bh = (x1 - x0) * w, (z1 - z0) * h
        bx, bz = x - w / 2 + (x0 + x1) / 2 * w, z - h / 2 + (z0 + z1) / 2 * h
        box(f"{name}Pic{k}", (bw, 0.004, bh), (bx, y + 0.004 + k * 0.0015, bz), m)  # noqa: F821


def mirror(name, x, z, rx, rz, frame="gold_frame", glass="mirror", y=-0.9):
    """An oval mirror: metal frame ring + reflective disc (scene.environment reflects in it)."""
    bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.06, location=(x, y + 0.02, z), rotation=(math.pi / 2, 0, 0),
                                     major_segments=28, minor_segments=8)
    o = bpy.context.active_object
    # Scale is in LOCAL axes (before the 90° tilt): the ring lies in local XY, so local Y
    # becomes the height on the wall. (rx, 1, rz) stretched it 1 m tall — the "V" bug.
    o.scale = (rx, rz, rx)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    finish(o, f"{name}Frame", frame)  # noqa: F821
    bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=0.006, location=(x, y + 0.012, z), rotation=(math.pi / 2, 0, 0), vertices=28)
    o = bpy.context.active_object
    o.scale = (rx * 0.97, rz * 0.97, 1)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    finish(o, f"{name}Glass", glass)  # noqa: F821


def wall_clock(name, x, z, r, rim="frame_black", y=-0.9):
    cyl(f"{name}Rim", r, 0.03, (x, y + 0.015, z), rim, rot=(math.pi / 2, 0, 0), verts=24)  # noqa: F821
    cyl(f"{name}Face", r * 0.86, 0.008, (x, y + 0.032, z), "clock_face", rot=(math.pi / 2, 0, 0), verts=24)  # noqa: F821
    tube(f"{name}HandH", (x, y + 0.038, z), (x + r * 0.35, y + 0.038, z + r * 0.3), 0.004, "frame_black")
    tube(f"{name}HandM", (x, y + 0.04, z), (x - r * 0.1, y + 0.04, z + r * 0.7), 0.003, "frame_black")


# ------------------------------------------------------------------ counter / shelf pieces
def plant(name, x, y, z, pot="pot_terracotta", kind="fern", s=1.0):
    cone(f"{name}Pot", 0.045 * s, 0.035 * s, 0.07 * s, (x, y, z + 0.035 * s), pot, verts=14)  # noqa: F821
    cyl(f"{name}Soil", 0.041 * s, 0.006, (x, y, z + 0.068 * s), "soil", verts=14)  # noqa: F821
    if kind == "fern":
        for k in range(9):
            a = k / 9 * math.tau
            tip = (x + math.cos(a) * 0.09 * s, y + math.sin(a) * 0.06 * s, z + (0.13 + 0.04 * (k % 3)) * s)
            mid = (x + math.cos(a) * 0.04 * s, y + math.sin(a) * 0.03 * s, z + 0.12 * s)
            tube(f"{name}Stem{k}", (x, y, z + 0.07 * s), mid, 0.005 * s, "leaf_dark", verts=6)
            sphere(f"{name}Leaf{k}", 0.03 * s, ((mid[0] + tip[0]) / 2, (mid[1] + tip[1]) / 2, (mid[2] + tip[2]) / 2),  # noqa: F821
                   "leaf_light" if k % 2 else "leaf_dark", scale=(1.6, 0.7, 0.45), seg=8, rings=5)
    elif kind == "cactus":
        cyl(f"{name}Body", 0.026 * s, 0.14 * s, (x, y, z + 0.14 * s), "cactus", verts=10)  # noqa: F821
        sphere(f"{name}Top", 0.026 * s, (x, y, z + 0.21 * s), "cactus", seg=10, rings=6)  # noqa: F821
        for sd in (-1, 1):
            tube(f"{name}Arm{sd}", (x, y, z + 0.13 * s), (x + sd * 0.05 * s, y, z + 0.13 * s), 0.014 * s, "cactus")
            cyl(f"{name}ArmUp{sd}", 0.014 * s, 0.06 * s, (x + sd * 0.05 * s, y, z + 0.16 * s), "cactus", verts=8)  # noqa: F821
        sphere(f"{name}Flower", 0.012 * s, (x, y, z + 0.235 * s), "petal_pink", seg=8, rings=5)  # noqa: F821
    elif kind == "pine":
        for k, (r, h) in enumerate(((0.06, 0.1), (0.045, 0.16), (0.03, 0.21))):
            cone(f"{name}Tier{k}", r * s, 0.0, 0.08 * s, (x, y, z + h * s), "pine_needle", verts=10)  # noqa: F821
    elif kind == "carnivore":
        for k in range(4):
            a = k / 4 * math.tau + 0.4
            hx, hy = x + math.cos(a) * 0.05 * s, y + math.sin(a) * 0.03 * s
            tube(f"{name}Stalk{k}", (x, y, z + 0.07 * s), (hx, hy, z + 0.17 * s), 0.004 * s, "leaf_dark", verts=6)
            sphere(f"{name}Jaw{k}", 0.022 * s, (hx, hy, z + 0.18 * s), "leaf_light", scale=(1.2, 1.0, 0.6), seg=8, rings=5)  # noqa: F821
            sphere(f"{name}Mouth{k}", 0.014 * s, (hx, hy + 0.006, z + 0.183 * s), "petal_red", scale=(1.1, 0.8, 0.3), seg=8, rings=4)  # noqa: F821


def flower_vase(name, x, y, z, vase="vase_blue", petals=("petal_pink", "petal_yellow", "petal_white")):
    cyl(f"{name}Vase", 0.026, 0.1, (x, y, z + 0.05), vase, verts=14)  # noqa: F821
    sphere(f"{name}Belly", 0.034, (x, y, z + 0.04), vase, scale=(1, 1, 0.9), seg=14, rings=8)  # noqa: F821
    for k in range(6):
        a = k / 6 * math.tau
        top = (x + math.cos(a) * 0.045, y + math.sin(a) * 0.03, z + 0.17 + 0.03 * (k % 2))
        tube(f"{name}Stem{k}", (x, y, z + 0.09), top, 0.0035, "leaf_dark", verts=5)
        sphere(f"{name}Bloom{k}", 0.019, top, petals[k % len(petals)], scale=(1, 1, 0.8), seg=8, rings=6)  # noqa: F821
        sphere(f"{name}Heart{k}", 0.008, (top[0], top[1] + 0.012, top[2]), "petal_yellow", seg=6, rings=4)  # noqa: F821


def books(name, x, y, z, n=5, lean=True):
    mats = ("book_red", "book_green", "book_blue", "book_tan")
    cx = x
    for k in range(n):
        w, h = 0.022 + 0.006 * (k % 2), 0.11 + 0.025 * ((k * 7) % 3)
        rot = (0, 0.25, 0) if lean and k == n - 1 else (0, 0, 0)
        box(f"{name}Book{k}", (w, 0.08, h), (cx, y, z + h / 2), mats[k % 4], rot=rot, bevel=0.002)  # noqa: F821
        cx += w + 0.003


# ------------------------------------------------------------------ pets
def cat(name, x, y, z, fur="fur_orange", dark="fur_orange_dark", belly="fur_cream", eyes="eye_dark", s=1.0, sleeping=False):
    """A sitting (or curled, sleeping) cat facing the player (+y)."""
    S = s
    if sleeping:
        sphere(f"{name}Body", 0.07 * S, (x, y, z + 0.04 * S), fur, scale=(1.35, 1.0, 0.6), seg=16, rings=10)  # noqa: F821
        sphere(f"{name}Head", 0.042 * S, (x - 0.06 * S, y + 0.03 * S, z + 0.06 * S), fur, seg=14, rings=10)  # noqa: F821
        for sd in (-1, 1):
            cone(f"{name}Ear{sd}", 0.015 * S, 0, 0.03 * S, (x - 0.06 * S + sd * 0.022 * S, y + 0.03 * S, z + 0.1 * S), dark, verts=6)  # noqa: F821
            box(f"{name}Lid{sd}", (0.014 * S, 0.004, 0.003 * S), (x - 0.06 * S + sd * 0.016 * S, y + 0.071 * S, z + 0.065 * S), "eye_dark")  # noqa: F821
        tail = arc_points(x, z + 0.03 * S, 0.085 * S, -0.3, 2.2, 8, y + 0.05 * S)
        polyline(f"{name}Tail", [(p[0], p[1], p[2] - 0.01) for p in tail], 0.014 * S, dark)
        return
    sphere(f"{name}Body", 0.06 * S, (x, y, z + 0.065 * S), fur, scale=(0.95, 0.85, 1.15), seg=16, rings=10)  # noqa: F821
    sphere(f"{name}Chest", 0.04 * S, (x, y + 0.03 * S, z + 0.07 * S), belly, scale=(0.9, 0.7, 1.1), seg=12, rings=8)  # noqa: F821
    hz = z + 0.15 * S
    sphere(f"{name}Head", 0.046 * S, (x, y + 0.012 * S, hz), fur, scale=(1.08, 0.95, 0.95), seg=16, rings=10)  # noqa: F821
    sphere(f"{name}Muzzle", 0.022 * S, (x, y + 0.05 * S, hz - 0.012 * S), belly, scale=(1.3, 0.8, 0.8), seg=10, rings=6)  # noqa: F821
    sphere(f"{name}Nose", 0.006 * S, (x, y + 0.065 * S, hz - 0.004 * S), "nose_pink", seg=6, rings=4)  # noqa: F821
    for sd in (-1, 1):
        cone(f"{name}Ear{sd}", 0.017 * S, 0, 0.035 * S, (x + sd * 0.027 * S, y + 0.008 * S, hz + 0.043 * S), fur, verts=6,  # noqa: F821
             rot=(0, sd * -0.25, 0))
        cone(f"{name}EarIn{sd}", 0.009 * S, 0, 0.022 * S, (x + sd * 0.027 * S, y + 0.016 * S, hz + 0.04 * S), "nose_pink", verts=5,  # noqa: F821
             rot=(0, sd * -0.25, 0))
        sphere(f"{name}Eye{sd}", 0.0085 * S, (x + sd * 0.018 * S, y + 0.052 * S, hz + 0.01 * S), eyes, seg=8, rings=6)  # noqa: F821
        sphere(f"{name}Paw{sd}", 0.016 * S, (x + sd * 0.025 * S, y + 0.045 * S, z + 0.012 * S), belly, scale=(1, 1.4, 0.7), seg=8, rings=6)  # noqa: F821
        for w in (-1, 1):  # whiskers
            tube(f"{name}Whisker{sd}{w}", (x + sd * 0.02 * S, y + 0.06 * S, hz - 0.01 * S + w * 0.004 * S),
                 (x + sd * 0.06 * S, y + 0.058 * S, hz - 0.006 * S + w * 0.01 * S), 0.0012, "petal_white", verts=4)
    for k in range(3):  # tabby stripes on the head
        box(f"{name}Stripe{k}", (0.006 * S, 0.01 * S, 0.016 * S), (x + (k - 1) * 0.011 * S, y + 0.045 * S, hz + 0.032 * S), dark)  # noqa: F821
    tail = [(x + 0.045 * S, y - 0.03 * S, z + 0.01 * S), (x + 0.085 * S, y + 0.0, z + 0.02 * S),
            (x + 0.095 * S, y + 0.04 * S, z + 0.06 * S), (x + 0.08 * S, y + 0.05 * S, z + 0.1 * S)]
    polyline(f"{name}Tail", tail, 0.012 * S, dark)


def parrot(name, x, y, z, s=1.0):
    """A parrot on a T-perch, facing the player."""
    S = s
    cyl(f"{name}PerchBase", 0.04 * S, 0.012, (x, y, z + 0.006), "frame_wood", verts=14)  # noqa: F821
    cyl(f"{name}PerchPole", 0.006 * S, 0.2 * S, (x, y, z + 0.1 * S), "frame_wood", verts=8)  # noqa: F821
    tube(f"{name}PerchBar", (x - 0.07 * S, y, z + 0.2 * S), (x + 0.07 * S, y, z + 0.2 * S), 0.006 * S, "frame_wood")
    bz = z + 0.2 * S
    sphere(f"{name}Body", 0.035 * S, (x, y + 0.005, bz + 0.05 * S), "feather_red", scale=(0.85, 0.8, 1.35), seg=12, rings=8)  # noqa: F821
    sphere(f"{name}Head", 0.027 * S, (x, y + 0.012 * S, bz + 0.105 * S), "feather_red", seg=12, rings=8)  # noqa: F821
    cone(f"{name}Beak", 0.011 * S, 0.0, 0.025 * S, (x, y + 0.04 * S, bz + 0.1 * S), "beak", rot=(-math.pi / 2 - 0.5, 0, 0), verts=8)  # noqa: F821
    for sd in (-1, 1):
        sphere(f"{name}Wing{sd}", 0.024 * S, (x + sd * 0.028 * S, y, bz + 0.045 * S), "feather_green", scale=(0.45, 0.8, 1.5), seg=10, rings=6)  # noqa: F821
        sphere(f"{name}Eye{sd}", 0.006 * S, (x + sd * 0.014 * S, y + 0.033 * S, bz + 0.112 * S), "eye_dark", seg=6, rings=4)  # noqa: F821
        sphere(f"{name}Cheek{sd}", 0.008 * S, (x + sd * 0.016 * S, y + 0.03 * S, bz + 0.1 * S), "petal_white", seg=6, rings=4)  # noqa: F821
    box(f"{name}Tail", (0.022 * S, 0.012 * S, 0.08 * S), (x, y - 0.02 * S, bz - 0.005 * S), "feather_blue", rot=(0.35, 0, 0))  # noqa: F821


def crab(name, x, y, z, s=1.0):
    S = s
    sphere(f"{name}Body", 0.045 * S, (x, y, z + 0.022 * S), "crab_red", scale=(1.35, 1.0, 0.5), seg=14, rings=8)  # noqa: F821
    for sd in (-1, 1):
        tube(f"{name}Stalk{sd}", (x + sd * 0.015 * S, y + 0.02 * S, z + 0.04 * S), (x + sd * 0.02 * S, y + 0.03 * S, z + 0.07 * S), 0.004 * S, "crab_red")
        sphere(f"{name}Eye{sd}", 0.009 * S, (x + sd * 0.02 * S, y + 0.032 * S, z + 0.075 * S), "petal_white", seg=8, rings=6)  # noqa: F821
        sphere(f"{name}Pupil{sd}", 0.004 * S, (x + sd * 0.02 * S, y + 0.04 * S, z + 0.076 * S), "eye_dark", seg=6, rings=4)  # noqa: F821
        tube(f"{name}Arm{sd}", (x + sd * 0.05 * S, y + 0.01 * S, z + 0.025 * S), (x + sd * 0.075 * S, y + 0.04 * S, z + 0.05 * S), 0.006 * S, "crab_red")
        sphere(f"{name}Claw{sd}", 0.02 * S, (x + sd * 0.08 * S, y + 0.05 * S, z + 0.06 * S), "crab_red", scale=(1, 0.7, 1.2), seg=10, rings=6)  # noqa: F821
        for k in range(3):
            tube(f"{name}Leg{sd}{k}", (x + sd * 0.045 * S, y - 0.01 * S + k * 0.012 * S, z + 0.018 * S),
                 (x + sd * 0.08 * S, y - 0.02 * S + k * 0.012 * S, z), 0.003 * S, "crab_red", verts=5)


def fishbowl(name, x, y, z, s=1.0):
    S = s
    sphere(f"{name}Glass", 0.075 * S, (x, y, z + 0.07 * S), "bowl_glass", scale=(1, 1, 0.92), seg=20, rings=12)  # noqa: F821
    sphere(f"{name}Water", 0.068 * S, (x, y, z + 0.06 * S), "water", scale=(1, 1, 0.75), seg=18, rings=10)  # noqa: F821
    for k in range(6):
        sphere(f"{name}Pebble{k}", 0.011 * S, (x + (k - 2.5) * 0.017 * S, y + 0.01 * (k % 2), z + 0.012 * S), "pebble", seg=6, rings=4)  # noqa: F821
    sphere(f"{name}Fish", 0.02 * S, (x, y + 0.02 * S, z + 0.07 * S), "fish_orange", scale=(1.5, 0.8, 1), seg=10, rings=6)  # noqa: F821
    cone(f"{name}FishTail", 0.016 * S, 0.0, 0.022 * S, (x + 0.035 * S, y + 0.02 * S, z + 0.07 * S), "fish_orange", rot=(0, -math.pi / 2, 0), verts=6)  # noqa: F821
    # rim hugs the glass: major radius matches the bowl surface at this height (4 mm
    # embedded so it reads as attached, not as a halo floating around the bowl)
    torus(f"{name}Lip", 0.033 * S, 0.004 * S, (x, y, z + 0.132 * S), "bowl_glass")  # noqa: F821


# ------------------------------------------------------------------ lights & signs
def string_lights(name, x0, x1, z, sag, y, colors, n=11):
    pts = catenary(x0, x1, z, sag, y, n * 2)
    polyline(f"{name}Cord", pts, 0.0022, "cord", joints=False, verts=5)
    for k in range(n):
        p = pts[2 * k + 1]
        sphere(f"{name}Bulb{k}", 0.011, (p[0], p[1], p[2] - 0.012), colors[k % len(colors)], scale=(1, 1, 1.3), seg=8, rings=6)  # noqa: F821


def bunting(name, x0, x1, z, sag, y, colors, n=9):
    pts = catenary(x0, x1, z, sag, y, n)
    polyline(f"{name}Cord", pts, 0.002, "cord", joints=False, verts=5)
    for k in range(n):
        a, b = pts[k], pts[k + 1]
        mx, mz = (a[0] + b[0]) / 2, (a[2] + b[2]) / 2
        cone(f"{name}Flag{k}", 0.032, 0.0, 0.07, (mx, y, mz - 0.035), colors[k % len(colors)], rot=(math.pi / 2 + math.pi, 0, 0), verts=3)  # noqa: F821


NEON_SHAPES = {
    # polylines in a unit box (-1..1), drawn on the wall
    "moon_cup": [
        arc_points(-0.35, 0.25, 0.55, 0.7, 5.0, 14, 0),  # crescent outer
        arc_points(-0.1, 0.35, 0.42, 1.0, 4.6, 10, 0),   # crescent inner
        [(0.25, 0, -0.55), (0.3, 0, -0.95), (0.85, 0, -0.95), (0.9, 0, -0.55), (0.25, 0, -0.55)],  # cup
        arc_points(0.98, -0.72, 0.13, -1.4, 1.4, 6, 0),   # handle
        [(0.45, 0, -0.4), (0.4, 0, -0.25), (0.48, 0, -0.1)], [(0.68, 0, -0.4), (0.63, 0, -0.25), (0.71, 0, -0.1)],  # steam
    ],
    "sun": [arc_points(0, 0, 0.42, 0, math.tau, 18, 0)] + [
        [(math.cos(a) * 0.6, 0, math.sin(a) * 0.6), (math.cos(a) * 0.92, 0, math.sin(a) * 0.92)] for a in [k * math.tau / 10 for k in range(10)]],
    "snowflake": [[(math.cos(a) * -0.95, 0, math.sin(a) * -0.95), (math.cos(a) * 0.95, 0, math.sin(a) * 0.95)] for a in (0, math.pi / 3, 2 * math.pi / 3)] + [
        [(math.cos(a) * 0.55 + math.cos(a + 0.6) * 0.25, 0, math.sin(a) * 0.55 + math.sin(a + 0.6) * 0.25), (math.cos(a) * 0.55, 0, math.sin(a) * 0.55),
         (math.cos(a) * 0.55 + math.cos(a - 0.6) * 0.25, 0, math.sin(a) * 0.55 + math.sin(a - 0.6) * 0.25)] for a in [k * math.pi / 3 for k in range(6)]],
    "star": [[(math.cos(math.pi / 2 + k * 2 * math.tau / 5) * 0.95, 0, math.sin(math.pi / 2 + k * 2 * math.tau / 5) * 0.95) for k in range(6)]],
    "anchor": [[(0, 0, 0.95), (0, 0, -0.75)], arc_points(0, 0.82, 0.14, 0, math.tau, 10, 0), [(-0.4, 0, 0.5), (0.4, 0, 0.5)],
               arc_points(0, -0.25, 0.55, math.pi + 0.2, math.tau - 0.2, 12, 0)],
    "bat": [[(-0.95, 0, 0.3), (-0.6, 0, 0.0), (-0.45, 0, 0.25), (-0.25, 0, -0.05), (0, 0, 0.2), (0.25, 0, -0.05), (0.45, 0, 0.25),
             (0.6, 0, 0.0), (0.95, 0, 0.3), (0.7, 0, 0.55), (0.25, 0, 0.45), (0.12, 0, 0.7), (0, 0, 0.55), (-0.12, 0, 0.7),
             (-0.25, 0, 0.45), (-0.7, 0, 0.55), (-0.95, 0, 0.3)]],
    "wave": [[(-0.95, 0, -0.2), (-0.7, 0, 0.1), (-0.45, 0, -0.2), (-0.2, 0, 0.1), (0.05, 0, -0.2), (0.3, 0, 0.1), (0.55, 0, -0.2), (0.8, 0, 0.1), (0.95, 0, -0.05)],
             arc_points(0.15, 0.4, 0.35, 0, math.pi, 10, 0)],
}


def neon(name, x, z, size, shape, color, y=-0.88, backing="frame_black"):
    """A glowing neon-tube sign on a dark backing board."""
    box(f"{name}Back", (size * 2.3, 0.012, size * 2.3), (x, y - 0.006, z), backing, bevel=0.006)  # noqa: F821
    for k, line in enumerate(NEON_SHAPES[shape]):
        pts = [(x + px * size, y + 0.012, z + pz * size) for (px, _, pz) in line]
        polyline(f"{name}Tube{k}", pts, 0.0055, color, verts=6)


def candelabra(name, x, y, z, metal="hoop", glow="flame"):
    cyl(f"{name}Foot", 0.035, 0.012, (x, y, z + 0.006), metal, verts=12)  # noqa: F821
    cyl(f"{name}Stem", 0.007, 0.12, (x, y, z + 0.07), metal, verts=8)  # noqa: F821
    tube(f"{name}Arms", (x - 0.06, y, z + 0.13), (x + 0.06, y, z + 0.13), 0.005, metal)
    for k, dx in enumerate((-0.06, 0.0, 0.06)):
        h = 0.05 if k != 1 else 0.07
        cyl(f"{name}Candle{k}", 0.009, h, (x + dx, y, z + 0.135 + h / 2), "wax", verts=8)  # noqa: F821
        sphere(f"{name}Flame{k}", 0.008, (x + dx, y, z + 0.145 + h), glow, scale=(1, 1, 1.8), seg=6, rings=4)  # noqa: F821


def cobweb(name, x, z, r, y=-0.88, corner=(1, 1)):
    """A corner cobweb (corner = which way the web opens: (+x/-x, +z/-z))."""
    cxs, czs = corner
    spokes = [(x + cxs * math.cos(a) * r, y, z + czs * math.sin(a) * r) for a in [k * (math.pi / 2) / 4 for k in range(5)]]
    for k, p in enumerate(spokes):
        tube(f"{name}Spoke{k}", (x, y, z), p, 0.0016, "cobweb", verts=4)
    for ring in (0.35, 0.65, 0.95):
        pts = [(x + (p[0] - x) * ring, y, z + (p[2] - z) * ring) for p in spokes]
        polyline(f"{name}Ring{ring}", pts, 0.0013, "cobweb", joints=False, verts=4)


# ------------------------------------------------------------------ join (tiers)
def _vertex_colour(obj, rgba):
    me = obj.data
    attr = me.color_attributes.get("Col") or me.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='CORNER')
    for d in attr.data:
        d.color = rgba


def _vc_material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.75
    return m


def _flat_copy(mname):
    """A non-baked twin of a palette material (the original gets rewritten by bake_pbr)."""
    key = f"{mname}__d"
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    m = mat(mname).copy()  # noqa: F821  (still flat: join_all runs before the bake)
    m.name = key
    if mname in ALPHA_MATS:
        bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs["Alpha"].default_value = ALPHA_MATS[mname]
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            m.blend_method = 'BLEND'
    return m


def _join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def join_all(keep=lambda n: n == "CHALKBOARD" or n.startswith("CANDLE_FLAME_")):
    """Joins every mesh for few draw calls; tier props go under DECOR_T<n> empties."""
    base, tiers = {}, {}
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or keep(o.name):
            continue
        t = int(o.get("tier", 0))
        mname = o.data.materials[0].name
        if t <= 1:
            base.setdefault(mname, []).append(o)
        else:
            tiers.setdefault(t, {}).setdefault(mname, []).append(o)
    for mname, objs in base.items():
        _join(objs, f"M_{mname}")
    for t, groups in sorted(tiers.items()):
        root = empty(f"DECOR_T{t}", (0, 0, 0))  # noqa: F821
        matte = []
        for mname, objs in groups.items():
            if _is_special(mname):
                for o in objs:
                    o.data.materials.clear()
                    o.data.materials.append(_flat_copy(mname))
                j = _join(objs, f"DECOR_T{t}_{mname}")
                j.parent = root
            else:
                rgba = tuple(PALETTE_LIN(mname))
                for o in objs:
                    _vertex_colour(o, rgba)
                matte += objs
        if matte:
            j = _join(matte, f"DECOR_T{t}_matte")
            j.data.materials.clear()
            j.data.materials.append(_vc_material("decor_vc"))
            j.parent = root
        log(f"decor tier {t}: {len(groups)} materials -> {len([c for c in root.children])} meshes")  # noqa: F821


def PALETTE_LIN(mname):
    return hexlin(PALETTE[mname][0])  # noqa: F821
