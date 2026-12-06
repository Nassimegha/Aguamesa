# Aguamesa - the player on the island map: a man and a woman (Blender 5.2, headless)
# Run:  blender.exe --background --python build_player.py
#   then:  node compress_models.mjs _player   (weld + meshopt -> assets/models/player_<g>.glb)
#
# Same hand-made low-poly style as the customers (build_customers.py: vertex colours, soft
# vertical gradient, big glossy eyes, brows, blush, D smile), but with LEGS: the player walks.
#
# Rig (rigid parts, no skeleton, like the customers): root "player_<g>" (bob, lean) > "Rig"
# > pivots Head, ArmL, ArmR, LegL, LegR. Eyes and Mouth are children of Head.
# Faces +Y in Blender (-Z in three.js). 1 unit = the player's height (~1.03); the game scales it.
#
# OUTFITS are modular, all in the same file, hidden or shown by name at runtime:
#   "Body__<part>"          skin, face, hair: always visible
#   "O_<outfit>__<part>"   one mesh per outfit and moving part (torso, each arm, each leg, head)
# outfit = base | cafe | beach | chalet | fair | pirate | castle. Only one outfit is visible at
# a time, so the visible cost is ~12 meshes whatever the number of outfits.
#
# Clips (NLA tracks, merged by name by the glTF exporter): idle, walk, run, wave, enter.
# Walk and run keep the feet planted: their stride is written in PLAYER_GAIT below and mirrored
# in src/client/world/player.ts, which sets the clip speed from the real walking speed.
import bpy
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_customers as bc  # noqa: E402  (shared helpers: materials, paint, primitives, face, hair, hats)
from build_customers import cube, lathe, pivot, kf, add, shade  # noqa: E402

# The player is seen from the sky (about 60-120 px tall on a phone): the customers' sphere
# and cone resolutions are wasted there. Same shapes, fewer segments, so a whole character
# (body + face + one outfit) stays under ~3 000 triangles. bc's own face/hair/hat builders
# call bc.sph / bc.cone / bc.tor, so patching the module patches them too.
_sph, _cone, _tor = bc.sph, bc.cone, bc.tor


def sph(name, r, loc, col, parent, scale=None, rot=(0, 0, 0), kind="toon", seg=18, rings=12, cutp=None):
    big = r * max(scale or (1, 1, 1)) if scale else r
    s, k = (12, 8) if big >= 0.1 else (8, 6) if big >= 0.035 else (6, 4)
    return _sph(name, r, loc, col, parent, scale=scale, rot=rot, kind=kind, seg=min(seg, s), rings=min(rings, k), cutp=cutp)


def cone(name, r1, r2, depth, loc, col, parent, rot=(0, 0, 0), verts=12, kind="toon", scale=None, smooth=True):
    return _cone(name, r1, r2, depth, loc, col, parent, rot=rot, verts=min(verts, 10 if max(r1, r2) > 0.03 else 6), kind=kind,
                 scale=scale, smooth=smooth)


def tor(name, R, r, loc, col, parent, rot=(0, 0, 0), kind="toon", scale=None, seg=18):
    # cuffs, bands, scarves: 4 sides around the tube instead of 6 (thin rings read the same)
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot,
                                     major_segments=min(seg, 10), minor_segments=4)
    o = bpy.context.active_object
    bc._apply(o, scale)
    return bc.fin(o, name, col, parent, kind)


bc.sph, bc.cone, bc.tor = sph, cone, tor

RAW_DIR = os.path.join(HERE, "_player")
FPS = 24

# ------------------------------------------------------------------ proportions (unit height)
HIP_Z = 0.36      # leg pivots
LEG_LEN = 0.33    # hip to sole
NECK_Z = 0.68     # head pivot
SHOULDER_Z = 0.62
HR = 0.185        # head radius (big head, same family as the customers)

# Gait: how far the body travels during one loop of each clip, in player heights. The leg
# swing below is built from these so the planted foot does not slide:
# step = 2 * LEG_LEN * sin(swing), and one loop = 2 steps.
WALK = dict(frames=24, swing=0.42)
RUN = dict(frames=16, swing=0.8)


