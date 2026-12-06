# Aguamesa - loc_fair / loc_pirate / loc_castle (Blender 5.2, headless)
# Run:  blender.exe --background --python build_loc_themed.py
#
# Same contract and same pipeline as build_loc_cafe.py (whose helpers are reused):
#   - markers GLASS_ANCHOR / CAMERA_POS / CAMERA_TARGET / UI_DIALOGUE_ANCHOR / UI_STREAK_ANCHOR
#   - CHALKBOARD (repainted by Three.js) and CANDLE_FLAME_n (flicker) kept separate
#   - every other mesh joined per material (1 draw call per material)
#   - procedural PBR (wood, planks, stone, plaster, brass) baked by Cycles into small WebP
#     textures: albedo x ambient occlusion, normal map, roughness map
# Same layout as the cafe so the gameplay camera, the customers' spots and the speech
# bubble work unchanged: counter in front (top at z=0), customers on the back-bar floor,
# chalkboard on the right of the back wall (screen right), props on the left.
import bpy
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {"__name__": "aguamesa_themed", "__file__": os.path.join(HERE, "build_loc_cafe.py")}
exec(open(os.path.join(HERE, "build_loc_cafe.py"), encoding="utf-8").read(), ns)
box, cyl, cone, sphere, torus, plane, empty = (ns[k] for k in ("box", "cyl", "cone", "sphere", "torus", "plane", "empty"))
finish, log = ns["finish"], ns["log"]
# decor kit (blender/decor_kit.py, loaded by build_loc_cafe.py)
(tier, picture, mirror, plant, flower_vase, books, cat, parrot, crab, fishbowl, string_lights, bunting, neon,
 candelabra, cobweb, wall_clock, tube, polyline, join_all, cabinet) = (ns[k] for k in (
    "tier", "picture", "mirror", "plant", "flower_vase", "books", "cat", "parrot", "crab", "fishbowl", "string_lights",
    "bunting", "neon", "candelabra", "cobweb", "wall_clock", "tube", "polyline", "join_all", "cabinet"))
TOP = {}  # the counter-top material of the room being built (baked alone, crisp)

ns["PALETTE"].update({
    # pirate ship
    "deck": ("#5B3A22", 0.8, 0.0, 0.0),
    "hull": ("#3E2716", 0.85, 0.0, 0.0),
    "rope": ("#B79A62", 0.95, 0.0, 0.0),
    "hoop": ("#2C2A28", 0.5, 0.85, 0.0),
    "sea_night": ("#0E2A44", 0.2, 0.0, 0.45),
    "lantern": ("#FFB85C", 0.3, 0.0, 6.0),
    "gold": ("#E5B84A", 0.25, 1.0, 0.0),
    "sail": ("#E8DCC0", 0.9, 0.0, 0.0),
    # haunted castle
    "stone": ("#5D5A63", 0.9, 0.0, 0.0),
    "stone_dark": ("#3A3740", 0.9, 0.0, 0.0),
    "oak": ("#3B2A20", 0.8, 0.0, 0.0),
    "banner": ("#7A1E2A", 0.9, 0.0, 0.0),
    "ghost_moon": ("#B8F5C8", 0.5, 0.0, 1.8),
    "night_green": ("#0F2A26", 0.2, 0.0, 0.4),
    "potion_green": ("#56E08A", 0.15, 0.0, 1.6),
    "potion_purple": ("#A86BFF", 0.15, 0.0, 1.6),
    "bone": ("#E8E0C8", 0.6, 0.0, 0.0),
    "cobweb": ("#D9D9E0", 0.9, 0.0, 0.3),
    # funfair
    "booth": ("#2F7F86", 0.85, 0.0, 0.0),
    "booth_wood": ("#C9874A", 0.75, 0.0, 0.0),
    "stripe_red": ("#D6453D", 0.8, 0.0, 0.0),
    "stripe_cream": ("#F4E6C8", 0.8, 0.0, 0.0),
    "marquee": ("#FFD27A", 0.3, 0.0, 7.0),
    "plush_pink": ("#F29BB8", 0.95, 0.0, 0.0),
    "plush_blue": ("#7FB6F2", 0.95, 0.0, 0.0),
    "plush_yellow": ("#F2D36B", 0.95, 0.0, 0.0),
    "balloon_red": ("#E8423A", 0.25, 0.0, 0.3),
    "balloon_teal": ("#3FC1B0", 0.25, 0.0, 0.3),
    "popcorn": ("#FFF1C2", 0.9, 0.0, 0.0),
    # beach bar (tiki)
    "bamboo": ("#C9A25A", 0.6, 0.0, 0.0),
    "thatch": ("#A8843E", 0.95, 0.0, 0.0),
    "sand": ("#D9C08A", 0.95, 0.0, 0.0),
    "tiki": ("#7A4E2A", 0.75, 0.0, 0.0),
    "coconut": ("#6B4226", 0.85, 0.0, 0.0),
    "leaf": ("#3F8A3A", 0.7, 0.0, 0.0),
    "surf_board": ("#3FB2A0", 0.35, 0.0, 0.0),
    "surf_stripe": ("#F28A4A", 0.35, 0.0, 0.0),
    "torch_flame": ("#FF9A3A", 0.3, 0.0, 8.0),
    "shell_pink": ("#F2C2A8", 0.5, 0.0, 0.0),
    "ocean_night": ("#0F3A5A", 0.15, 0.0, 0.5),
    "lantern_pink": ("#FF8FB3", 0.3, 0.0, 5.0),
    "lantern_teal": ("#5FE3C8", 0.3, 0.0, 5.0),
    # mountain chalet
    "log": ("#8A5A34", 0.8, 0.0, 0.0),
    "log_end": ("#C99A64", 0.85, 0.0, 0.0),
    "pine": ("#B8875A", 0.7, 0.0, 0.0),
    "fieldstone": ("#7E7468", 0.95, 0.0, 0.0),
    "fire": ("#FF7A2A", 0.3, 0.0, 9.0),
    "ember": ("#FFB84A", 0.3, 0.0, 6.0),
    "snow": ("#F4F8FF", 0.6, 0.0, 0.4),
    "night_snow": ("#1A2A4A", 0.2, 0.0, 0.4),
    "wool_red": ("#B8322B", 0.95, 0.0, 0.0),
    "wool_cream": ("#F4E6C8", 0.95, 0.0, 0.0),
    "antler": ("#E2CFA8", 0.6, 0.0, 0.0),
    "ski_red": ("#D6453D", 0.35, 0.0, 0.0),
    "cocoa": ("#5A3A22", 0.4, 0.0, 0.0),
})


