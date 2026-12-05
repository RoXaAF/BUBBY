"""Builds BUBBY's school-locker home: the whole app's scene, as layered renders.

Preview (everything, with BUBBY, for review):
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python blender/build_locker.py
App layers (no BUBBY, 4:3) into public/assets/locker/ + public/locker-room.css:
  LOCKER_PLATE=1 "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python blender/build_locker.py

Layers written for the app:
  base.webp            the locker with every moving part removed
  interior-dim.webp    same view, locker lights low   (crossfaded for flicker)
  hall-dim.webp        same view, hallway lights low  (crossfaded for flicker)
  <part>.webp          each moving part alone, cut out with holdout so nearer
                       objects still cover it; cropped to its own box
  manifest.json        where every layer, bulb, glow and pivot sits (stage %)

Menu items are real objects: wardrobe = coat tree, diary = desk, album = door
trophy shelves, garden = raised bed, notepad = maths blackboard, apps = tablet.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'blender', 'out')
LAYERS = os.path.join(ROOT, 'public', 'assets', 'locker')
os.makedirs(OUT, exist_ok=True)
SAMPLES = int(os.environ.get('LOCKER_SAMPLES', '96'))
PLATE = os.environ.get('LOCKER_PLATE') == '1'
RES = (1600, 1200)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- materials
def hexc(value, alpha=1.0):
    value = value.lstrip('#')
    r, g, b = (int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), alpha)


def mat(name, color, rough=.55, metal=0.0, emit=None, strength=0.0, coat=0.0, sheen=0.0):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hexc(color)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if coat:
        bsdf.inputs['Coat Weight'].default_value = coat
    if sheen:
        bsdf.inputs['Sheen Weight'].default_value = sheen
    if emit:
        bsdf.inputs['Emission Color'].default_value = hexc(emit)
        bsdf.inputs['Emission Strength'].default_value = strength
    return m


M = {
    'locker': mat('locker', '#D9CFB8', .42, .25),
    'locker_dim': mat('locker_dim', '#9DC28F', .45, .2),
    'vent': mat('vent', '#2C4A3A', .8),
    'wallpaper': mat('wallpaper', '#EAD9B6', .85),
    'door_liner': mat('door_liner', '#3F6B52', .85),
    'felt': mat('felt', '#BCE792', 1.0, sheen=.5),
    'fur': mat('fur', '#FBF8FF', 1.0, sheen=1.0),
    'pink': mat('pink', '#F06BB4', .35),
    'white': mat('white', '#F4F2EC', .4),
    'mint': mat('mint', '#AEE8CE', .35),
    'honey': mat('honey', '#FFD17A', .4),
    'gold': mat('gold', '#F2B84B', .25, .85),
    'silver': mat('silver', '#D5DBE8', .22, .9),
    'lavender': mat('lavender', '#C9B8F2', .4),
    'coral': mat('coral', '#F5A8A0', .5),
    'wood': mat('wood', '#C58B5F', .6),
    'ash': mat('ash', '#E3C08A', .55),
    'darkwood': mat('darkwood', '#7A5439', .6),
    'copper': mat('copper', '#D98A6A', .3, .9),
    'steel': mat('steel', '#B6BCC8', .3, .9),
    'slate': mat('slate', '#2A4A47', .9),
    'chalk': mat('chalk', '#F4F6F0', .9),
    'ink': mat('ink', '#2B3350', .5),
    'soil': mat('soil', '#4A3226', 1.0),
    'leaf': mat('leaf', '#6CCB8C', .5),
    'leaf_glow': mat('leaf_glow', '#8DE8A9', .5, emit='#6FFFA8', strength=.8),
    'hoodie': mat('hoodie', '#8FD9BA', .85, sheen=.7),
    'hoodie_dark': mat('hoodie_dark', '#6FBF9F', .85, sheen=.7),
    'scarf': mat('scarf', '#B9A4F0', .85, sheen=.7),
    'beanie': mat('beanie', '#FFD17A', .9, sheen=.7),
    'photo_a': mat('photo_a', '#F29BC1', .6),
    'photo_b': mat('photo_b', '#7FD1C2', .6),
    'photo_c': mat('photo_c', '#F7C97A', .6),
    'photo_d': mat('photo_d', '#8EA7F0', .6),
    'screen': mat('screen', '#8FD3FF', .2, emit='#7CC8FF', strength=3.2),
    'bezel': mat('bezel', '#1B2036', .3),
    'lampbulb': mat('lampbulb', '#FFE2A0', .3, emit='#FFD27A', strength=22),
    'bulb_honey': mat('bulb_honey', '#FFD17A', .3, emit='#FFC66B', strength=14),
    'bulb_mint': mat('bulb_mint', '#AEE8CE', .3, emit='#8FF0C4', strength=12),
    'bulb_lav': mat('bulb_lav', '#C9B8F2', .3, emit='#B7A0FF', strength=12),
}
BULB_COLORS = {'bulb_honey': '#FFC66B', 'bulb_mint': '#8FF0C4', 'bulb_lav': '#B7A0FF'}

# ---------------------------------------------------------------- collections
# 'static' holds everything that never moves; each moving part gets 'anim_<name>'.
ANIMS = []


def use_collection(name):
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        scene.collection.children.link(coll)
    layer = bpy.context.view_layer.layer_collection.children[name]
    bpy.context.view_layer.active_layer_collection = layer
    return coll


def anim(name=None):
    """Objects made after this call belong to moving part `name` (None = static)."""
    if name:
        if name not in ANIMS:
            ANIMS.append(name)
        use_collection('anim_' + name)
    else:
        use_collection('static')


def link(o):
    bpy.context.view_layer.active_layer_collection.collection.objects.link(o)
    return o


anim(None)

# ------------------------------------------------------------------ helpers
CUR = None            # hotspot group that new objects are collected in
G = {}                # hotspot group -> objects
BULBS = []            # (object, material name)


def group(name):
    global CUR
    CUR = name
    if name:
        G.setdefault(name, [])


def finish(o, m, bevel=0.0):
    o.data.materials.append(M[m] if isinstance(m, str) else m)
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
    if CUR:
        G[CUR].append(o)
    return o


def _place(o, name, rot, parent):
    o.name = name
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    if parent:
        o.parent = parent
    return o


def box(name, size, loc, m, rot=(0, 0, 0), parent=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = _place(bpy.context.active_object, name, rot, parent)
    o.scale = size
    return finish(o, m, bevel)


def cyl(name, radius, depth, loc, m, rot=(0, 0, 0), parent=None, verts=32):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc, vertices=verts)
    o = _place(bpy.context.active_object, name, rot, parent)
    bpy.ops.object.shade_smooth()
    return finish(o, m)


def rod(name, radius, start, direction, length, m, parent=None):
    """Cylinder from `start` along unit `direction` (pegs, legs, stems)."""
    d = Vector(direction).normalized()
    centre = Vector(start) + d * (length / 2)
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=length, location=centre, vertices=20)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    if parent:
        o.parent = parent
    bpy.ops.object.shade_smooth()
    finish(o, m)
    return Vector(start) + d * length          # tip


def cone(name, r1, r2, depth, loc, m, rot=(0, 0, 0), parent=None, verts=32):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=depth, location=loc, vertices=verts)
    o = _place(bpy.context.active_object, name, rot, parent)
    bpy.ops.object.shade_smooth()
    return finish(o, m)


def sphere(name, radius, loc, m, parent=None, scale=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=24, ring_count=12)
    o = _place(bpy.context.active_object, name, rot, parent)
    o.scale = scale
    bpy.ops.object.shade_smooth()
    return finish(o, m)


def torus(name, major, minor, loc, m, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc,
                                     major_segments=28, minor_segments=10)
    o = _place(bpy.context.active_object, name, rot, parent)
    bpy.ops.object.shade_smooth()
    return finish(o, m)


def flat(name, verts, thick, loc, m, rot=(90, 0, 0), parent=None, bevel=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], [tuple(range(len(verts)))])
    o = link(bpy.data.objects.new(name, mesh))
    o.location = loc
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    if parent:
        o.parent = parent
    solid = o.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness = thick
    if bevel:
        bev = o.modifiers.new('bevel', 'BEVEL')
        bev.width = thick * .25
        bev.segments = 2
    return finish(o, m)


def star(name, outer, inner, thick, loc, m, rot=(90, 0, 0), parent=None):
    pts = []
    for i in range(10):
        r = outer if i % 2 == 0 else inner
        a = math.pi / 2 + i * math.pi / 5
        pts.append((math.cos(a) * r, math.sin(a) * r, 0))
    return flat(name, pts, thick, loc, m, rot, parent)


def label(name, text, size, loc, m, rot=(90, 0, 0), parent=None):
    bpy.ops.object.text_add(location=loc)
    o = bpy.context.active_object
    o.data.body = text
    o.data.size = size
    o.data.extrude = .0012
    o.data.align_x = 'CENTER'
    o.data.align_y = 'CENTER'
    _place(o, name, rot, parent)
    return finish(o, m)


def empty(name, loc, rot=(0, 0, 0)):
    o = link(bpy.data.objects.new(name, None))
    o.location = loc
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    return o


def on_plane(centre, tilt, u, v, out=0.0):
    """Point on a panel centred at `centre` that faces -Y and leans back by `tilt` degrees."""
    t = math.radians(tilt)
    up = Vector((0, math.sin(t), math.cos(t)))
    normal = Vector((0, -math.cos(t), math.sin(t)))
    return Vector(centre) + Vector((u, 0, 0)) + up * v + normal * out


# ---------------------------------------------------- locker column + shell
W, D, H, T = .80, .50, .96, .02          # interior width, depth, height, wall thickness
COL, ROW = W + 2 * T, H + 2 * T

box('shell_back', (W + 2 * T, T, H + 2 * T), (0, D + T / 2, H / 2), 'wallpaper')
box('shell_left', (T, D, H + 2 * T), (-W / 2 - T / 2, D / 2, H / 2), 'locker', bevel=.003)
box('shell_right', (T, D, H + 2 * T), (W / 2 + T / 2, D / 2, H / 2), 'locker', bevel=.003)
box('shell_top', (W + 2 * T, D, T), (0, D / 2, H + T / 2), 'locker', bevel=.003)
box('shell_bottom', (W + 2 * T, D, T), (0, D / 2, -T / 2), 'locker', bevel=.003)
box('floor_mat', (W - .04, D - .06, .006), (0, D / 2 + .01, .003), 'felt', bevel=.002)


def closed_locker(name, x, z):
    box(name, (COL, D, ROW), (x, D / 2, z), 'locker_dim', bevel=.004)
    for i in range(6):
        box(f'{name}_vent{i}', (COL * .46, .012, .008), (x, -.002, z + ROW * .36 - i * .022), 'vent')
    box(f'{name}_handle', (.03, .02, .1), (x + COL * .3, -.012, z - ROW * .05), 'steel', bevel=.004)


for col in range(-2, 4):
    closed_locker(f'wall_{col}_up', col * COL, 1.5 * ROW)
    closed_locker(f'wall_{col}_down', col * COL, -.5 * ROW)
    if col != 0:
        closed_locker(f'wall_{col}_mid', col * COL, H / 2)

# ----------------------------------------------------- fluffy shelf (BUBBY)
SHELF_Z = .50
box('shelf', (W, D - .02, T), (0, D / 2, SHELF_Z), 'locker', bevel=.002)
fur = box('fur_rug', (W - .03, D - .08, .04), (0, D / 2, SHELF_Z + T / 2 + .02), 'fur', bevel=.015)
bump = fur.modifiers.new('fluff', 'DISPLACE')
tex = bpy.data.textures.new('fluff', 'CLOUDS')
tex.noise_scale = .05
bump.texture = tex
bump.strength = .004
sub = fur.modifiers.new('subsurf', 'SUBSURF')
sub.levels = sub.render_levels = 2
TOP_Z = SHELF_Z + T / 2 + .04            # top of the fur
BUBBY_X = .03
PILLOW = (-.135, .12, TOP_Z + .026)
sphere('pillow', .055, PILLOW, 'pink', scale=(1.35, 1.0, .5))

# ------------------------------------------------ wardrobe: mini coat tree
group('wardrobe')
CT = Vector((-.28, D / 2 + .06, TOP_Z))
POLE = .36
cyl('tree_base', .06, .014, CT + Vector((0, 0, .007)), 'ash', verts=40)
cyl('tree_pole', .011, POLE, CT + Vector((0, 0, POLE / 2)), 'ash')
sphere('tree_cap', .0125, CT + Vector((0, 0, POLE)), 'ash')


def peg(i, height, heading, length=.075, lift=35):
    a, e = math.radians(heading), math.radians(lift)
    d = (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))
    tip = rod(f'peg{i}', .0065, CT + Vector((0, 0, height)), d, length, 'ash')
    sphere(f'peg{i}_tip', .0075, tip, 'ash')
    return tip


peg(0, .15, 0)
peg(1, .19, 180)
hoodie_tip = peg(2, .24, -90)            # faces the camera: the hoodie hangs here
peg(3, .27, 90)
scarf_tip = peg(4, .30, -25)
peg(5, .32, -150)

anim('hoodie')
hx, hy, hz = hoodie_tip.x, hoodie_tip.y + .004, hoodie_tip.z
sphere('hoodie_hood', .032, (hx, hy + .006, hz - .018), 'hoodie_dark', scale=(1, .75, 1))
box('hoodie_body', (.10, .036, .12), (hx, hy, hz - .1), 'hoodie', bevel=.014)
for side in (-1, 1):
    box(f'hoodie_sleeve{side}', (.03, .032, .105), (hx + side * .061, hy + .002, hz - .095), 'hoodie',
        rot=(0, side * -7, 0), bevel=.012)
box('hoodie_pocket', (.06, .006, .028), (hx, hy - .019, hz - .125), 'hoodie_dark', bevel=.006)
box('hoodie_zip', (.004, .004, .1), (hx, hy - .019, hz - .095), 'honey')
for side in (-1, 1):
    cyl(f'hoodie_string{side}', .0025, .04, (hx + side * .012, hy - .02, hz - .055), 'white')
group('wardrobe')

anim('scarf')
sx, sy, sz = scarf_tip.x, scarf_tip.y, scarf_tip.z
box('scarf_loop', (.04, .014, .02), (sx - .006, sy, sz - .006), 'scarf', bevel=.006)
box('scarf_end_a', (.03, .012, .14), (sx - .016, sy - .002, sz - .078), 'scarf', rot=(0, 3, 0), bevel=.005)
box('scarf_end_b', (.03, .012, .11), (sx + .01, sy + .004, sz - .064), 'scarf', rot=(0, -4, 0), bevel=.005)
for i in range(3):
    box(f'scarf_fringe{i}', (.005, .004, .014), (sx - .027 + i * .011, sy - .002, sz - .155), 'lavender')
anim(None)
group('wardrobe')
sphere('beanie', .036, CT + Vector((0, 0, POLE + .022)), 'beanie', scale=(1, 1, .8))
torus('beanie_rim', .034, .009, CT + Vector((0, 0, POLE + .006)), 'beanie')
sphere('beanie_pom', .011, CT + Vector((0, 0, POLE + .058)), 'white')

# the whole coat tree (hoodie and scarf included) is scaled about its foot: BUBBY-sized, not shelf-sized
TREE_SCALE = .7
for o in G['wardrobe']:
    o.location = CT + (o.location - CT) * TREE_SCALE
    o.scale = o.scale * TREE_SCALE
hoodie_tip = CT + (hoodie_tip - CT) * TREE_SCALE
scarf_tip = CT + (scarf_tip - CT) * TREE_SCALE

# ---------------------------------------------------- diary: BUBBY's desk
group('diary')
DX, DY = .275, D / 2 + .05
DESK_H = .17
DESK = Vector((DX, DY, TOP_Z + DESK_H))
box('desk_top', (.22, .15, .014), DESK, 'wood', bevel=.004)
for lx in (-1, 1):
    for ly in (-1, 1):
        box(f'desk_leg{lx}{ly}', (.013, .013, DESK_H - .007),
            (DX + lx * .095, DY + ly * .06, TOP_Z + (DESK_H - .007) / 2), 'darkwood')
box('desk_drawer', (.09, .13, .036), (DX - .045, DY, DESK.z - .025), 'darkwood', bevel=.003)
sphere('desk_knob', .006, (DX - .045, DY - .067, DESK.z - .025), 'gold')
top = DESK.z + .007
box('diary_cover', (.115, .08, .005), (DX + .005, DY - .01, top + .0025), 'lavender', bevel=.002)
box('diary_page_l', (.054, .072, .006), (DX - .024, DY - .01, top + .007), 'white')
box('diary_page_r', (.054, .072, .006), (DX + .034, DY - .01, top + .007), 'white')
for i in range(4):
    box(f'diary_line{i}', (.038, .0018, .0008), (DX + .034, DY - .032 + i * .014, top + .0105), 'ink')
cyl('diary_pencil', .003, .075, (DX + .07, DY - .045, top + .004), 'pink', rot=(0, 90, 30))
cyl('lamp_base', .016, .006, (DX + .075, DY + .045, top + .003), 'steel')
lamp_tip = rod('lamp_arm', .003, (DX + .075, DY + .045, top + .006), (-.25, 0, 1), .11, 'steel')
cone('lamp_shade', .03, .011, .036, lamp_tip + Vector((-.006, 0, -.006)), 'mint', rot=(0, 160, 0))
LAMP_BULB = lamp_tip + Vector((-.008, 0, -.02))
sphere('lamp_bulb', .009, LAMP_BULB, 'lampbulb')
box('desk_photo', (.05, .008, .06), (DX - .07, DY + .05, top + .03), 'wood', rot=(-10, 0, 0), bevel=.002)
box('desk_photo_img', (.038, .004, .046), (DX - .07, DY + .045, top + .031), 'photo_a', rot=(-10, 0, 0))
STOOL = Vector((DX - .03, DY - .125, TOP_Z))
cyl('stool_seat', .032, .012, STOOL + Vector((0, 0, .072)), 'coral')
for i in range(3):
    a = math.radians(90 + i * 120)
    foot = STOOL + Vector((math.cos(a) * .028, math.sin(a) * .028, 0))
    rod(f'stool_leg{i}', .004, foot, (STOOL + Vector((0, 0, .066)) - foot), (STOOL + Vector((0, 0, .066)) - foot).length, 'darkwood')

# --------------------------------------------- homework: maths blackboard
group('notepad')
BOARD = Vector((-.235, D - .075, .205))
BOARD_TILT = 10
box('board_frame', (.34, .026, .27), BOARD, 'wood', rot=(-BOARD_TILT, 0, 0), bevel=.006)
box('board_face', (.31, .006, .24), on_plane(BOARD, BOARD_TILT, 0, 0, .014), 'slate', rot=(-BOARD_TILT, 0, 0))
box('board_tray', (.30, .035, .01), on_plane(BOARD, BOARD_TILT, 0, -.142, .02), 'wood', rot=(-BOARD_TILT, 0, 0), bevel=.003)
for i, c in enumerate(('chalk', 'pink', 'honey')):
    box(f'chalk{i}', (.022, .007, .007), on_plane(BOARD, BOARD_TILT, -.08 + i * .035, -.136, .028), c)
for i, (text, c) in enumerate((('2 + 3 = 5', 'chalk'), ('7 x 4 = 28', 'chalk'), ('9 - 6 = ?', 'honey'))):
    label(f'board_sum{i}', text, .032, on_plane(BOARD, BOARD_TILT, -.01, .07 - i * .065, .018), c,
          rot=(90 - BOARD_TILT, 0, 0))

# ------------------------------------------- apps: glowing tablet on a stand
group('apps')
TAB = Vector((.0, D - .2, .085))
TAB_TILT = 14
box('tablet_stand', (.09, .07, .012), (TAB.x, TAB.y + .02, .006), 'darkwood', bevel=.003)
anim('tablet')                            # BUBBY picks the tablet up to scroll
box('tablet_body', (.17, .012, .12), TAB, 'bezel', rot=(-TAB_TILT, 0, 0), bevel=.005)
TAB_SCREEN = on_plane(TAB, TAB_TILT, 0, 0, .0075)
box('tablet_screen', (.152, .003, .1), TAB_SCREEN, 'screen', rot=(-TAB_TILT, 0, 0))
for i, c in enumerate(('photo_a', 'photo_b', 'photo_c', 'photo_d', 'mint', 'honey')):
    u, v = -.045 + (i % 3) * .045, .022 - (i // 3) * .044
    box(f'tile{i}', (.03, .002, .03), on_plane(TAB, TAB_TILT, u, v, .0095), c, rot=(-TAB_TILT, 0, 0), bevel=.002)
anim(None)

# ------------------------------------------------ garden quest: raised bed
group('garden')
GX, GY = .255, D - .17
BED_H = .075
box('bed_box', (.25, .16, BED_H), (GX, GY, BED_H / 2), 'wood', bevel=.006)
box('bed_soil', (.225, .135, .01), (GX, GY, BED_H + .001), 'soil')
SOIL = Vector((GX, GY, BED_H + .006))
can = Vector((GX - .085, GY - .125, 0))
anim('can')                               # BUBBY waters the sprouts with it
cyl('can_body', .024, .045, can + Vector((0, 0, .0225)), 'copper')
SPOUT_TIP = rod('can_spout', .005, can + Vector((.02, 0, .02)), (1, 0, .9), .055, 'copper')
torus('can_handle', .017, .0035, can + Vector((-.018, 0, .045)), 'copper', rot=(90, 0, 0))
anim(None)
rod('sign_post', .004, (GX + .095, GY - .095, 0), (0, 0, 1), .13, 'darkwood')
SIGN = Vector((GX + .095, GY - .1, .135))
box('sign_board', (.11, .008, .05), SIGN, 'ash', bevel=.003)
label('sign_text_1', 'GARDEN', .017, SIGN + Vector((0, -.006, .009)), 'ink')
label('sign_text_2', 'QUEST', .017, SIGN + Vector((0, -.006, -.011)), 'ink')

anim('sprouts')
for i, (ox, oy, h) in enumerate([(-.08, -.035, .065), (-.035, .03, .095), (.01, -.03, .08), (.055, .035, .11), (-.005, .005, .06)]):
    base = SOIL + Vector((ox, oy, 0))
    tip = rod(f'sprout_stem{i}', .0035, base, (0, 0, 1), h, 'leaf')
    sphere(f'sprout_leaf{i}a', .016, tip + Vector((-.013, 0, -.002)), 'leaf_glow', scale=(1.5, .7, .42), rot=(0, 25, 0))
    sphere(f'sprout_leaf{i}b', .015, tip + Vector((.013, 0, -.008)), 'leaf', scale=(1.5, .7, .42), rot=(0, -25, 0))
bloom_tip = rod('bloom_stem', .003, SOIL + Vector((.075, -.03, 0)), (0, 0, 1), .125, 'leaf')
for i in range(5):
    a = i * math.tau / 5
    sphere(f'petal{i}', .011, bloom_tip + Vector((math.cos(a) * .012, -.004, math.sin(a) * .012)), 'pink')
sphere('bloom_centre', .008, bloom_tip + Vector((0, -.01, 0)), 'honey')
anim(None)

# ------------------------------------------------------------ fairy lights
group(None)
bulb_mats = ['bulb_honey', 'bulb_mint', 'bulb_lav']
N = 20
for i in range(N):
    t = i / (N - 1)
    m = bulb_mats[i % 3]
    BULBS.append((sphere(f'bulb{i}', .0125, (-W / 2 + .03 + t * (W - .06), .015, H - .03 - math.sin(t * math.pi) * .02), m), m))
    m = bulb_mats[(i + 1) % 3]
    BULBS.append((sphere(f'bulb_back{i}', .011, (-W / 2 + .03 + t * (W - .06), D - .03, H - .05 + math.sin(t * 6) * .01), m), m))

# ------------------------------------------- door: the trophy shelf (album)
HINGE = Vector((W / 2 + T, -T, 0))
door_pivot = empty('door_pivot', HINGE, rot=(0, 0, 118))
DW = W + 2 * T
FACE = T / 2


def dbox(name, size, lx, ly, lz, m, bevel=0.0, rot=(0, 0, 0)):
    return box(name, size, (lx, ly, lz), m, rot=rot, parent=door_pivot, bevel=bevel)


dbox('door_panel', (DW, T, H + 2 * T), -DW / 2, 0, H / 2, 'locker', bevel=.003)
dbox('door_liner', (DW - .06, .004, H - .06), -DW / 2, FACE + .001, H / 2, 'door_liner')
for i in range(5):
    dbox(f'door_vent{i}', (DW * .5, .008, .008), -DW / 2, -FACE - .002, H * .86 - i * .022, 'vent')
dbox('door_handle', (.03, .02, .12), -DW + .04, -FACE - .012, H * .45, 'steel', bevel=.004)

group('album')
LEDGE_D = .075
SHELVES = (.56, .33, .10)
for i, z in enumerate(SHELVES):
    dbox(f'ledge{i}', (.72, LEDGE_D, .014), -DW / 2, FACE + LEDGE_D / 2, z, 'wood', bevel=.003)
    dbox(f'ledge_lip{i}', (.72, .008, .026), -DW / 2, FACE + LEDGE_D, z + .01, 'wood', bevel=.002)
dy = FACE + LEDGE_D / 2
ON = lambda i: SHELVES[i] + .007        # top surface of a ledge


def trophy_cup(name, x, z, s=1.0, m='gold'):
    cyl(f'{name}_base', .03 * s, .014 * s, (x, dy, z + .007 * s), 'darkwood', parent=door_pivot)
    cyl(f'{name}_stem', .007 * s, .04 * s, (x, dy, z + .034 * s), m, parent=door_pivot)
    cone(f'{name}_bowl', .014 * s, .044 * s, .065 * s, (x, dy, z + .086 * s), m, parent=door_pivot)
    for side in (-1, 1):
        torus(f'{name}_handle{side}', .018 * s, .0045 * s, (x + side * .046 * s, dy, z + .088 * s), m,
              rot=(90, 0, 0), parent=door_pivot)


def frame(name, x, z, m, tilt=0, w=.11, h=.13):
    centre = (x, dy + .012, z + h / 2)
    dbox(f'{name}_frame', (w, .012, h), *centre, 'wood', rot=(-8, 0, tilt), bevel=.003)
    dbox(f'{name}_img', (w * .76, .004, h * .72), x, dy + .02, z + h / 2 + .002, m, rot=(-8, 0, tilt))


trophy_cup('cup_gold', -.15, ON(0), 1.2)
trophy_cup('cup_silver', -DW + .15, ON(0), 1.0, m='silver')
dbox('star_plinth', (.06, .05, .026), -DW / 2, dy, ON(0) + .013, 'darkwood', bevel=.004)
STAR_C = (-DW / 2, dy, ON(0) + .026 + .062)
anim('star')
star('star_trophy', .058, .025, .018, STAR_C, 'honey', rot=(90, 0, 180), parent=door_pivot)
anim(None)
frame('hl1', -.14, ON(1), 'photo_a', tilt=-4)
frame('hl2', -.29, ON(1), 'photo_b', tilt=3, w=.12, h=.15)
frame('hl3', -.44, ON(1), 'photo_c', tilt=-2)
frame('hl4', -.60, ON(1), 'photo_d', tilt=4, w=.10, h=.12)
dbox('book_a', (.12, .06, .018), -.17, dy, ON(2) + .009, 'lavender', rot=(0, 0, 5), bevel=.003)
dbox('book_b', (.11, .055, .016), -.17, dy, ON(2) + .026, 'mint', rot=(0, 0, -4), bevel=.003)
cyl('pot', .024, .04, (-.42, dy, ON(2) + .02), 'coral', parent=door_pivot)
for i, (ox, h) in enumerate([(-.01, .045), (0, .065), (.011, .04)]):
    cyl(f'plant_stem{i}', .0028, h, (-.42 + ox, dy, ON(2) + .04 + h / 2), 'leaf', parent=door_pivot)
    sphere(f'plant_leaf{i}', .014, (-.42 + ox, dy, ON(2) + .04 + h), 'leaf_glow', parent=door_pivot, scale=(1.3, .8, .6))
star('mini_star', .028, .012, .012, (-.64, dy, ON(2) + .03), 'honey', rot=(90, 0, 180), parent=door_pivot)

# medals hang from little nails under the bunting; each one swings on its own
MEDALS = []
for i, (x, rib) in enumerate([(-.13, 'coral'), (-.27, 'mint'), (-.42, 'lavender'), (-.57, 'honey'), (-.71, 'coral')]):
    top_z = .87 - (i % 2) * .015
    sphere(f'nail{i}', .005, (x, FACE + .005, top_z), 'steel', parent=door_pivot)
    anim(f'medal{i}')
    for side in (-1, 1):
        dbox(f'medal{i}_ribbon{side}', (.012, .003, .072), x + side * .006, FACE + .006, top_z - .036, rib, rot=(0, side * 8, 0))
    cyl(f'medal{i}_disc', .021, .006, (x, FACE + .012, top_z - .085), 'gold', rot=(90, 0, 0), parent=door_pivot)
    star(f'medal{i}_star', .012, .005, .003, (x, FACE + .0165, top_z - .085), 'white', rot=(-90, 0, 0), parent=door_pivot)
    MEDALS.append((f'medal{i}', (x, FACE + .006, top_z)))
    anim(None)

anim('bunting')
FLAGS = 11
for i in range(FLAGS):
    t = i / (FLAGS - 1)
    x = -.06 - t * (DW - .12)
    z = .935 - math.sin(t * math.pi) * .03
    flat(f'flag{i}', [(-.018, 0, 0), (.018, 0, 0), (0, .04, 0)], .002, (x, FACE + .004, z),
         ['photo_a', 'photo_b', 'photo_c', 'photo_d', 'lavender'][i % 5], rot=(-90, 0, 0), parent=door_pivot, bevel=False)
for i in range(FLAGS - 1):
    t0, t1 = i / (FLAGS - 1), (i + 1) / (FLAGS - 1)
    a = Vector((-.06 - t0 * (DW - .12), FACE + .005, .935 - math.sin(t0 * math.pi) * .03))
    b = Vector((-.06 - t1 * (DW - .12), FACE + .005, .935 - math.sin(t1 * math.pi) * .03))
    rod(f'string{i}', .0015, a, b - a, (b - a).length, 'white', parent=door_pivot)
anim(None)
group(None)

# --------------------------------------------------------- BUBBY (preview)
BUBBY_H = .32
bubby_path = os.path.join(ROOT, 'public', 'assets', 'BUBBY-Rigged.glb')
if os.path.exists(bubby_path) and not PLATE:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=bubby_path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == 'MESH' and not o.name.startswith('BUBBY'):
            o.hide_render = o.hide_viewport = True
    meshes = [o for o in new if o.type == 'MESH' and o.name.startswith('BUBBY')]

    def measure():
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        pts = [o.evaluated_get(dg).matrix_world @ Vector(c) for o in meshes for c in o.evaluated_get(dg).bound_box]
        return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
                Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))

    if meshes:
        root = empty('bubby_root', (0, 0, 0))
        for o in new:
            if o.parent is None:
                o.parent = root
        lo, hi = measure()
        k = BUBBY_H / (hi.z - lo.z)
        root.scale = (k, k, k)
        lo, hi = measure()
        root.location = (BUBBY_X - (lo.x + hi.x) / 2, D / 2 - (lo.y + hi.y) / 2, TOP_Z - lo.z)


# ---------------------------------------------------------------- lighting
def point(name, loc, watts, color, radius=.05):
    l = bpy.data.lights.new(name, 'POINT')
    l.energy, l.color, l.shadow_soft_size = watts, color, radius
    o = link(bpy.data.objects.new(name, l))
    o.location = loc
    return o


def area(name, loc, target, watts, color, size):
    l = bpy.data.lights.new(name, 'AREA')
    l.energy, l.color, l.size = watts, color, size
    o = link(bpy.data.objects.new(name, l))
    o.location = loc
    c = o.constraints.new('TRACK_TO')
    c.target, c.track_axis, c.up_axis = target, 'TRACK_NEGATIVE_Z', 'UP_Y'
    return o


focus = empty('focus', (0.1, .1, .5))
INTERIOR = [
    point('warm_top', (0, .2, H - .1), 10, (1, .78, .5), .12),
    point('warm_shelf', (.1, .12, .72), 6, (1, .72, .45), .1),
    point('warm_low_l', (-.2, .12, .42), 8, (.95, .98, .85), .1),
    point('warm_low_r', (.22, .1, .42), 8, (.8, 1, .8), .1),
    point('warm_low_c', (0, .08, .40), 4, (.8, .9, 1), .08),
]
HALL = [
    area('hall_cool', (-1.5, -1.6, 1.5), focus, 70, (.92, 1.0, .88), 1.6),
    area('hall_rim', (1.8, -.6, 1.5), focus, 34, (1.0, .95, .8), 1.0),
    area('door_fill', (.8, -1.2, .8), focus, 14, (1, .85, .65), .8),
]
world = bpy.data.worlds.new('night_hallway')
scene.world = world
try:
    world.use_nodes = True
except Exception:
    pass
bg = world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value = hexc('#163E32')
bg.inputs['Strength'].default_value = .22

# ------------------------------------------------------------------ camera
cam_data = bpy.data.cameras.new('cam')
cam_data.sensor_fit = 'HORIZONTAL'
cam_data.sensor_width = 36
cam_data.lens = 50
cam = link(bpy.data.objects.new('cam', cam_data))
cam.location = (-.42, -3.2, .66)
look = cam.constraints.new('TRACK_TO')
look.target = empty('look_at', (.30, 0, .54))
look.track_axis, look.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'
scene.camera = cam

# ------------------------------------------------------------------ render
r = scene.render
r.resolution_x, r.resolution_y = RES
r.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
views = [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items]
scene.view_settings.view_transform = 'AgX' if 'AgX' in views else 'Filmic'
scene.view_settings.exposure = float(os.environ.get('LOCKER_EXPOSURE', '0.1'))

if not PLATE:
    r.image_settings.file_format = 'PNG'
    r.filepath = os.path.join(OUT, 'locker-preview.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', r.filepath)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'BUBBY-Locker.blend'))
    sys.exit(0)

# ============================================================ layered plates
from bpy_extras.object_utils import world_to_camera_view

os.makedirs(LAYERS, exist_ok=True)
bpy.context.view_layer.update()
layer_of = lambda name: bpy.context.view_layer.layer_collection.children[name]


def proj(point):
    v = world_to_camera_view(scene, cam, Vector(point))
    return v.x, 1 - v.y          # y from the top, like CSS


def rect_of(objs, pad=.004):
    xs, ys = [], []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type not in {'MESH', 'FONT'}:
            continue
        eo = o.evaluated_get(dg)
        for corner in eo.bound_box:
            x, y = proj(eo.matrix_world @ Vector(corner))
            xs.append(x)
            ys.append(y)
    left, top = max(0, min(xs) - pad), max(0, min(ys) - pad)
    return {'left': left, 'top': top, 'width': min(1, max(xs) + pad) - left, 'height': min(1, max(ys) + pad) - top}


def configure(active=None, transparent=False):
    """active=None renders the static locker; otherwise one moving part over a holdout locker."""
    layer_of('static').holdout = active is not None
    for name in ANIMS:
        layer_of('anim_' + name).exclude = name != active
    r.film_transparent = transparent
    r.image_settings.file_format = 'WEBP'
    r.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    r.image_settings.quality = 90 if transparent else 86


def render(path):
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDERED', path)


def full_frame():
    r.use_border = False
    r.use_crop_to_border = False


pct = lambda v: round(v * 100, 3)
manifest = {'aspect': RES[0] / RES[1], 'plates': {}, 'sprites': [], 'bulbs': [], 'glows': []}

# 1) moving parts, each cut out and cropped to its own box (+ room to swing)
sprite_specs = {
    'hoodie': ('sway', 'interior', tuple(hoodie_tip)),
    'scarf': ('sway', 'interior', tuple(scarf_tip)),
    'sprouts': ('sway', 'interior', tuple(SOIL)),
    'star': ('bob', 'door', None),
    'bunting': ('wave', 'door', None),
    'tablet': ('prop', 'interior', None),
    'can': ('prop', 'interior', None),
}
for name, pivot in MEDALS:
    sprite_specs[name] = ('swing', 'door', pivot)
for name in ANIMS:
    motion, zone, pivot = sprite_specs[name]
    objs = list(bpy.data.collections['anim_' + name].all_objects)
    box_ = rect_of(objs, pad=.012)
    if pivot is None:
        if name == 'bunting':
            pivot_xy = (box_['left'] + box_['width'] / 2, box_['top'])
        else:
            pivot_xy = (box_['left'] + box_['width'] / 2, box_['top'] + box_['height'] / 2)
    elif name.startswith('medal'):
        pivot_xy = proj(door_pivot.matrix_world @ Vector(pivot))
    else:
        pivot_xy = proj(pivot)
    configure(name, transparent=True)
    r.use_border = True
    r.use_crop_to_border = True
    r.border_min_x, r.border_max_x = box_['left'], box_['left'] + box_['width']
    r.border_min_y, r.border_max_y = 1 - (box_['top'] + box_['height']), 1 - box_['top']
    render(os.path.join(LAYERS, name + '.webp'))
    manifest['sprites'].append({
        'name': name, 'src': f'/assets/locker/{name}.webp', 'motion': motion, 'zone': zone,
        'left': pct(box_['left']), 'top': pct(box_['top']), 'width': pct(box_['width']), 'height': pct(box_['height']),
        'pivot': [pct((pivot_xy[0] - box_['left']) / box_['width']), pct((pivot_xy[1] - box_['top']) / box_['height'])],
    })
full_frame()

# 2) static plates: lit, then locker lights low, then hallway lights low
configure(None)
render(os.path.join(LAYERS, 'base.webp'))
manifest['plates']['base'] = '/assets/locker/base.webp'

saved = {l: l.data.energy for l in INTERIOR + HALL}
glow_mats = ['bulb_honey', 'bulb_mint', 'bulb_lav', 'lampbulb', 'leaf_glow']
saved_glow = {n: M[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value for n in glow_mats}
for l in INTERIOR:
    l.data.energy = saved[l] * .35
for n in glow_mats:
    M[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = saved_glow[n] * .15
render(os.path.join(LAYERS, 'interior-dim.webp'))
manifest['plates']['interiorDim'] = '/assets/locker/interior-dim.webp'
for l in INTERIOR:
    l.data.energy = saved[l]
for n in glow_mats:
    M[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = saved_glow[n]

world_strength = bg.inputs['Strength'].default_value
for l in HALL:
    l.data.energy = saved[l] * .25
bg.inputs['Strength'].default_value = world_strength * .4
render(os.path.join(LAYERS, 'hall-dim.webp'))
manifest['plates']['hallDim'] = '/assets/locker/hall-dim.webp'

# 3) twinkle points, glows, the lit interior (for dust) and every hotspot
for o, m in BULBS:
    x, y = proj(o.matrix_world.translation)
    manifest['bulbs'].append({'x': pct(x), 'y': pct(y), 'color': BULB_COLORS[m], 'size': 2.1 if o.name.startswith('bulb_back') else 2.6})
for name, pos, size, color in (('lamp', LAMP_BULB, 9, '#FFD27A'), ('tablet', TAB_SCREEN, 11, '#7CC8FF'),
                               ('garden', SOIL + Vector((0, 0, .06)), 13, '#6FFFA8')):
    x, y = proj(pos)
    manifest['glows'].append({'name': name, 'x': pct(x), 'y': pct(y), 'size': size, 'color': color})
a, b = proj((-W / 2, .05, TOP_Z + .02)), proj((W / 2, .05, H - .02))
manifest['interior'] = {'left': pct(a[0]), 'top': pct(b[1]), 'width': pct(b[0] - a[0]), 'height': pct(a[1] - b[1])}

configure(None)
hotspots = {name: rect_of(objs) for name, objs in G.items() if objs}
feet = proj((BUBBY_X, D / 2, TOP_Z))
head = proj((BUBBY_X, D / 2, TOP_Z + BUBBY_H))
bubby_h_ = feet[1] - head[1]
bubby_w_ = bubby_h_ * RES[1] * 220 / 269 / RES[0]
pillow_top = proj((PILLOW[0], PILLOW[1], PILLOW[2] + .03))
star_pos = proj(door_pivot.matrix_world @ Vector(STAR_C))
bubby_h = feet[1] - head[1]                      # fraction of stage height
bubby_w = bubby_h * RES[1] * 220 / 269 / RES[0]  # fraction of stage width
manifest['hotspots'] = {k: {a: pct(b) for a, b in v.items()} for k, v in hotspots.items()}
FLOOR = .007
stations = {
    'home': ((BUBBY_X, D / 2, TOP_Z), 'upper', 'front'),
    'wardrobe': ((CT.x + .15, D / 2 - .04, TOP_Z), 'upper', 'left'),
    'desk': ((DX - .15, DY - .03, TOP_Z), 'upper', 'right'),
    'board': ((BOARD.x + .17, .17, FLOOR), 'lower', 'left'),
    'tablet': ((TAB.x + .05, .15, FLOOR), 'lower', 'front'),
    'garden': ((GX - .15, .12, FLOOR), 'lower', 'right'),
}
manifest['stations'] = {}
for name, (point, level, facing) in stations.items():
    x, y = proj(point)
    manifest['stations'][name] = {'x': pct(x), 'y': pct(y), 'level': level, 'facing': facing}


def local_rect(points, sprite_name):
    sp = next(s for s in manifest['sprites'] if s['name'] == sprite_name)
    xy = [proj(p) for p in points]
    xs, ys = [p[0] * 100 for p in xy], [p[1] * 100 for p in xy]
    to_x = lambda v: round((v - sp['left']) / sp['width'] * 100, 2)
    to_y = lambda v: round((v - sp['top']) / sp['height'] * 100, 2)
    return {'left': to_x(min(xs)), 'top': to_y(min(ys)), 'width': round((max(xs) - min(xs)) / sp['width'] * 100, 2),
            'height': round((max(ys) - min(ys)) / sp['height'] * 100, 2)}


corners = [on_plane(TAB, TAB_TILT, u, v, .0095) for u in (-.074, .074) for v in (-.048, .048)]
manifest['tabletScreen'] = local_rect(corners, 'tablet')
manifest['canSpout'] = local_rect([SPOUT_TIP, SPOUT_TIP + Vector((.001, 0, .001))], 'can')
points = {
    'boardAnswer': on_plane(BOARD, BOARD_TILT, .085, .07 - 2 * .065, .02),
    'diary': Vector((DX + .02, DY - .01, top + .02)),
    'soil': SOIL + Vector((.02, 0, .01)),
    'wardrobe': CT + Vector((0, 0, .2)),
}
manifest['points'] = {k: dict(zip(('x', 'y'), (pct(c) for c in proj(v)))) for k, v in points.items()}
manifest['bubby'] = {'height': pct(bubby_h_), 'width': pct(bubby_w_)}
with open(os.path.join(LAYERS, 'manifest.json'), 'w') as handle:
    json.dump(manifest, handle, indent=1)

P = lambda v: f'{v * 100:.2f}%'
css = ['/* GENERATED by blender/build_locker.py (LOCKER_PLATE=1). Do not edit by hand. */',
       ':root { --locker-aspect: %.4f; }' % (RES[0] / RES[1])]
for name, rr in hotspots.items():
    css.append(f'.room-menu [data-panel="{name}"] {{ left:{P(rr["left"])}; top:{P(rr["top"])}; '
               f'width:{P(rr["width"])}; height:{P(rr["height"])}; }}')
css.append(f'.child[data-room-open] .pet-area .kr-mascot-button {{ width:{P(bubby_w)}; '
           f'left:{P(feet[0] - bubby_w / 2)}; bottom:{P(1 - feet[1] - .02)}; }}')
css.append(f'.shelf-anchor {{ top:{P(feet[1] - .02)}; left:{P(feet[0] - .045)}; width:9%; height:11%; }}')
css.append(f'.cushion-anchor {{ top:{P(pillow_top[1] - .44 * bubby_h)}; left:{P(pillow_top[0] - .035)}; width:7%; height:8%; }}')
css.append(f'.icon-anchor {{ top:calc({P(star_pos[1])} - 22px); left:calc({P(star_pos[0])} - 22px); width:5%; aspect-ratio:1; }}')
with open(os.path.join(ROOT, 'public', 'locker-room.css'), 'w') as handle:
    handle.write('\n'.join(css) + '\n')
print('MANIFEST', len(manifest['sprites']), 'sprites', len(manifest['bulbs']), 'bulbs')