def stride(g):
    return 2 * 2 * LEG_LEN * math.sin(g["swing"])


GENDERS = {
    "man": dict(id="man", skin="#E3AE8E", hair="bob", hair_col="#3B2A20", brow_col="#3B2A20", eyes="dot", nose="round",
                shoulder=0.165, chest=0.152, waist=0.142, tee="#4FB0A8", mouth_col="#5A1E24"),
    "woman": dict(id="woman", skin="#F2C9A8", hair="long", hair_col="#7A3E22", brow_col="#5A2E18", eyes="dot", nose="button",
                  shoulder=0.15, chest=0.15, waist=0.124, tee="#E0703C", mouth_col="#8A2A3A", lashes=True),
}

OUTFITS = ["base", "cafe", "beach", "chalet", "fair", "pirate", "castle"]


def log(msg):
    print(f"[player] {msg}", flush=True)


# ------------------------------------------------------------------ tagging
TAG = {}  # object name -> outfit key ("Body" for skin/face/hair)


class tagged:
    """Everything created inside `with tagged("beach"):` belongs to that outfit."""

    def __init__(self, key):
        self.key = key

    def __enter__(self):
        self.before = set(o.name for o in bpy.data.objects)

    def __exit__(self, *a):
        for o in bpy.data.objects:
            if o.name not in self.before and o.type == 'MESH':
                TAG[o.name] = self.key


def repaint(o, fn):
    """Per-vertex colour from fn(x, y, z) -> hex, with the same soft vertical gradient as paint()."""
    me = o.data
    zs = [v.co.z for v in me.vertices]
    lo, hi = min(zs), max(zs)
    span = max(hi - lo, 1e-6)
    cols = []
    for v in me.vertices:
        c = bc.lin(fn(v.co.x, v.co.y, v.co.z))
        k = 0.82 + 0.28 * ((v.co.z - lo) / span)
        cols += [min(1.0, c[0] * k), min(1.0, c[1] * k), min(1.0, c[2] * k), 1.0]
    me.color_attributes["Col"].data.foreach_set("color", cols)


# ------------------------------------------------------------------ body pieces
def torso_pts(sp, puff=1.0, top=0.675, bottom=0.34):
    w, c = sp["waist"] * puff, sp["chest"] * puff
    return [(w * 1.02, bottom), (w, bottom + 0.08), (c * 0.97, 0.5), (c, 0.57), (c * 0.86, 0.635), (c * 0.45, top - 0.005), (0.0, top)]


def torso(name, sp, col, rig, puff=1.0, fn=None, top=0.675, bottom=0.34, depth=0.8):
    o = lathe(name, torso_pts(sp, puff, top, bottom), col, rig, seg=16)
    bc._apply(o, (1, depth, 1))
    if fn:
        repaint(o, fn)
    return o


def hips(name, sp, col, rig, puff=1.0):
    w = sp["waist"] * 1.02 * puff
    o = lathe(name, [(w * 0.92, 0.28), (w, 0.31), (w * 1.02, 0.37), (w * 0.95, 0.41), (0.0, 0.415)], col, rig, seg=16)
    bc._apply(o, (1, 0.82, 1))
    return o


def sleeve(side, arm, col, length=0.24, r=0.05, cuff=None):
    cone(f"Sleeve{side}", r * 0.86, r, length, (0, 0, -length / 2), col, arm, verts=12)
    if cuff:
        tor(f"Cuff{side}", r * 0.92, r * 0.28, (0, 0, -length), cuff, arm, seg=12)


def pants(side, leg, col, length=LEG_LEN - 0.03, r=0.064):
    cone(f"Pant{side}", r * 0.82, r, length, (0, 0, -length / 2), col, leg, verts=12)