def shell(wall, wall_kind_mat, counter, counter_front, floor):
    box("Floor", (2.6, 2.0, 0.04), (0, -0.1, -0.92), floor)
    box("BackBarFloor", (2.4, 0.9, 0.04), (0, -0.5, -0.36), floor)
    box("BackWall", (2.6, 0.08, 2.2), (0, -0.96, 0.6), wall)
    box("SideWallL", (0.08, 1.4, 2.2), (-1.3, -0.3, 0.6), wall_kind_mat)
    box("SideWallR", (0.08, 1.4, 2.2), (1.3, -0.3, 0.6), wall_kind_mat)
    # The counter top gets its own material so its baked wood is crisp (it was sharing one
    # texture atlas with every other object of the same material, hence the smeared look).
    top = f"{counter}_top"
    ns["PALETTE"][top] = ns["PALETTE"][counter]
    TOP["name"] = top
    box("CounterTop", (1.5, 0.46, 0.06), (0, 0.12, -0.03), top, bevel=0.012)
    box("CounterLip", (1.52, 0.04, 0.05), (0, 0.35, -0.045), counter_front, bevel=0.01)
    box("CounterFront", (1.46, 0.05, 0.86), (0, 0.33, -0.48), counter_front, bevel=0.008)
    cyl("Coaster", 0.05, 0.004, (0, 0, 0.002), "coaster", verts=20)


def chalkboard(frame="chalk_frame", y=-0.91):
    # y: depth of the board frame (the chalet's log wall sticks out, so its board hangs in front)
    cx, cz = -0.33, 0.56
    box("ChalkFrame", (0.46, 0.04, 0.38), (cx, y, cz), frame, bevel=0.008)
    plane("CHALKBOARD", 0.41, 0.335, (cx, y + 0.025, cz), "chalkboard", rot=(-math.pi / 2, 0, 0))
    return cx, cz


def candles(spots, dish="brass"):
    for k, (x, y, z) in enumerate(spots):
        cyl(f"Candle{k}", 0.016, 0.07, (x, y, z + 0.035), "wax", verts=10)
        cyl(f"CandleDish{k}", 0.03, 0.008, (x, y, z + 0.004), dish, verts=14)
        sphere(f"CANDLE_FLAME_{k}", 0.01, (x, y, z + 0.085), "flame", scale=(1, 1, 1.8), seg=8, rings=6)


def markers(cx, cz):
    empty("GLASS_ANCHOR", (0, 0, 0))
    empty("CAMERA_POS", (0, 1.7, 1.0))
    empty("CAMERA_TARGET", (0, -0.5, 0.5))
    empty("UI_DIALOGUE_ANCHOR", (0.3, -0.65, 0.55))
    empty("UI_STREAK_ANCHOR", (cx, -0.86, cz + 0.12))


def barrel(name, x, y, z, r=0.11, h=0.24):
    cyl(f"{name}", r, h, (x, y, z + h / 2), "hull", verts=16, bevel=0.004)
    for k, dz in enumerate((0.03, h / 2, h - 0.03)):
        torus(f"{name}Hoop{k}", r + 0.002, 0.006, (x, y, z + dz), "hoop")


def round_window(name, x, z, r, pane, moon, frame):
    torus(f"{name}Frame", r, 0.025, (x, -0.9, z), frame, rot=(math.pi / 2, 0, 0))
    bpy.ops.mesh.primitive_circle_add(vertices=24, radius=r - 0.01, fill_type='NGON', location=(x, -0.915, z),
                                      rotation=(math.pi / 2, 0, 0))
    finish(bpy.context.active_object, f"{name}Pane", pane)
    sphere(f"{name}Moon", r * 0.28, (x + r * 0.3, -0.91, z + r * 0.3), moon)


# ------------------------------------------------------------------ the three rooms
def pirate():
    shell("deck", "hull", "deck", "hull", "deck")
    for i in range(7):  # hull planks on the back wall
        box(f"Plank{i}", (2.6, 0.02, 0.012), (0, -0.915, -0.1 + i * 0.22), "hull")
    for k, x in enumerate((-0.9, 0.0, 0.9)):  # deck beams overhead
        box(f"Beam{k}", (0.08, 1.6, 0.1), (x, -0.2, 1.6), "hull", bevel=0.01)
    cx, cz = chalkboard("hull")
    round_window("PortholeA", -0.33, 1.05, 0.15, "sea_night", "moon", "brass")
    round_window("PortholeB", 0.75, 0.9, 0.13, "sea_night", "moon", "brass")
    # ship's wheel on the wall, behind the customer (screen left)
    wx, wz = 0.35, 0.82
    torus("WheelRim", 0.2, 0.018, (wx, -0.88, wz), "deck", rot=(math.pi / 2, 0, 0))
    cyl("WheelHub", 0.04, 0.05, (wx, -0.87, wz), "brass", rot=(math.pi / 2, 0, 0))
    for k in range(8):
        a = k / 8 * math.tau
        cyl(f"Spoke{k}", 0.009, 0.5, (wx, -0.875, wz), "deck", rot=(math.pi / 2, a, 0), verts=8)
        sphere(f"Knob{k}", 0.018, (wx + math.cos(a) * 0.25, -0.875, wz + math.sin(a) * 0.25), "deck", scale=(1, 1, 1.4))
    # barrels, rope coils, treasure chest, hanging lantern
    barrel("BarrelA", 0.62, -0.75, -0.34)
    barrel("BarrelB", 0.86, -0.7, -0.34)
    barrel("BarrelC", 0.74, -0.72, -0.1, r=0.09, h=0.2)
    for k, (x, y) in enumerate(((-0.55, 0.05), (0.55, 0.12))):
        for j in range(3):
            torus(f"Rope{k}_{j}", 0.05 - j * 0.012, 0.009, (x, y, 0.01 + j * 0.016), "rope")
    box("Chest", (0.2, 0.13, 0.1), (-0.5, -0.02, 0.05), "deck", bevel=0.01)
    cyl("ChestLid", 0.065, 0.2, (-0.5, -0.02, 0.1), "deck", rot=(0, math.pi / 2, 0), verts=12)
    for x in (-0.58, -0.42):
        box(f"ChestBand{x}", (0.02, 0.135, 0.18), (x, -0.02, 0.07), "gold")
    for k in range(5):
        sphere(f"Coin{k}", 0.012, (-0.4 + k * 0.025, 0.08, 0.004 + (k % 2) * 0.006), "gold", scale=(1, 1, 0.25))
    cyl("LanternChain", 0.004, 0.3, (0.0, -0.35, 1.45), "hoop", verts=6)
    cyl("LanternCage", 0.05, 0.12, (0.0, -0.35, 1.24), "hoop", verts=8)
    sphere("LanternGlow", 0.04, (0.0, -0.35, 1.24), "lantern")
    box("Sail", (0.5, 0.01, 0.3), (0.62, -0.9, 1.25), "sail")
    candles(((-0.28, 0.24, 0.0), (0.36, 0.2, 0.0)), dish="brass")
    markers(cx, cz)
    return {"deck": ("planks", 512, True), "hull": ("wood", 512, True), "brass": ("brass", 256, True),
            "rope": ("plaster", 128, False), "gold": ("brass", 128, False)}