def shoes(side, leg, col, sole="#F4EEE2", boot=0.0):
    z = -LEG_LEN + 0.03
    sph(f"Shoe{side}", 0.058, (0, 0.03, z), col, leg, scale=(1, 1.55, 0.62), seg=14, rings=8)
    if sole:
        sph(f"Sole{side}", 0.06, (0, 0.03, z - 0.018), sole, leg, scale=(1.02, 1.6, 0.25), seg=14, rings=6)
    if boot:
        cone(f"Boot{side}", 0.058, 0.066, boot, (0, 0, z + boot / 2), col, leg, verts=12)
        tor(f"BootCuff{side}", 0.066, 0.016, (0, 0, z + boot), shade(col, 1.25), leg, seg=12)


# ------------------------------------------------------------------ the always-visible body
def body(sp):
    root = bpy.data.objects.new(f"player_{sp['id']}", None)
    bpy.context.collection.objects.link(root)
    rig = pivot("Rig", (0, 0, 0), root)
    P = dict(root=root, rig=rig)
    with tagged("Body"):
        cone("Neck", 0.042, 0.042, 0.08, (0, 0, NECK_Z - 0.01), sp["skin"], rig, verts=10)
        for side, s in (("L", -1), ("R", 1)):
            arm = pivot(f"Arm{side}", (s * sp["shoulder"], 0, SHOULDER_Z), rig, rot=(0, -s * 0.12, 0))
            cone(f"Fore{side}", 0.034, 0.04, 0.24, (0, 0, -0.12), sp["skin"], arm, verts=10)
            sph(f"Hand{side}", 0.045, (0, 0.006, -0.265), sp["skin"], arm, seg=12, rings=8)
            leg = pivot(f"Leg{side}", (s * 0.072, 0, HIP_Z), rig)
            cone(f"Shin{side}", 0.038, 0.048, LEG_LEN - 0.04, (0, 0, -(LEG_LEN - 0.04) / 2), sp["skin"], leg, verts=10)
            P[f"Arm{side}"] = arm
            P[f"Leg{side}"] = leg
        # head, face and hair: the customers' builder (same eyes, brows, blush, smile)
        hsp = dict(sp, body="slim", blush=True)
        G = bc.head(rig, {"bt": NECK_Z}, hsp, HR)
        bc.face(G, hsp)
        for s in (-1, 1):  # small human ears
            sph(f"Ear{s}", HR * 0.17, (s * G["hx"] * 0.97, -HR * 0.05, G["cz"] - HR * 0.05), sp["skin"], G["hp"],
                scale=(0.5, 0.8, 1), seg=10, rings=7)
        bc.hair(G, hsp)
        if sp.get("lashes"):
            for s in (-1, 1):
                x = s * G["hx"] * 0.4
                cone(f"Lash{s}", HR * 0.05, 0.0, HR * 0.16, (x + s * HR * 0.13, bc.surf(G, x, G["ez"]) - HR * 0.02, G["ez"] + HR * 0.13),
                     "#2A1A14", G["hp"], rot=(0, s * 0.9, 0), verts=5)
    P["G"] = G
    P["Head"] = G["hp"]
    return P


# ------------------------------------------------------------------ outfits
def outfit_base(sp, P):
    torso("Tee", sp, sp["tee"], P["rig"])
    hips("Jeans", sp, "#3E5A86", P["rig"])
    for side in ("L", "R"):
        sleeve(side, P[f"Arm{side}"], sp["tee"], length=0.1)
        pants(side, P[f"Leg{side}"], "#3E5A86")
        shoes(side, P[f"Leg{side}"], "#F4EEE2", sole="#C9573F")


def outfit_cafe(sp, P):
    rig = P["rig"]
    torso("Shirt", sp, "#F4EEE2", rig)
    hips("Trousers", sp, "#2F2A28", rig)
    # barista apron: a bib on the chest and a wider skirt from the waist, each hugging the shirt
    for name, w, z0, z1 in (("ApronBib", 0.1, 0.5, 0.6), ("ApronSkirt", 0.17, 0.29, 0.5)):
        zc = (z0 + z1) / 2
        cube(name, (w, 0.012, z1 - z0), (0, torso_y(sp, 0, zc) + 0.008, zc), "#6B4430", rig, bevel=0.005)
    cube("ApronPocket", (0.08, 0.008, 0.05), (0, torso_y(sp, 0, 0.42) + 0.017, 0.42), "#5A3826", rig, bevel=0.003)
    for s in (-1, 1):  # neck straps
        cone(f"ApronStrap{s}", 0.006, 0.006, 0.09, (s * 0.04, torso_y(sp, 0.04, 0.63) * 0.7, 0.64), "#6B4430", rig,
             rot=(0.5, s * -0.3, 0), verts=4)
    tor("ApronTie", sp["waist"] * 1.02, 0.008, (0, 0, 0.5), "#6B4430", rig, scale=(1, 0.8, 1), seg=16)
    for side in ("L", "R"):
        sleeve(side, P[f"Arm{side}"], "#F4EEE2", length=0.13, cuff="#E8DFCC")  # rolled up
        pants(side, P[f"Leg{side}"], "#2F2A28")
        shoes(side, P[f"Leg{side}"], "#7A4A2E", sole="#3B2A20")


def torso_y(sp, x, z, puff=1.0):
    """Front surface (y > 0) of the torso at (x, z): to stick prints and buttons on the shirt."""
    pts = torso_pts(sp, puff)
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        if z0 <= z <= z1:
            r = r0 + (r1 - r0) * (z - z0) / max(z1 - z0, 1e-6)
            return math.sqrt(max(r * r - x * x, 0.0)) * 0.8
    return 0.0


def outfit_beach(sp, P):
    rig, G = P["rig"], P["G"]
    torso("Hawaiian", sp, "#2F9E95", rig)
    # the print: a few flowers on the front and the back
    for k, (fx, fz) in enumerate([(0.06, 0.56), (-0.07, 0.48), (0.04, 0.4), (-0.03, 0.6), (0.09, 0.45)]):
        col = "#FFD45A" if k % 2 else "#F28AA0"
        for side in (1, -1):
            x = fx * side
            y = side * (torso_y(sp, x, fz) + 0.002)
            sph(f"Flower{k}{side}", 0.02, (x, y, fz - (0.03 if side < 0 else 0)), col, rig, scale=(1, 0.35, 1))
    hips("Shorts", sp, "#F2C14E", rig)
    for side in ("L", "R"):
        sleeve(side, P[f"Arm{side}"], "#2F9E95", length=0.1)
        pants(side, P[f"Leg{side}"], "#F2C14E", length=0.12, r=0.068)
        shoes(side, P[f"Leg{side}"], "#E0703C", sole="#F4EEE2")
    # sunglasses
    hp, ez, ex = G["hp"], G["ez"], G["hx"] * 0.4
    for x in (-ex, ex):
        sph(f"Shade{x:.3f}", HR * 0.21, (x, bc.surf(G, x, ez) + HR * 0.04, ez), "#141418", hp, scale=(1.25, 0.3, 0.85))
    cube("ShadeBar", (ex * 2.3, HR * 0.05, HR * 0.05), (0, bc.surf(G, 0, ez) + HR * 0.06, ez + HR * 0.08), "#141418", hp)

def outfit_chalet(sp, P):
    rig, G = P["rig"], P["G"]

    torso("Sweater", sp, "#B8432E", rig, puff=1.1, bottom=0.31)
    for k, z in enumerate((0.55, 0.47)):  # two knitted bands
        R = torso_y(sp, 0, z, 1.1) / 0.8
        tor(f"Knit{k}", R + 0.004, 0.011, (0, 0, z), "#F4EEE2", rig, scale=(1, 0.8, 0.7))
    hips("WoolTrousers", sp, "#5A4636", rig)
    tor("Scarf", 0.07, 0.03, (0, 0.0, 0.665), "#E0A93C", rig, seg=16, scale=(1, 0.9, 0.8))
    cube("ScarfTail", (0.05, 0.02, 0.16), (0.05, sp["chest"] * 0.86 + 0.012, 0.56), "#E0A93C", rig, rot=(0.1, 0.12, 0), bevel=0.008)
    for side in ("L", "R"):
        sleeve(side, P[f"Arm{side}"], "#B8432E", length=0.24, r=0.056, cuff="#F4EEE2")
        pants(side, P[f"Leg{side}"], "#5A4636")
        shoes(side, P[f"Leg{side}"], "#4A3428", sole=None, boot=0.1)
    bc.hat(G, dict(hat="beanie", hat_col="#2E5E8C", hat_accent="#F4EEE2"))