def castle():
    shell("stone", "stone_dark", "oak", "stone_dark", "stone_dark")
    cx, cz = chalkboard("oak")
    # tall gothic window with a sickly green moon (screen right, above the board)
    wx, wz = -0.33, 0.98
    for s in (-1, 1):
        box(f"WinJamb{s}", (0.04, 0.07, 0.34), (wx + s * 0.17, -0.9, wz), "stone_dark", bevel=0.006)
    cone("WinArch", 0.2, 0.0, 0.22, (wx, -0.9, wz + 0.27), "stone_dark", rot=(math.pi / 2, 0, 0), verts=4)
    box("WinPane", (0.32, 0.01, 0.34), (wx, -0.915, wz), "night_green")
    sphere("Moon", 0.05, (wx + 0.06, -0.91, wz + 0.08), "ghost_moon")
    box("WinBarV", (0.012, 0.02, 0.34), (wx, -0.895, wz), "hoop")
    box("WinBarH", (0.32, 0.02, 0.012), (wx, -0.895, wz + 0.05), "hoop")
    # banners + potion shelf behind the customer (screen left)
    for k, x in enumerate((0.15, 0.85)):
        box(f"Banner{k}", (0.2, 0.012, 0.55), (x, -0.9, 0.95), "banner")
        cone(f"BannerTip{k}", 0.1, 0.0, 0.1, (x, -0.9, 0.62), "banner", rot=(math.pi, 0, 0), verts=3)
        box(f"BannerRod{k}", (0.26, 0.02, 0.02), (x, -0.88, 1.23), "gold")
    box("PotionShelf", (0.6, 0.18, 0.03), (0.5, -0.82, 0.55), "oak", bevel=0.005)
    for j in range(4):
        x = 0.27 + j * 0.15
        c = "potion_green" if j % 2 == 0 else "potion_purple"
        sphere(f"Potion{j}", 0.045, (x, -0.82, 0.615), c, seg=12, rings=8)
        cyl(f"PotionNeck{j}", 0.012, 0.05, (x, -0.82, 0.68), c, verts=8)
        cyl(f"PotionCork{j}", 0.014, 0.02, (x, -0.82, 0.715), "cork", verts=8)
    # iron chandelier with candles (lit by the client's warm lights)
    torus("Chandelier", 0.28, 0.012, (0, -0.35, 1.35), "hoop")
    for k in range(6):
        a = k / 6 * math.tau
        x, y = math.cos(a) * 0.28, -0.35 + math.sin(a) * 0.28
        cyl(f"ChCandle{k}", 0.012, 0.06, (x, y, 1.39), "wax", verts=8)
        sphere(f"ChFlame{k}", 0.009, (x, y, 1.43), "edison", scale=(1, 1, 1.6), seg=6, rings=4)
    # skull, cobweb corner, candelabra
    sphere("Skull", 0.05, (0.52, 0.05, 0.05), "bone", scale=(1, 1.1, 0.95))
    sphere("SkullJaw", 0.032, (0.52, 0.09, 0.02), "bone", scale=(1, 0.8, 0.6))
    for s in (-1, 1):
        sphere(f"SkullEye{s}", 0.013, (0.52 + s * 0.02, 0.095, 0.06), "iron")
    for k in range(4):
        cyl(f"Web{k}", 0.002, 0.5, (-1.05, -0.75, 1.45), "cobweb", rot=(0.4 * k, 0.6, 0), verts=4)
    candles(((-0.3, 0.22, 0.0), (0.32, 0.22, 0.0), (0.4, 0.14, 0.0)), dish="hoop")
    markers(cx, cz)
    return {"stone": ("brick", 512, True), "stone_dark": ("brick", 256, True), "oak": ("wood", 1024, True),
            "banner": ("plaster", 128, False), "gold": ("brass", 128, False)}