def outfit_fair(sp, P):
    rig, G = P["rig"], P["G"]
    # ringmaster's jacket: red with cream lapels, gold buttons, a gold bow tie and a boater
    torso("Jacket", sp, "#D6453D", rig, puff=1.04)
    for s in (-1, 1):
        x = s * 0.045
        cube(f"Lapel{s}", (0.035, 0.012, 0.13), (x, torso_y(sp, x, 0.58, 1.04) + 0.004, 0.58), "#FBF1DC", rig, rot=(0, s * 0.25, 0))
    for k, z in enumerate((0.5, 0.44, 0.38)):
        sph(f"Button{k}", 0.012, (0, torso_y(sp, 0, z, 1.04) + 0.006, z), "#E0A93C", rig)
    hips("BlackTrousers", sp, "#2A2430", rig)
    fy = torso_y(sp, 0, 0.655, 1.04) + 0.015
    for s in (-1, 1):
        cone(f"Bow{s}", 0.028, 0.0, 0.045, (s * 0.022, fy, 0.655), "#E0A93C", rig, rot=(0, s * -1.57, 0), scale=(1, 0.55, 1), verts=8)
    sph("BowKnot", 0.012, (0, fy + 0.004, 0.655), "#B8862A", rig)
    for side in ("L", "R"):
        sleeve(side, P[f"Arm{side}"], "#D6453D", length=0.23, cuff="#FBF1DC")
        pants(side, P[f"Leg{side}"], "#2A2430")
        shoes(side, P[f"Leg{side}"], "#1E1A18", sole="#3B2A20")
    bc.hat(G, dict(hat="straw", hat_col="#E8C877", hat_accent="#D6453D"))

def outfit_pirate(sp, P):
    rig, G = P["rig"], P["G"]
    torso("PirateShirt", sp, "#F4EEE2", rig)
    hips("PirateTrousers", sp, "#5A4636", rig)
    # open vest: two thin panels on the sides of the chest (the shirt shows in the middle), one on the back
    for s in (-1, 1):
        x = s * 0.088
        cube(f"Vest{s}", (0.07, 0.01, 0.24), (x, torso_y(sp, x, 0.5) + 0.004, 0.5), "#3B2A20", rig, rot=(0, s * 0.45, 0), bevel=0.004)
    cube("VestBack", (0.2, 0.01, 0.25), (0, -torso_y(sp, 0, 0.5) - 0.004, 0.5), "#3B2A20", rig, bevel=0.004)
    tor("Sash", sp["waist"] * 1.05, 0.022, (0, 0, 0.37), "#C9302C", rig, scale=(1, 0.82, 1), seg=16)
    for side in ("L", "R"):
        sleeve(side, P[f"Arm{side}"], "#F4EEE2", length=0.22, r=0.055)
        pants(side, P[f"Leg{side}"], "#5A4636")
        shoes(side, P[f"Leg{side}"], "#1E1A18", sole=None, boot=0.17)
    bc.hat(G, dict(hat="bandana", hat_col="#C9302C", bandana_dots=True))


def outfit_castle(sp, P):
    rig = P["rig"]
    torso("Tunic", sp, "#2A2430", rig)
    hips("TunicTrousers", sp, "#2A2430", rig)
    # cape: an open cone behind the back, high collar
    o = cone("Cape", 0.24, 0.13, 0.56, (0, -0.02, 0.36), "#3A2350", rig, verts=18)
    bc.cut(o, (0, 0.03, 0.36), (0, 1, 0))
    cone("Collar", 0.1, 0.085, 0.07, (0, -0.02, 0.69), "#5A2A6E", rig, verts=14)
    sph("Clasp", 0.016, (0, sp["chest"] * 0.45 * 0.8 + 0.03, 0.655), "#E0A93C", rig, seg=8, rings=6)
    for side in ("L", "R"):
        sleeve(side, P[f"Arm{side}"], "#2A2430", length=0.23)
        pants(side, P[f"Leg{side}"], "#2A2430")
        shoes(side, P[f"Leg{side}"], "#1E1A18", sole=None, boot=0.12)
    # lantern in the right hand: an iron cage and a warm glowing heart
    arm = P["ArmR"]
    cone("LanternTop", 0.03, 0.012, 0.025, (0, 0.05, -0.31), "#2A2420", arm, verts=8)
    sph("LanternLight", 0.022, (0, 0.05, -0.345), "#FFC46A", arm, kind="glow", seg=10, rings=8)
    for k in range(4):
        a = k / 4 * math.tau + math.pi / 4
        cone(f"LanternBar{k}", 0.003, 0.003, 0.05, (math.cos(a) * 0.026, 0.05 + math.sin(a) * 0.026, -0.345), "#2A2420", arm, verts=4)
    cone("LanternBase", 0.028, 0.03, 0.012, (0, 0.05, -0.373), "#2A2420", arm, verts=8)
    cone("LanternHandle", 0.004, 0.004, 0.06, (0, 0.03, -0.29), "#2A2420", arm, rot=(0.6, 0, 0), verts=4)


BUILDERS = dict(base=outfit_base, cafe=outfit_cafe, beach=outfit_beach, chalet=outfit_chalet, fair=outfit_fair,
                pirate=outfit_pirate, castle=outfit_castle)


# ------------------------------------------------------------------ join per (outfit, part, material)
def join_tagged():
    groups = {}
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or o.name in ("Mouth", "Eyes"):
            continue
        key = TAG.get(o.name, "Body")
        part = o.parent.name if o.parent else "Root"
        groups.setdefault((key, part, o.data.materials[0].name), []).append(o)
    for (key, part, mname), objs in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        prefix = "Body" if key == "Body" else f"O_{key}"
        suffix = "" if mname == "toon" else "_" + mname.replace("#", "")
        bpy.context.view_layer.objects.active.name = f"{prefix}__{part}{suffix}"