def fair():
    shell("booth", "booth", "booth_wood", "stripe_red", "deck")
    cx, cz = chalkboard("booth_wood")
    # striped awning across the top of the booth
    for k in range(13):
        x = -1.2 + k * 0.2
        box(f"Stripe{k}", (0.2, 0.5, 0.02), (x, -0.55, 1.45), "stripe_red" if k % 2 == 0 else "stripe_cream",
            rot=(-0.35, 0, 0))
        cone(f"Scallop{k}", 0.1, 0.0, 0.09, (x, -0.31, 1.33), "stripe_red" if k % 2 == 0 else "stripe_cream",
             rot=(math.pi, 0, 0), verts=12)
    # string of marquee bulbs (catenary) + round marquee frame around the board
    for k in range(15):
        u = k / 14
        x = -0.9 + u * 1.8
        z = 1.22 - math.sin(u * math.pi) * 0.12
        sphere(f"Bulb{k}", 0.018, (x, -0.3, z), "marquee", seg=8, rings=6)
    for k in range(12):
        a = k / 12 * math.tau
        sphere(f"FrameBulb{k}", 0.012, (cx + math.cos(a) * 0.26, -0.88, cz + math.sin(a) * 0.22), "marquee", seg=6, rings=4)
    # prize shelf with plush toys (screen left, behind the customer)
    for i, z in enumerate((0.45, 0.78)):
        box(f"PrizeShelf{i}", (0.7, 0.2, 0.03), (0.5, -0.82, z), "booth_wood", bevel=0.005)
        for j in range(3):
            x = 0.3 + j * 0.2
            c = ("plush_pink", "plush_blue", "plush_yellow")[(i + j) % 3]
            sphere(f"Plush{i}_{j}", 0.06, (x, -0.8, z + 0.075), c, scale=(1, 0.9, 0.95))
            sphere(f"PlushHead{i}_{j}", 0.042, (x, -0.78, z + 0.16), c)
            for s in (-1, 1):
                sphere(f"PlushEar{i}_{j}_{s}", 0.016, (x + s * 0.03, -0.78, z + 0.2), c)
                sphere(f"PlushEye{i}_{j}_{s}", 0.007, (x + s * 0.014, -0.742, z + 0.17), "iron", seg=6, rings=4)
    # balloons tied to the counter corner, popcorn box
    for k, (x, z, c) in enumerate(((-0.62, 0.55, "balloon_red"), (-0.5, 0.62, "balloon_teal"), (-0.7, 0.68, "balloon_teal"))):
        sphere(f"Balloon{k}", 0.07, (x, 0.1, z), c, scale=(1, 1, 1.18))
        cyl(f"BalloonString{k}", 0.002, z - 0.03, (x, 0.1, (z - 0.03) / 2), "iron", verts=4)
    box("PopcornBox", (0.08, 0.08, 0.12), (0.5, 0.05, 0.06), "stripe_red")
    for k in range(7):
        sphere(f"Popcorn{k}", 0.018, (0.48 + (k % 3) * 0.02, 0.04 + (k % 2) * 0.025, 0.13 + (k // 3) * 0.012), "popcorn",
               seg=6, rings=4)
    candles(((-0.28, 0.24, 0.0), (0.36, 0.22, 0.0)), dish="booth_wood")
    markers(cx, cz)
    return {"booth": ("plaster", 512, True), "booth_wood": ("wood", 512, True), "deck": ("planks", 512, True),
            "stripe_red": ("plaster", 128, False), "stripe_cream": ("plaster", 128, False)}


def beach():
    shell("thatch", "bamboo", "tiki", "bamboo", "sand")
    # bamboo poles in front of the counter and framing the back
    for i in range(14):
        cyl(f"Pole{i}", 0.03, 0.84, (-0.68 + i * 0.105, 0.37, -0.48), "bamboo", verts=10)
        for k in range(2):
            torus(f"PoleNode{i}{k}", 0.032, 0.006, (-0.68 + i * 0.105, 0.37, -0.75 + k * 0.3), "tiki")
    # big open window on the ocean at night, behind the customer (screen left)
    wx = 0.42
    box("OceanSky", (0.9, 0.01, 0.7), (wx, -0.92, 0.95), "sea_night")
    box("Ocean", (0.9, 0.012, 0.22), (wx, -0.915, 0.66), "ocean_night")
    sphere("Moon", 0.06, (wx + 0.22, -0.91, 1.12), "moon")
    for k, (dx, dz) in enumerate(((-0.3, 1.2), (-0.1, 1.08), (0.05, 1.22), (0.32, 0.98), (-0.25, 0.92))):
        sphere(f"Star{k}", 0.007, (wx + dx, -0.905, dz), "star", seg=6, rings=4)
    for k in range(5):  # moonlight sparkles on the water
        box(f"Glint{k}", (0.05 - k * 0.006, 0.004, 0.004), (wx + 0.22 + (k % 2) * 0.03, -0.905, 0.74 - k * 0.025), "moon")
    for s in (-1, 1):
        cyl(f"WinPost{s}", 0.035, 0.8, (wx + s * 0.47, -0.88, 0.92), "bamboo", verts=10)
    cyl("WinTop", 0.035, 1.0, (wx, -0.88, 1.32), "bamboo", rot=(0, math.pi / 2, 0), verts=10)
    cyl("WinSill", 0.035, 1.0, (wx, -0.86, 0.55), "bamboo", rot=(0, math.pi / 2, 0), verts=10)
    # palm silhouette outside
    cyl("PalmTrunk", 0.025, 0.5, (wx - 0.3, -0.912, 0.8), "tiki", rot=(0, 0.25, 0), verts=8)
    for k in range(6):
        a = k / 6 * math.tau
        cone(f"Frond{k}", 0.05, 0.0, 0.26, (wx - 0.24 + math.cos(a) * 0.1, -0.911, 1.06 + math.sin(a) * 0.06), "leaf",
             rot=(0, math.pi / 2 + a, 0), verts=4)
    # thatched roof fringe across the top
    for k in range(16):
        cone(f"ThatchFringe{k}", 0.1, 0.0, 0.22, (-1.0 + k * 0.135, -0.35, 1.45), "thatch", rot=(math.pi, 0, 0), verts=6)
    box("RoofBeam", (2.4, 0.08, 0.08), (0, -0.35, 1.56), "tiki")
    cx, cz = chalkboard("bamboo")
    # string of paper lanterns
    for k in range(7):
        u = k / 6
        x, z = -0.75 + u * 1.5, 1.32 - math.sin(u * math.pi) * 0.1
        sphere(f"Lantern{k}", 0.035, (x, -0.3, z), "lantern_pink" if k % 2 == 0 else "lantern_teal", scale=(1, 1, 1.2), seg=10, rings=6)
    # surfboard leaning on the wall (screen right, beside the chalkboard)
    sphere("Surfboard", 0.5, (-0.72, -0.86, 0.35), "surf_board", scale=(0.16, 0.03, 1.0))
    box("SurfStripe", (0.02, 0.012, 0.8), (-0.72, -0.84, 0.35), "surf_stripe")
    # tiki torches + counter props
    for k, x in enumerate((-0.95, 0.95)):
        cyl(f"TorchPole{k}", 0.02, 0.9, (x, -0.6, 0.1), "bamboo", verts=8)
        cone(f"TorchCup{k}", 0.05, 0.035, 0.08, (x, -0.6, 0.58), "tiki", verts=10)
        cone(f"TorchFlame{k}", 0.035, 0.0, 0.12, (x, -0.6, 0.68), "torch_flame", verts=8)
    for k, (x, y) in enumerate(((0.5, 0.0), (0.6, 0.06))):
        sphere(f"Coconut{k}", 0.05, (x, y, 0.05), "coconut")
    cyl("Straw", 0.004, 0.14, (0.5, 0.0, 0.12), "surf_stripe", rot=(0.3, 0, 0), verts=6)
    for k, (x, y) in enumerate(((-0.55, 0.15), (0.32, 0.22), (-0.42, 0.25))):
        sphere(f"Seashell{k}", 0.022, (x, y, 0.008), "shell_pink", scale=(1.2, 1, 0.45), seg=10, rings=6)
    box("TikiMask", (0.12, 0.04, 0.2), (0.0, -0.88, 0.95), "tiki", bevel=0.01)
    for s in (-1, 1):
        sphere(f"TikiEye{s}", 0.018, (s * 0.03, -0.86, 0.99), "torch_flame", seg=8, rings=6)
    candles(((-0.28, 0.24, 0.0), (0.36, 0.2, 0.0)), dish="tiki")
    markers(cx, cz)
    return {"thatch": ("plaster", 512, True), "bamboo": ("wood", 512, True), "tiki": ("wood", 512, True),
            "sand": ("plaster", 512, True), "coconut": ("plaster", 128, False)}


def chalet():
    shell("log", "log", "pine", "log", "pine")
    # stacked horizontal logs on the back wall with light log ends
    for i in range(10):
        z = -0.32 + i * 0.19
        cyl(f"Log{i}", 0.09, 2.6, (0, -0.9, z), "log", rot=(0, math.pi / 2, 0), verts=12)
        for s in (-1, 1):
            cyl(f"LogEnd{i}{s}", 0.085, 0.02, (s * 1.25, -0.9, z), "log_end", rot=(0, math.pi / 2, 0), verts=12)
    cx, cz = chalkboard("pine", y=-0.785)
    # snowy window above the chalkboard (in front of the logs)
    wx, wz = -0.33, 1.0
    box("WinFrame", (0.42, 0.06, 0.34), (wx, -0.78, wz), "pine", bevel=0.01)
    box("WinPane", (0.36, 0.01, 0.28), (wx, -0.748, wz), "night_snow")
    box("WinCrossV", (0.015, 0.02, 0.28), (wx, -0.742, wz), "pine")
    box("WinCrossH", (0.36, 0.02, 0.015), (wx, -0.742, wz), "pine")
    box("SnowSill", (0.44, 0.08, 0.03), (wx, -0.74, wz - 0.17), "snow", bevel=0.01)
    for k in range(9):
        sphere(f"Flake{k}", 0.006, (wx - 0.15 + (k * 0.037) % 0.3, -0.74, wz - 0.11 + (k * 0.061) % 0.24), "snow", seg=6, rings=4)
    # stone fireplace with a real fire, behind the customer (screen left)
    fx = 0.48
    box("Hearth", (0.62, 0.3, 0.08), (fx, -0.74, -0.32), "fieldstone", bevel=0.02)
    for s in (-1, 1):
        box(f"FirePillar{s}", (0.13, 0.22, 0.6), (fx + s * 0.25, -0.76, 0.0), "fieldstone", bevel=0.02)
    box("Mantel", (0.7, 0.26, 0.06), (fx, -0.74, 0.33), "pine", bevel=0.01)
    box("Chimney", (0.5, 0.2, 0.9), (fx, -0.8, 0.8), "fieldstone", bevel=0.02)
    box("FireBack", (0.38, 0.04, 0.5), (fx, -0.86, -0.02), "iron")
    for k in range(3):
        cyl(f"FireLog{k}", 0.035, 0.3, (fx, -0.74 + k * 0.03, -0.24 + k * 0.035), "log", rot=(0, math.pi / 2, 0.4 * (k - 1)), verts=8)
    for k, (dx, h) in enumerate(((-0.07, 0.22), (0.0, 0.3), (0.07, 0.2))):
        cone(f"Flame{k}", 0.06, 0.0, h, (fx + dx, -0.74, -0.2 + h / 2), "fire", verts=8)
    sphere("Embers", 0.08, (fx, -0.74, -0.25), "ember", scale=(1.6, 0.8, 0.3))
    # mantel decor: antlers, mugs of cocoa, a cuckoo-clock style box
    for s in (-1, 1):
        cyl(f"Antler{s}", 0.01, 0.2, (fx + s * 0.07, -0.82, 0.62), "antler", rot=(0, s * 0.7, 0), verts=6)
        cyl(f"Tine{s}", 0.008, 0.1, (fx + s * 0.12, -0.8, 0.68), "antler", rot=(0, s * 0.2, 0), verts=6)
    box("AntlerPlaque", (0.1, 0.03, 0.12), (fx, -0.85, 0.58), "pine", bevel=0.01)
    for k, x in enumerate((fx - 0.2, fx + 0.2)):
        cyl(f"MantelMug{k}", 0.03, 0.06, (x, -0.72, 0.39), "wool_red" if k else "wool_cream", verts=12)
    # crossed skis on the left wall area
    for s in (-1, 1):
        box(f"Ski{s}", (0.05, 0.012, 0.9), (0.95, -0.86, 0.75), "ski_red", rot=(0, s * 0.25, 0), bevel=0.008)
    # cocoa mugs + wool blanket on the counter side
    for k, (x, y) in enumerate(((0.5, 0.0), (0.58, 0.06))):
        cyl(f"CocoaMug{k}", 0.034, 0.075, (x, y, 0.0375), "wool_cream", verts=14)
        cyl(f"Cocoa{k}", 0.03, 0.005, (x, y, 0.074), "cocoa", verts=14)
        sphere(f"Mallow{k}", 0.012, (x + 0.01, y, 0.08), "snow", seg=8, rings=6)
    # 20 mm left so the T4 cushion fits between the blanket and the trophy corner
    box("Blanket", (0.26, 0.2, 0.04), (-0.58, 0.12, 0.02), "wool_red", bevel=0.015)
    for k in range(3):
        box(f"BlanketStripe{k}", (0.262, 0.03, 0.042), (-0.58, 0.06 + k * 0.06, 0.02), "wool_cream")
    candles(((-0.28, 0.24, 0.0), (0.36, 0.2, 0.0)), dish="pine")
    markers(cx, cz)
    return {"log": ("wood", 512, True), "pine": ("wood", 1024, True), "fieldstone": ("brick", 512, True),
            "wool_red": ("plaster", 128, False), "wool_cream": ("plaster", 128, False)}


# ------------------------------------------------------------------ phone-frame dressing + bar levels
# The phone camera sees the back wall from x ≈ -0.53 to 0.47 (+x = screen left); the customer
# stands at x ≈ 0.18. Each room gets a back-bar cabinet under the chalkboard (screen right) and
# its four decor tiers (T2 small things, T3 wall pieces, T4 the pet, T5 neon + lights), all
# placed where the phone actually looks.
def net_with_floats(x0, x1, z0, z1, y=-0.88):
    n = 6
    for k in range(n + 1):
        u = k / n
        tube(f"NetA{k}", (x0 + (x1 - x0) * u, y, z1), (x0, y, z1 - (z1 - z0) * u), 0.0018, "net", verts=4)
        tube(f"NetB{k}", (x0 + (x1 - x0) * u, y, z0), (x1, y, z0 + (z1 - z0) * u), 0.0018, "net", verts=4)
    tube("NetTop", (x0, y, z1), (x1, y, z1), 0.004, "rope", verts=6)
    # float 1 and the starfish sit clear of the T3 shell mirror hanging on the net
    for k, (fx, fz) in enumerate(((0.2, 0.75), (0.9, 0.4), (0.82, 0.8))):
        sphere(f"NetFloat{k}", 0.026, (x0 + (x1 - x0) * fx, y + 0.02, z0 + (z1 - z0) * fz), "float_red", seg=10, rings=8)
    for k in range(5):  # a starfish caught in the net
        a = k / 5 * math.tau + math.pi / 2
        sx, sz = x0 + (x1 - x0) * 0.5, z0 + (z1 - z0) * 0.8
        tube(f"Starfish{k}", (sx, y + 0.02, sz), (sx + math.cos(a) * 0.04, y + 0.02, sz + math.sin(a) * 0.04), 0.008, "surf_stripe", verts=6)


def beach_dressing():
    tz = cabinet(-0.56, -0.08, body="bamboo", top="tiki", knob="shell_pink")
    y = -0.76
    for k, x in enumerate((-0.5, -0.43)):
        sphere(f"CabCoconut{k}", 0.034, (x, y, tz + 0.034), "coconut")
    cyl("CabStraw", 0.003, 0.1, (-0.5, y + 0.01, tz + 0.08), "surf_stripe", rot=(0.3, 0, 0), verts=6)
    for k in range(3):  # shells along the front edge
        sphere(f"CabShell{k}", 0.018, (-0.47 + k * 0.05, y + 0.09, tz + 0.008), "shell_pink", scale=(1.2, 1, 0.45), seg=10, rings=6)
    net_with_floats(-0.52, -0.13, 0.8, 1.3)
    with tier(2):  # on the back cabinet: the counter in front of the glass stays clear
        plant("T2Cactus", -0.17, -0.76, tz, pot="pot_terracotta", kind="cactus")
        px, py, pz = -0.3, -0.78, tz
        # pineapple centre 5 mm up: its belly used to sink 4 mm into the cabinet top
        sphere("T2Pineapple", 0.038, (px, py, pz + 0.05), "pineapple", scale=(1, 1, 1.3), seg=12, rings=8)
        for k in range(6):
            a = k / 6 * math.tau
            cone(f"T2PineLeaf{k}", 0.012, 0.0, 0.07, (px + math.cos(a) * 0.012, py + math.sin(a) * 0.012, pz + 0.125), "leaf",
                 rot=(math.cos(a) * 0.4, math.sin(a) * 0.4, 0), verts=4)
    with tier(3):
        # mirror hangs ON the net (y=-0.88), not 40 mm in front of it
        mirror("T3Mirror", -0.3, 1.05, 0.085, 0.085, frame="gold_frame", y=-0.872)
        for k in range(10):
            a = k / 10 * math.tau
            sphere(f"T3MirrorShell{k}", 0.014, (-0.3 + math.cos(a) * 0.1, -0.852, 1.05 + math.sin(a) * 0.1), "shell_pink",
                   scale=(1.2, 0.5, 1), seg=8, rings=5)
        picture("T3Photo", -0.42, tz + 0.053, 0.09, 0.07, "sea", frame="frame_wood", y=-0.82)
    with tier(4):
        # ON the counter (back edge y=-0.11), clear of the glass and the trophy corner
        crab("T4Crab", -0.38, -0.02, 0.0, s=1.25)
    with tier(5):
        # centred on the middle drawer (the backing overhung the cabinet's edge)
        neon("T5Neon", -0.17, 0.09, 0.08, "sun", "neon_amber", y=-0.585)
        # wall to wall so the ends anchor into the side walls; same bulb density
        string_lights("T5Lights", -1.26, 1.26, 1.22, 0.09, -0.72, ("fairy_pink", "fairy_teal", "fairy_warm"), n=27)


def chalet_dressing():
    tz = cabinet(-0.56, -0.08, y=-0.66, depth=0.2, body="pine", top="log", knob="hoop")
    y = -0.66
    for k in range(5):  # firewood stack
        cyl(f"Firewood{k}", 0.025, 0.16, (-0.48 + (k % 3) * 0.052 + (0.026 if k >= 3 else 0), y, tz + 0.025 + (k // 3) * 0.045),
            "log", rot=(math.pi / 2, 0, 0), verts=8)
    cyl("Kettle", 0.045, 0.07, (-0.22, y, tz + 0.035), "hoop", verts=14)
    sphere("KettleLid", 0.04, (-0.22, y, tz + 0.07), "hoop", scale=(1, 1, 0.5), seg=12, rings=6)
    tube("KettleSpout", (-0.18, y, tz + 0.04), (-0.15, y, tz + 0.07), 0.007, "hoop")
    with tier(2):  # on the back cabinet
        plant("T2Pine", -0.31, y, tz, pot="pot_white", kind="pine", s=0.95)
        cyl("T2Cocoa", 0.03, 0.07, (-0.13, y, tz + 0.035), "wool_red", verts=14)
        sphere("T2Mallow", 0.012, (-0.13, y, tz + 0.075), "snow", seg=8, rings=6)
    with tier(3):
        # photo stands ON the cabinet (frame bottom = tz) behind the pine, clear of the
        # firewood (it used to clip the stack and float 44 mm); clock hangs on the logs
        picture("T3Photo", -0.27, tz + 0.0555, 0.1, 0.075, "mountain", frame="pine", y=-0.72)
        wall_clock("T3Clock", -0.05, 1.0, 0.055, rim="pine", y=-0.81)
    with tier(4):
        # cushion + cat ON the counter (back edge y=-0.11), between blanket and trophy
        box("T4Cushion", (0.19, 0.14, 0.035), (-0.345, -0.02, 0.0175), "cushion_red", bevel=0.014)
        cat("T4Cat", -0.345, -0.02, 0.035, fur="fur_orange", dark="fur_orange_dark", belly="fur_cream", sleeping=True, s=1.05)
    with tier(5):
        # centred on the middle drawer and 3 mm proud of the drawer fronts (it overhung
        # the edge and sank 7 mm into the drawers)
        neon("T5Neon", -0.17, 0.09, 0.08, "snowflake", "neon_cyan", y=-0.541)
        # 20 mm off the chimney face (bulbs used to sink into it), wall to wall
        string_lights("T5Lights", -1.26, 1.26, 1.22, 0.09, -0.68, ("fairy_warm",), n=31)


def fair_dressing():
    for k in range(11):  # cream stripes on the booth wall: no more flat green
        box(f"WallStripe{k}", (0.05, 0.004, 2.0), (-0.6 + k * 0.12, -0.915, 0.6), "stripe_cream")
    tz = cabinet(-0.56, -0.08, body="stripe_red", top="booth_wood", knob="gold")
    y = -0.76
    for k, x in enumerate((-0.5, -0.44, -0.38)):  # ring toss
        cyl(f"TossBottle{k}", 0.018, 0.08, (x, y, tz + 0.04), "balloon_teal" if k % 2 else "balloon_red", verts=10)
        cyl(f"TossNeck{k}", 0.007, 0.04, (x, y, tz + 0.1), "balloon_teal" if k % 2 else "balloon_red", verts=8)
    torus("TossRing", 0.022, 0.004, (-0.44, y + 0.03, tz + 0.06), "marquee", rot=(0.5, 0, 0))
    for k, (r, c) in enumerate(((0.11, "stripe_red"), (0.08, "stripe_cream"), (0.05, "stripe_red"), (0.022, "stripe_cream"))):
        cyl(f"Target{k}", r, 0.01, (-0.33, -0.9 + k * 0.004, 1.06), c, rot=(math.pi / 2, 0, 0), verts=24)
    with tier(2):  # on the back cabinet
        cyl("T2Jar", 0.04, 0.11, (-0.2, y, tz + 0.055), "jar_glass", verts=16)
        for k in range(7):
            sphere(f"T2Candy{k}", 0.016, (-0.2 + ((k * 13) % 5 - 2) * 0.012, y + ((k * 7) % 3 - 1) * 0.012, tz + 0.02 + (k // 3) * 0.025),
                   ("candy_pink", "petal_yellow", "balloon_teal")[k % 3], seg=8, rings=6)
        flower_vase("T2Flowers", -0.12, y, tz, vase="stripe_red", petals=("petal_yellow", "candy_pink", "petal_white"))
    with tier(3):
        # mirror mounted on the striped wall (it floated 69 mm off it); ribbon leans on
        # the trophy stem (it hung 23 mm in front of it, attached to nothing)
        mirror("T3Mirror", 0.02, 0.98, 0.07, 0.13, frame="gold_frame", y=-0.92)
        tx = -0.3  # the trophy stands between the ring toss and the candy jar
        cone("T3TrophyCup", 0.035, 0.015, 0.05, (tx, y, tz + 0.07), "trophy", verts=14, rot=(math.pi, 0, 0))
        cyl("T3TrophyStem", 0.008, 0.035, (tx, y, tz + 0.03), "trophy", verts=8)
        box("T3TrophyBase", (0.05, 0.04, 0.015), (tx, y, tz + 0.008), "frame_black")
        box("T3Ribbon", (0.03, 0.004, 0.06), (tx, y + 0.008, tz + 0.04), "ribbon_blue")
    with tier(4):
        # ON the counter (back edge y=-0.11), clear of the glass and the trophy corner
        fishbowl("T4Bowl", -0.34, -0.02, 0.0, s=1.05)
    with tier(5):
        # centred on the middle drawer (the backing overhung the cabinet's edge)
        neon("T5Neon", -0.17, 0.09, 0.08, "star", "neon_violet", y=-0.585)
        # wall to wall so the ends anchor into the side walls; same flag density
        bunting("T5Bunting", -1.26, 1.26, 1.24, 0.1, -0.72, ("pennant_red", "pennant_yellow", "pennant_teal", "pennant_white"), n=24)


def pirate_dressing():
    tz = cabinet(-0.56, -0.08, body="hull", top="deck", knob="gold")
    y = -0.76
    for k in range(3):  # rolled sea charts
        cyl(f"Chart{k}", 0.018, 0.14, (-0.35 + k * 0.02, y + k * 0.03, tz + 0.018 + (k % 2) * 0.03), "parchment",
            rot=(0, math.pi / 2, 0.3 * k), verts=10)
    cyl("Spyglass", 0.014, 0.16, (-0.44, y + 0.1, tz + 0.016), "brass", rot=(0, math.pi / 2, 0.15), verts=10)
    cyl("SpyglassEye", 0.02, 0.045, (-0.36, y + 0.11, tz + 0.02), "brass", rot=(0, math.pi / 2, 0.15), verts=10)
    for s in (-1, 1):  # crossed oars on the wall gap
        box(f"Oar{s}", (0.025, 0.012, 0.5), (-0.04, -0.88, 1.0), "deck", rot=(0, s * 0.45, 0), bevel=0.004)
    with tier(2):
        # bottle cradled in its stand (it sank 12 mm through the stand onto the cabinet)
        cyl("T2ShipBottle", 0.035, 0.15, (-0.2, y, tz + 0.041), "jar_glass", rot=(0, math.pi / 2, 0), verts=14)
        box("T2ShipHull", (0.06, 0.02, 0.012), (-0.2, y, tz + 0.026), "hull")
        box("T2ShipSail", (0.025, 0.004, 0.035), (-0.2, y, tz + 0.046), "sail")
        cyl("T2ShipStand", 0.02, 0.012, (-0.2, y, tz + 0.006), "deck", verts=10)
        plant("T2Palm", -0.11, y, tz, pot="hull", kind="fern", s=0.85)
    with tier(3):
        # map frame bottom touches the cabinet top; mirror mounted on the back wall
        # (it floated 69 mm off it)
        picture("T3Map", -0.48, tz + 0.0555, 0.1, 0.075, "map", frame="deck", y=-0.82)
        mirror("T3Mirror", 0.04, 1.32, 0.06, 0.06, frame="gold_frame", y=-0.925)
    with tier(4):
        # ON the counter (back edge y=-0.11), clear of the glass and the trophy corner
        parrot("T4Parrot", -0.3, -0.02, 0.0, s=1.0)
    with tier(5):
        # centred on the middle drawer (the backing overhung the cabinet's edge)
        neon("T5Neon", -0.17, 0.09, 0.08, "anchor", "neon_cyan", y=-0.585)
        # wall to wall so the ends anchor into the side walls; same bulb density
        string_lights("T5Lights", -1.26, 1.26, 1.22, 0.09, -0.72, ("lantern",), n=19)


def castle_dressing():
    tz = cabinet(-0.56, -0.08, body="stone_dark", top="oak", knob="hoop")
    y = -0.76
    # 20 mm left: the leaning last book clipped the T3 portrait's frame
    books("CabBooks", -0.54, y, tz, n=5)
    # 15 mm screen-left so the skull candle stops touching the chalkboard "🔥" (the
    # portrait cannot move: books graze its left, the skull its right)
    sk = -0.215
    sphere("CabSkull", 0.035, (sk, y, tz + 0.035), "bone", scale=(1, 1.1, 0.95))
    for s in (-1, 1):
        sphere(f"CabSkullEye{s}", 0.009, (sk + s * 0.014, y + 0.03, tz + 0.04), "iron")
    cyl("CabSkullCandle", 0.01, 0.05, (sk, y, tz + 0.09), "wax", verts=8)
    sphere("CabSkullFlame", 0.008, (sk, y, tz + 0.125), "flame", scale=(1, 1, 1.8), seg=6, rings=4)
    for k, x in enumerate((-0.07, 0.42)):  # wall torches in iron sconces
        cone(f"Sconce{k}", 0.03, 0.015, 0.06, (x, -0.86, 0.88), "hoop", verts=8)
        tube(f"SconceArm{k}", (x, -0.9, 0.84), (x, -0.86, 0.86), 0.006, "hoop")
        cone(f"Torch{k}", 0.026, 0.0, 0.09, (x, -0.86, 0.955), "torch_flame", verts=8)
    box("PotionShelfHigh", (0.32, 0.16, 0.025), (0.3, -0.84, 1.08), "oak", bevel=0.004)
    for j in range(2):
        c = ("potion_green", "potion_purple")[j]
        sphere(f"PotionHigh{j}", 0.035, (0.2 + j * 0.1, -0.84, 1.13), c, seg=12, rings=8)
        cyl(f"PotionHighNeck{j}", 0.01, 0.04, (0.2 + j * 0.1, -0.84, 1.18), c, verts=8)
    cobweb("WebTR", -0.53, 1.32, 0.16, y=-0.88, corner=(1, -1))
    cobweb("WebBoard", -0.12, 0.74, 0.08, y=-0.87, corner=(-1, -1))
    with tier(2):
        candelabra("T2Candelabra", -0.14, y, tz, metal="hoop", glow="flame")
        # the biting plant moves into the free spot of the high potion shelf (pot base
        # touches the shelf top at 1.0925)
        plant("T2Biter", 0.4, -0.84, 1.0925, pot="stone_dark", kind="carnivore", s=0.9)
    with tier(3):
        # portrait frame bottom touches the cabinet top; mirror mounted on the back
        # wall (it floated 69 mm off it)
        picture("T3Portrait", -0.32, tz + 0.068, 0.075, 0.1, "gothic", frame="gold_frame", y=-0.8)
        mirror("T3Mirror", -0.06, 1.15, 0.05, 0.085, frame="silver_frame", glass="mirror_dark", y=-0.925)
    with tier(4):
        # Midnight ON the counter (back edge y=-0.11), clear of glass and trophy corner;
        # nudged screen-left so the phone frame shows the whole cat, tail included
        cat("T4Cat", -0.22, -0.05, 0.0, fur="fur_black", dark="fur_black", belly="fur_grey", eyes="eye_glow_green", s=1.05)
    with tier(5):
        # bat centred on the middle drawer (the backing overhung the cabinet's edge)
        neon("T5Neon", -0.17, 0.09, 0.08, "bat", "neon_violet", y=-0.585)
        # wall to wall so the ends anchor into the side walls; same bulb density
        string_lights("T5Lights", -1.26, 1.26, 1.22, 0.09, -0.72, ("wisp_green", "fairy_violet"), n=23)


DRESSING = {"beach": beach_dressing, "chalet": chalet_dressing, "fair": fair_dressing, "pirate": pirate_dressing,
            "castle": castle_dressing}


def build(loc_id, fn):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ns["MATS"].clear()
    bake = fn()
    DRESSING[loc_id]()
    # the counter top: baked alone at 1024 px with readable planks
    bake[TOP["name"]] = ("wood", 1024, True)
    join_all()
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for req in ("GLASS_ANCHOR", "CAMERA_POS", "CAMERA_TARGET", "UI_DIALOGUE_ANCHOR", "UI_STREAK_ANCHOR", "CHALKBOARD"):
        assert bpy.data.objects.get(req), f"{loc_id}: missing {req}"
    ns["BAKE"] = bake
    ns["bake_pbr"]()
    raw = os.path.join(HERE, f"loc_{loc_id}_raw.glb")
    bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_image_format='WEBP', export_image_quality=82)
    print(f"[loc_themed] {loc_id}: {len(meshes)} draw calls, {os.path.getsize(raw)} bytes raw", flush=True)


ALL = (("beach", beach), ("chalet", chalet), ("pirate", pirate), ("castle", castle), ("fair", fair))
ONLY = os.environ.get("AGUAMESA_ONLY")
for loc_id, fn in ALL:
    if ONLY and loc_id not in ONLY.split(","):
        continue
    build(loc_id, fn)