# ------------------------------------------------------------------ clips
def animate(P):
    root, head = P["root"], P["Head"]
    arm_l, arm_r, leg_l, leg_r = P["ArmL"], P["ArmR"], P["LegL"], P["LegR"]
    eyes = bpy.data.objects.get("Eyes")
    mouth = bpy.data.objects.get("Mouth")
    objs = [o for o in (root, head, arm_l, arm_r, leg_l, leg_r, eyes, mouth) if o is not None]
    base = {o.name: (tuple(o.location), tuple(o.rotation_euler), tuple(o.scale)) for o in objs}

    def blink(o, S, at, T):
        b = (at // 2) * 2
        kf(o, 0, scale=S)
        kf(o, b, scale=S)
        kf(o, b + 2, scale=(S[0], S[1], S[2] * 0.1))
        kf(o, b + 4, scale=S)
        kf(o, T, scale=S)

    def idle(o, L, R, S):
        T = 72
        if o is root:  # breathing
            kf(o, 0, loc=L, rot=R, scale=S)
            kf(o, T // 2, loc=L, rot=R, scale=(S[0] * 1.01, S[1] * 1.01, S[2] * 1.02))
            kf(o, T, loc=L, rot=R, scale=S)
        elif o is head:  # looks around: left, back, right, back
            kf(o, 0, rot=R)
            kf(o, 14, rot=add(R, (0.05, 0, 0.45)))
            kf(o, 26, rot=add(R, (0.05, 0, 0.45)))
            kf(o, 36, rot=R)
            kf(o, 48, rot=add(R, (-0.04, 0, -0.4)))
            kf(o, 60, rot=add(R, (-0.04, 0, -0.4)))
            kf(o, T, rot=R)
        elif o in (arm_l, arm_r):
            sd = -1 if o is arm_l else 1
            kf(o, 0, rot=R)
            kf(o, T // 2, rot=add(R, (0.06, -sd * 0.05, 0)))
            kf(o, T, rot=R)
        elif o in (leg_l, leg_r):
            kf(o, 0, rot=R)
            kf(o, T, rot=R)
        elif o is eyes:
            blink(o, S, 40, T)
        elif o is mouth:
            kf(o, 0, scale=S)
            kf(o, T, scale=S)

    def gait(g, lean, bob, arm_k, knee_lift):
        T = g["frames"]
        sw = g["swing"]

        def fn(o, L, R, S):
            if o is root:
                for f in range(0, T + 1, 2):
                    ph = f / T * math.tau
                    # down at each contact (0, T/2), up when passing (T/4, 3T/4)
                    up = bob * (0.5 - 0.5 * math.cos(2 * ph))
                    kf(o, f, loc=add(L, (0, 0, up)), rot=add(R, (lean, 0, 0.03 * math.sin(ph))), scale=S)
            elif o in (leg_l, leg_r):
                sgn = 1 if o is leg_l else -1
                for f in range(0, T + 1, 2):
                    ph = f / T * math.tau
                    a = sgn * sw * math.sin(ph)
                    kf(o, f, rot=add(R, (a, 0, 0)))
            elif o in (arm_l, arm_r):
                sgn = -1 if o is arm_l else 1
                for f in range(0, T + 1, 2):
                    ph = f / T * math.tau
                    kf(o, f, rot=add(R, (sgn * sw * arm_k * math.sin(ph) - knee_lift, 0, 0)))
            elif o is head:
                for f in range(0, T + 1, 4):
                    ph = f / T * math.tau
                    kf(o, f, rot=add(R, (-lean * 0.6, 0, -0.04 * math.sin(ph))))
            elif o is eyes:
                blink(o, S, int(T * 0.6), T)
            elif o is mouth:
                kf(o, 0, scale=S)
                kf(o, T, scale=S)
        return fn

    def wave(o, L, R, S):
        T = 40
        if o is root:
            kf(o, 0, loc=L, rot=R, scale=S)
            kf(o, 6, loc=L, rot=R, scale=(S[0] * 1.03, S[1] * 1.03, S[2] * 0.96))
            kf(o, 12, loc=add(L, (0, 0, 0.03)), rot=R, scale=(S[0] * 0.98, S[1] * 0.98, S[2] * 1.03))
            kf(o, 18, loc=L, rot=R, scale=S)
            kf(o, T, loc=L, rot=R, scale=S)
        elif o is arm_r:  # up and out, then a friendly wave
            kf(o, 0, rot=R)
            up = (R[0], -2.55, R[2])
            kf(o, 8, rot=up)
            for i, f in enumerate((12, 16, 20, 24, 28)):
                kf(o, f, rot=(R[0], -2.55 + (0.35 if i % 2 == 0 else -0.1), R[2]))
            kf(o, 32, rot=up)
            kf(o, T, rot=R)
        elif o is head:
            kf(o, 0, rot=R)
            kf(o, 10, rot=add(R, (-0.12, 0, 0.12)))
            kf(o, 30, rot=add(R, (-0.12, 0, 0.12)))
            kf(o, T, rot=R)
        elif o is mouth:
            kf(o, 0, scale=S)
            kf(o, 8, scale=(S[0] * 1.5, S[1], S[2] * 2.0))
            kf(o, 32, scale=(S[0] * 1.5, S[1], S[2] * 2.0))
            kf(o, T, scale=S)
        elif o is eyes:  # happy squint
            kf(o, 0, scale=S)
            kf(o, 8, scale=(S[0] * 1.05, S[1], S[2] * 0.35))
            kf(o, 32, scale=(S[0] * 1.05, S[1], S[2] * 0.35))
            kf(o, T, scale=S)
        elif o in (arm_l, leg_l, leg_r):
            kf(o, 0, rot=R)
            kf(o, T, rot=R)

    def enter(o, L, R, S):
        # anticipation, a little hop forward with arms swinging, then lands leaning in
        T = 20
        if o is root:
            kf(o, 0, loc=L, rot=R, scale=S)
            kf(o, 5, loc=L, rot=add(R, (-0.15, 0, 0)), scale=(S[0] * 1.06, S[1] * 1.06, S[2] * 0.9))
            kf(o, 11, loc=add(L, (0, 0.12, 0.12)), rot=add(R, (-0.25, 0, 0)), scale=(S[0] * 0.95, S[1] * 0.95, S[2] * 1.08))
            kf(o, 16, loc=add(L, (0, 0.22, 0)), rot=add(R, (-0.2, 0, 0)), scale=(S[0] * 1.04, S[1] * 1.04, S[2] * 0.94))
            kf(o, T, loc=add(L, (0, 0.24, 0)), rot=add(R, (-0.18, 0, 0)), scale=S)
        elif o in (arm_l, arm_r):
            kf(o, 0, rot=R)
            kf(o, 5, rot=add(R, (-0.7, 0, 0)))
            kf(o, 11, rot=add(R, (1.1, 0, 0)))
            kf(o, T, rot=add(R, (0.4, 0, 0)))
        elif o in (leg_l, leg_r):
            sgn = 1 if o is leg_l else -1
            kf(o, 0, rot=R)
            kf(o, 11, rot=add(R, (sgn * 0.5, 0, 0)))
            kf(o, T, rot=R)
        elif o is head:
            kf(o, 0, rot=R)
            kf(o, T, rot=add(R, (0.1, 0, 0)))
        elif o in (eyes, mouth):
            kf(o, 0, scale=S)
            kf(o, T, scale=S)

    clips = (("idle", idle), ("walk", gait(WALK, -0.06, 0.018, 0.9, 0.0)), ("run", gait(RUN, -0.2, 0.05, 1.1, -0.35)),
             ("wave", wave), ("enter", enter))
    for clip_name, fn in clips:
        for o in objs:
            if o.animation_data is None:
                o.animation_data_create()
            act = bpy.data.actions.new(f"{clip_name}_{o.name}")
            act.use_fake_user = True
            o.animation_data.action = act
            L, R, S = base[o.name]
            fn(o, L, R, S)
            o.location, o.rotation_euler, o.scale = L, R, S
            tr = o.animation_data.nla_tracks.new()
            tr.name = clip_name
            tr.strips.new(clip_name, 0, act)
            o.animation_data.action = None


# ------------------------------------------------------------------ build
def build(sp):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bc._M.clear()
    TAG.clear()
    bpy.context.scene.render.fps = FPS
    P = body(sp)
    for key in OUTFITS:
        with tagged(key):
            BUILDERS[key](sp, P)
    join_tagged()
    animate(P)
    bpy.context.scene.frame_set(0)
    os.makedirs(RAW_DIR, exist_ok=True)
    raw = os.path.join(RAW_DIR, f"player_{sp['id']}_raw.glb")
    kw = dict(filepath=raw, export_format='GLB', export_animation_mode='NLA_TRACKS', export_extras=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_frame_step=2, export_optimize_animation_size=True, export_texcoords=False)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    tris = {}
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            n = sum(len(p.vertices) - 2 for p in o.data.polygons)
            key = o.name.split("__")[0]
            tris[key] = tris.get(key, 0) + n
    return raw, tris


def main():
    for g in GENDERS.values():
        raw, tris = build(dict(g))
        face = tris.get("Eyes", 0) + tris.get("Mouth", 0)
        worst = tris.get("Body", 0) + face + max(v for k, v in tris.items() if k.startswith("O_"))
        log(f"{os.path.basename(raw)}: {os.path.getsize(raw) // 1024} KB raw, body {tris.get('Body', 0)} tris, "
            f"worst visible {worst} tris, per outfit {dict((k, v) for k, v in tris.items() if k != 'Body')}")
    log(f"gait: walk {stride(WALK):.3f} heights per {WALK['frames']} frames, run {stride(RUN):.3f} per {RUN['frames']} frames")


if __name__ == "__main__":
    main()
