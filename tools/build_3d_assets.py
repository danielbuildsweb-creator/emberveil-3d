"""
Blender 4.0+ headless asset generator for Emberveil 3D.
Builds stylized, PBR-textured, joint-pivoted dark-fantasy characters, bosses,
and environment props, exporting them as glTF 2.0 (.glb) into public/models/.

Coordinate convention:
  Blender: +X right, -Y forward, +Z up (feet at Z = 0)
  glTF (export_yup=True): +X right, +Z forward, +Y up (feet at Y = 0)
"""

import math
import os
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Material Helpers
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, metallic=0.0, roughness=0.65, emission=None, emission_strength=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def get_palette():
    return {
        "obsidian": make_mat("Obsidian", (0.11, 0.10, 0.10), metallic=0.68, roughness=0.38),
        "iron": make_mat("Iron", (0.28, 0.27, 0.26), metallic=0.82, roughness=0.40),
        "steel": make_mat("Steel", (0.62, 0.61, 0.59), metallic=0.92, roughness=0.25),
        "gold": make_mat("AntiqueGold", (0.78, 0.56, 0.22), metallic=0.90, roughness=0.30),
        "bronze": make_mat("WeatheredBronze", (0.48, 0.36, 0.22), metallic=0.78, roughness=0.44),
        "verdigris": make_mat("Verdigris", (0.22, 0.32, 0.28), metallic=0.55, roughness=0.56),
        "leather": make_mat("OiledLeather", (0.17, 0.11, 0.07), metallic=0.05, roughness=0.74),
        "leather_dark": make_mat("DarkLeather", (0.09, 0.07, 0.06), metallic=0.08, roughness=0.68),
        "cloth_crimson": make_mat("ClothCrimson", (0.40, 0.09, 0.07), metallic=0.02, roughness=0.84),
        "cloth_charcoal": make_mat("ClothCharcoal", (0.12, 0.11, 0.11), metallic=0.02, roughness=0.86),
        "cloth_slate": make_mat("ClothSlate", (0.16, 0.18, 0.20), metallic=0.03, roughness=0.85),
        "fur": make_mat("FurMantle", (0.24, 0.19, 0.15), metallic=0.0, roughness=0.95),
        "skin_hero": make_mat("HeroSkin", (0.64, 0.45, 0.34), metallic=0.0, roughness=0.72),
        "skin_goblin": make_mat("GoblinSkin", (0.27, 0.35, 0.19), metallic=0.0, roughness=0.72),
        "bone": make_mat("Bone", (0.76, 0.70, 0.58), metallic=0.0, roughness=0.65),
        "wood": make_mat("CharredWood", (0.16, 0.11, 0.07), metallic=0.0, roughness=0.88),
        "pine": make_mat("PineFoliage", (0.08, 0.14, 0.10), metallic=0.0, roughness=0.90),
        "stone": make_mat("Stone", (0.25, 0.24, 0.22), metallic=0.04, roughness=0.86),
        "stone_dark": make_mat("StoneDark", (0.13, 0.12, 0.11), metallic=0.06, roughness=0.84),
        "bark": make_mat("CharredBark", (0.14, 0.11, 0.09), metallic=0.0, roughness=0.92),
        "moss": make_mat("Moss", (0.18, 0.25, 0.13), metallic=0.0, roughness=0.94),
        "ember_glow": make_mat(
            "EmberGlow", (1.0, 0.52, 0.12), metallic=0.0, roughness=0.25,
            emission=(1.0, 0.48, 0.10), emission_strength=4.8,
        ),
        "gold_glow": make_mat(
            "GoldGlow", (1.0, 0.78, 0.32), metallic=0.0, roughness=0.2,
            emission=(1.0, 0.72, 0.24), emission_strength=4.2,
        ),
        "eye_red": make_mat(
            "EyeRed", (1.0, 0.28, 0.10), metallic=0.0, roughness=0.2,
            emission=(1.0, 0.26, 0.08), emission_strength=5.0,
        ),
    }


def make_pivot(name, location=(0, 0, 0), parent=None):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_size = 0.1
    bpy.context.collection.objects.link(empty)
    empty.location = location
    if parent is not None:
        empty.parent = parent
    return empty


def finish_obj(obj, name, mat, parent=None, bevel_width=0.0, smooth=True):
    obj.name = name
    if len(obj.data.materials) == 0:
        obj.data.materials.append(mat)
    else:
        obj.data.materials[0] = mat
    if bevel_width > 0.0:
        mod = obj.modifiers.new("Bevel", type="BEVEL")
        mod.width = bevel_width
        mod.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if parent is not None:
        obj.parent = parent
    return obj


def add_box(name, size, loc, mat, parent=None, rot=(0, 0, 0), bevel=0.015, smooth=True):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_obj(obj, name, mat, parent, bevel_width=bevel, smooth=smooth)


def add_cyl(name, r1, r2, depth, loc, mat, parent=None, rot=(0, 0, 0), segs=12, smooth=True):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    return finish_obj(obj, name, mat, parent, bevel_width=0.0, smooth=smooth)


def add_sphere(name, radius, loc, mat, parent=None, scale=(1, 1, 1), segs=14, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_obj(obj, name, mat, parent, bevel_width=0.0, smooth=True)


def add_torus(name, major_r, minor_r, loc, mat, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=18, minor_segments=8,
        major_radius=major_r, minor_radius=minor_r,
        location=loc, rotation=rot,
    )
    obj = bpy.context.active_object
    return finish_obj(obj, name, mat, parent, bevel_width=0.0, smooth=True)


def add_extruded_poly(name, points_2d, thickness, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    verts = [bm.verts.new((p[0], p[1], -thickness * 0.5)) for p in points_2d]
    face = bm.faces.new(verts)
    geom = bmesh.ops.extrude_face_region(bm, geom=[face])
    extruded_verts = [e for e in geom["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=extruded_verts, vec=(0, 0, thickness))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    return finish_obj(obj, name, mat, parent, bevel_width=0.008, smooth=False)


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        use_selection=False,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"Exported {filename} ({size_kb:.1f} KB)")


# ---------------------------------------------------------------------------
# 1. Iron Warden (Hero Knight)
# ---------------------------------------------------------------------------

def build_hero_warden():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 1.0), root)

    # Armored cuirass & waist
    add_box("chest", (0.52, 0.34, 0.52), (0, 0, 0.28), p["obsidian"], torso, bevel=0.04)
    add_box("chest_trim", (0.36, 0.36, 0.08), (0, -0.01, 0.44), p["gold"], torso, bevel=0.01)
    add_cyl("belt", 0.23, 0.25, 0.14, (0, 0, -0.02), p["leather"], torso, segs=12)
    add_box("buckle", (0.12, 0.06, 0.11), (0, -0.22, -0.02), p["gold"], torso, bevel=0.01)
    add_box("tasset_front", (0.28, 0.06, 0.28), (0, -0.20, -0.18), p["cloth_crimson"], torso, bevel=0.01)
    # Fur mantle around shoulders
    add_torus("fur_mantle", 0.28, 0.09, (0, 0.01, 0.54), p["fur"], torso, rot=(0.12, 0, 0))

    # Cape
    cape = make_pivot("cape", (0, 0.18, 0.50), torso)
    add_extruded_poly(
        "cape_mesh",
        [(-0.26, 0.0), (0.26, 0.0), (0.40, -1.08), (0.0, -1.16), (-0.40, -1.08)],
        0.04, p["cloth_crimson"], cape, loc=(0, 0.03, 0), rot=(math.radians(82), 0, 0),
    )

    # Head / Crested Greathelm
    head = make_pivot("head", (0, 0, 0.62), torso)
    add_cyl("neck", 0.10, 0.12, 0.14, (0, 0, 0.03), p["iron"], head, segs=10)
    add_cyl("helm", 0.19, 0.16, 0.34, (0, 0, 0.22), p["obsidian"], head, segs=12)
    add_sphere("helm_dome", 0.165, (0, 0, 0.36), p["obsidian"], head)
    add_box("visor", (0.24, 0.10, 0.045), (0, -0.15, 0.24), p["gold"], head, bevel=0.008)
    add_box("visor_glow", (0.18, 0.04, 0.02), (0, -0.19, 0.24), p["gold_glow"], head, bevel=0.002)
    add_box("crest", (0.05, 0.28, 0.16), (0, 0.02, 0.48), p["gold"], head, bevel=0.01)

    # Left Arm + Heater Shield
    arm_l = make_pivot("arm_l", (-0.37, 0, 0.45), torso)
    add_sphere("pauldron_l", 0.16, (0, 0, 0.03), p["obsidian"], arm_l, scale=(1.1, 1.0, 0.85))
    add_torus("pauldron_rim_l", 0.14, 0.025, (0, 0, -0.02), p["gold"], arm_l)
    add_cyl("bicep_l", 0.09, 0.08, 0.32, (-0.02, 0, -0.16), p["iron"], arm_l, segs=10)
    add_cyl("gauntlet_l", 0.085, 0.075, 0.30, (-0.02, -0.04, -0.44), p["obsidian"], arm_l, rot=(0.25, 0, 0), segs=10)
    shield_pts = [(-0.24, 0.30), (0.24, 0.30), (0.22, -0.10), (0.0, -0.38), (-0.22, -0.10)]
    add_extruded_poly("shield", shield_pts, 0.06, p["obsidian"], arm_l, loc=(-0.15, -0.16, -0.34), rot=(math.radians(88), 0, math.radians(-22)))
    add_box("shield_cross_v", (0.06, 0.04, 0.56), (-0.17, -0.20, -0.35), p["gold"], arm_l, rot=(0, 0, math.radians(-22)), bevel=0.006)
    add_box("shield_cross_h", (0.34, 0.04, 0.06), (-0.17, -0.20, -0.24), p["gold"], arm_l, rot=(0, 0, math.radians(-22)), bevel=0.006)

    # Right Arm + Gilded Broadsword
    arm_r = make_pivot("arm_r", (0.37, 0, 0.45), torso)
    add_sphere("pauldron_r", 0.16, (0, 0, 0.03), p["obsidian"], arm_r, scale=(1.1, 1.0, 0.85))
    add_torus("pauldron_rim_r", 0.14, 0.025, (0, 0, -0.02), p["gold"], arm_r)
    add_cyl("bicep_r", 0.09, 0.08, 0.32, (0.02, 0, -0.16), p["iron"], arm_r, segs=10)
    add_cyl("gauntlet_r", 0.085, 0.075, 0.30, (0.02, -0.04, -0.44), p["obsidian"], arm_r, rot=(0.25, 0, 0), segs=10)
    wpn = make_pivot("weapon", (0.02, -0.12, -0.54), arm_r)
    add_cyl("hilt", 0.032, 0.032, 0.28, (0, 0, 0.0), p["leather"], wpn, rot=(math.radians(78), 0, 0), segs=8)
    add_sphere("pommel", 0.048, (0, 0.15, 0.03), p["gold"], wpn)
    add_box("crossguard", (0.36, 0.06, 0.07), (0, -0.12, -0.02), p["gold"], wpn, bevel=0.01)
    blade_pts = [(-0.07, 0.0), (0.07, 0.0), (0.052, 1.12), (0.0, 1.32), (-0.052, 1.12)]
    add_extruded_poly("blade", blade_pts, 0.032, p["steel"], wpn, loc=(0, -0.14, -0.02), rot=(math.radians(12), 0, 0))
    add_box("blade_fuller", (0.026, 0.04, 0.92), (0, -0.60, 0.07), p["gold_glow"], wpn, rot=(math.radians(78), 0, 0), bevel=0.002)

    # Legs
    leg_l = make_pivot("leg_l", (-0.15, 0, 0.90), root)
    add_cyl("thigh_l", 0.12, 0.10, 0.44, (0, 0, -0.22), p["iron"], leg_l, segs=10)
    add_cyl("greave_l", 0.10, 0.09, 0.40, (0, 0, -0.62), p["obsidian"], leg_l, segs=10)
    add_box("boot_l", (0.16, 0.28, 0.12), (0, -0.06, -0.84), p["obsidian"], leg_l, bevel=0.02)

    leg_r = make_pivot("leg_r", (0.15, 0, 0.90), root)
    add_cyl("thigh_r", 0.12, 0.10, 0.44, (0, 0, -0.22), p["iron"], leg_r, segs=10)
    add_cyl("greave_r", 0.10, 0.09, 0.40, (0, 0, -0.62), p["obsidian"], leg_r, segs=10)
    add_box("boot_r", (0.16, 0.28, 0.12), (0, -0.06, -0.84), p["obsidian"], leg_r, bevel=0.02)

    export_glb("hero_warden.glb")


# ---------------------------------------------------------------------------
# 2. Ember Arcanist (Hero Mage)
# ---------------------------------------------------------------------------

def build_hero_arcanist():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 0.98), root)

    # Flowing robe skirt + waist sash
    add_cyl("robe_skirt", 0.40, 0.22, 0.96, (0, 0, -0.48), p["cloth_charcoal"], torso, segs=14)
    add_box("stole", (0.14, 0.44, 0.88), (0, -0.08, -0.42), p["cloth_crimson"], torso, bevel=0.015)
    add_box("torso_robe", (0.44, 0.30, 0.56), (0, 0, 0.28), p["cloth_crimson"], torso, bevel=0.04)
    add_torus("sash", 0.23, 0.045, (0, 0, -0.02), p["gold"], torso)
    add_torus("collar", 0.26, 0.065, (0, 0.01, 0.54), p["gold"], torso)

    cape = make_pivot("cape", (0, 0.16, 0.52), torso)
    add_extruded_poly(
        "cape_mesh",
        [(-0.28, 0.0), (0.28, 0.0), (0.44, -1.16), (0.0, -1.24), (-0.44, -1.16)],
        0.04, p["cloth_charcoal"], cape, loc=(0, 0.02, 0), rot=(math.radians(82), 0, 0),
    )

    head = make_pivot("head", (0, 0, 0.60), torso)
    add_sphere("face", 0.145, (0, -0.03, 0.22), p["skin_hero"], head)
    add_cyl("beard", 0.10, 0.03, 0.24, (0, -0.10, 0.08), p["bone"], head, segs=10)
    add_cyl("hood", 0.22, 0.14, 0.36, (0, 0.02, 0.30), p["cloth_charcoal"], head, rot=(0.18, 0, 0), segs=12)
    add_sphere("eye_l", 0.022, (-0.055, -0.155, 0.25), p["gold_glow"], head)
    add_sphere("eye_r", 0.022, (0.055, -0.155, 0.25), p["gold_glow"], head)

    arm_l = make_pivot("arm_l", (-0.31, 0, 0.45), torso)
    add_cyl("sleeve_l", 0.09, 0.13, 0.54, (-0.04, -0.04, -0.26), p["cloth_charcoal"], arm_l, rot=(0.2, 0, 0), segs=10)
    add_sphere("orb_hand", 0.09, (-0.05, -0.16, -0.50), p["ember_glow"], arm_l)

    arm_r = make_pivot("arm_r", (0.31, 0, 0.45), torso)
    add_cyl("sleeve_r", 0.09, 0.13, 0.54, (0.04, -0.04, -0.26), p["cloth_charcoal"], arm_r, rot=(0.2, 0, 0), segs=10)
    wpn = make_pivot("weapon", (0.06, -0.18, -0.46), arm_r)
    add_cyl("staff_shaft", 0.035, 0.042, 1.92, (0, -0.05, 0.22), p["wood"], wpn, segs=10)
    add_torus("staff_cage", 0.14, 0.025, (0, -0.05, 1.18), p["gold"], wpn, rot=(math.radians(90), 0, 0))
    add_torus("staff_cage2", 0.14, 0.025, (0, -0.05, 1.18), p["gold"], wpn, rot=(math.radians(90), 0, math.radians(90)))
    add_sphere("staff_ember", 0.095, (0, -0.05, 1.18), p["ember_glow"], wpn)

    leg_l = make_pivot("leg_l", (-0.12, 0, 0.50), root)
    add_box("boot_l", (0.14, 0.24, 0.12), (0, -0.05, -0.44), p["leather"], leg_l, bevel=0.02)
    leg_r = make_pivot("leg_r", (0.12, 0, 0.50), root)
    add_box("boot_r", (0.14, 0.24, 0.12), (0, -0.05, -0.44), p["leather"], leg_r, bevel=0.02)

    export_glb("hero_arcanist.glb")


# ---------------------------------------------------------------------------
# 3. Nightblade (Hero Rogue)
# ---------------------------------------------------------------------------

def build_hero_nightblade():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 0.96), root)

    add_box("jacket", (0.44, 0.28, 0.52), (0, 0, 0.26), p["leather_dark"], torso, bevel=0.04)
    add_box("harness", (0.38, 0.30, 0.07), (0, 0, 0.30), p["leather"], torso, rot=(0, 0.5, 0), bevel=0.01)
    add_box("harness2", (0.38, 0.30, 0.07), (0, 0, 0.30), p["leather"], torso, rot=(0, -0.5, 0), bevel=0.01)
    add_torus("belt", 0.22, 0.045, (0, 0, -0.01), p["leather"], torso)
    add_torus("scarf", 0.21, 0.075, (0, 0.0, 0.54), p["cloth_slate"], torso)

    cape = make_pivot("cape", (0, 0.16, 0.52), torso)
    add_extruded_poly(
        "scarf_tail",
        [(-0.14, 0.0), (0.14, 0.0), (0.24, -1.04), (0.04, -0.92), (-0.18, -1.12)],
        0.03, p["cloth_slate"], cape, loc=(0, 0.02, 0), rot=(math.radians(78), 0, 0),
    )

    head = make_pivot("head", (0, 0, 0.60), torso)
    add_sphere("head_skin", 0.15, (0, -0.02, 0.20), p["skin_hero"], head)
    add_box("mask", (0.22, 0.12, 0.14), (0, -0.11, 0.14), p["cloth_charcoal"], head, bevel=0.02)
    add_cyl("hood", 0.21, 0.13, 0.34, (0, 0.03, 0.28), p["cloth_charcoal"], head, rot=(0.25, 0, 0), segs=12)
    add_sphere("eye_l", 0.02, (-0.055, -0.155, 0.22), p["gold_glow"], head)
    add_sphere("eye_r", 0.02, (0.055, -0.155, 0.22), p["gold_glow"], head)

    def make_dagger(parent, side):
        sx = -1 if side == "l" else 1
        wpn = make_pivot(f"dagger_{side}", (sx * 0.03, -0.12, -0.50), parent)
        add_cyl(f"dhilt_{side}", 0.025, 0.025, 0.20, (0, 0, 0), p["leather"], wpn, rot=(math.radians(75), 0, 0), segs=8)
        add_box(f"dguard_{side}", (0.16, 0.04, 0.04), (0, -0.08, 0), p["bronze"], wpn, bevel=0.006)
        pts = [(-0.042, 0.0), (0.042, 0.0), (0.055, 0.38), (0.01, 0.62), (-0.03, 0.38)]
        add_extruded_poly(f"dblade_{side}", pts, 0.022, p["steel"], wpn, loc=(0, -0.10, 0), rot=(math.radians(15), 0, 0))
        return wpn

    arm_l = make_pivot("arm_l", (-0.31, 0, 0.44), torso)
    add_sphere("pad_l", 0.11, (0, 0, 0.02), p["leather"], arm_l)
    add_cyl("sleeve_l", 0.08, 0.07, 0.50, (-0.02, -0.04, -0.25), p["leather_dark"], arm_l, rot=(0.2, 0, 0), segs=10)
    make_dagger(arm_l, "l")

    arm_r = make_pivot("arm_r", (0.31, 0, 0.44), torso)
    add_sphere("pad_r", 0.11, (0, 0, 0.02), p["leather"], arm_r)
    add_cyl("sleeve_r", 0.08, 0.07, 0.50, (0.02, -0.04, -0.25), p["leather_dark"], arm_r, rot=(0.2, 0, 0), segs=10)
    make_dagger(arm_r, "r")

    leg_l = make_pivot("leg_l", (-0.13, 0, 0.88), root)
    add_cyl("thigh_l", 0.10, 0.085, 0.44, (0, 0, -0.22), p["cloth_charcoal"], leg_l, segs=10)
    add_cyl("shin_l", 0.085, 0.075, 0.38, (0, 0, -0.60), p["leather"], leg_l, segs=10)
    add_box("boot_l", (0.13, 0.25, 0.11), (0, -0.05, -0.82), p["leather_dark"], leg_l, bevel=0.02)

    leg_r = make_pivot("leg_r", (0.13, 0, 0.88), root)
    add_cyl("thigh_r", 0.10, 0.085, 0.44, (0, 0, -0.22), p["cloth_charcoal"], leg_r, segs=10)
    add_cyl("shin_r", 0.085, 0.075, 0.38, (0, 0, -0.60), p["leather"], leg_r, segs=10)
    add_box("boot_r", (0.13, 0.25, 0.11), (0, -0.05, -0.82), p["leather_dark"], leg_r, bevel=0.02)

    export_glb("hero_nightblade.glb")


# ---------------------------------------------------------------------------
# 4. Enemy: Goblin Marauder
# ---------------------------------------------------------------------------

def build_enemy_goblin():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 0.68), root)

    add_box("body", (0.44, 0.32, 0.42), (0, 0, 0.20), p["skin_goblin"], torso, bevel=0.06)
    add_box("scrap_plate", (0.46, 0.34, 0.22), (0, -0.02, 0.24), p["iron"], torso, bevel=0.02)
    add_cyl("loin", 0.24, 0.22, 0.20, (0, 0, -0.06), p["leather"], torso, segs=10)

    head = make_pivot("head", (0, -0.06, 0.44), torso)
    add_sphere("skull", 0.21, (0, 0, 0.14), p["skin_goblin"], head, scale=(1.1, 1.0, 0.92))
    add_cyl("ear_l", 0.06, 0.01, 0.30, (-0.28, 0.04, 0.16), p["skin_goblin"], head, rot=(0, 1.35, -0.3))
    add_cyl("ear_r", 0.06, 0.01, 0.30, (0.28, 0.04, 0.16), p["skin_goblin"], head, rot=(0, -1.35, 0.3))
    add_cyl("nose", 0.045, 0.015, 0.14, (0, -0.22, 0.12), p["skin_goblin"], head, rot=(math.radians(95), 0, 0))
    add_sphere("eye_l", 0.032, (-0.08, -0.19, 0.18), p["gold_glow"], head)
    add_sphere("eye_r", 0.032, (0.08, -0.19, 0.18), p["gold_glow"], head)
    add_cyl("tusk_l", 0.018, 0.005, 0.09, (-0.07, -0.20, 0.04), p["bone"], head, rot=(0.4, 0, -0.15))
    add_cyl("tusk_r", 0.018, 0.005, 0.09, (0.07, -0.20, 0.04), p["bone"], head, rot=(0.4, 0, 0.15))

    arm_l = make_pivot("arm_l", (-0.30, 0, 0.34), torso)
    add_cyl("arm_l_m", 0.08, 0.07, 0.44, (-0.04, -0.02, -0.20), p["skin_goblin"], arm_l, segs=10)
    add_cyl("buckler", 0.24, 0.24, 0.05, (-0.12, -0.14, -0.32), p["bronze"], arm_l, rot=(math.radians(90), 0, math.radians(-20)), segs=10)

    arm_r = make_pivot("arm_r", (0.30, 0, 0.34), torso)
    add_sphere("scrap_pad", 0.14, (0, 0, 0.04), p["iron"], arm_r)
    add_cyl("arm_r_m", 0.08, 0.07, 0.44, (0.04, -0.02, -0.20), p["skin_goblin"], arm_r, segs=10)
    wpn = make_pivot("weapon", (0.05, -0.12, -0.40), arm_r)
    add_cyl("handle", 0.03, 0.03, 0.32, (0, 0, 0), p["wood"], wpn, rot=(math.radians(80), 0, 0), segs=8)
    add_extruded_poly(
        "cleaver",
        [(-0.04, 0.0), (0.08, 0.0), (0.20, 0.65), (0.04, 0.80), (-0.06, 0.65)],
        0.045, p["bronze"], wpn, loc=(0, -0.14, 0), rot=(math.radians(10), 0, 0),
    )

    leg_l = make_pivot("leg_l", (-0.14, 0, 0.60), root)
    add_cyl("leg_l_m", 0.09, 0.075, 0.50, (0, 0, -0.25), p["skin_goblin"], leg_l, segs=10)
    add_box("foot_l", (0.14, 0.24, 0.10), (0, -0.06, -0.54), p["leather"], leg_l, bevel=0.02)

    leg_r = make_pivot("leg_r", (0.14, 0, 0.60), root)
    add_cyl("leg_r_m", 0.09, 0.075, 0.50, (0, 0, -0.25), p["skin_goblin"], leg_r, segs=10)
    add_box("foot_r", (0.14, 0.24, 0.10), (0, -0.06, -0.54), p["leather"], leg_r, bevel=0.02)

    export_glb("enemy_goblin.glb")


# ---------------------------------------------------------------------------
# 5. Enemy: Ashen Wolf Stalker (Quadruped)
# ---------------------------------------------------------------------------

def build_enemy_stalker():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 0.86), root)

    add_box("chest", (0.54, 0.82, 0.52), (0, -0.16, 0.04), p["bark"], torso, bevel=0.08)
    add_box("rump", (0.44, 0.66, 0.42), (0, 0.44, 0.0), p["bark"], torso, bevel=0.07)
    add_box("ember_rib", (0.36, 0.42, 0.10), (0, -0.14, -0.20), p["ember_glow"], torso, bevel=0.02)
    # Dorsal spines
    for i, y in enumerate([-0.42, -0.18, 0.06, 0.30, 0.54]):
        add_cyl(f"spine_{i}", 0.07, 0.01, 0.28 + (0.06 if i == 1 else 0.0), (0, y, 0.34), p["wood"], torso, rot=(0.35, 0, 0), segs=6)

    head = make_pivot("head", (0, -0.62, 0.20), torso)
    add_box("cranium", (0.36, 0.36, 0.30), (0, -0.08, 0.04), p["bark"], head, bevel=0.05)
    add_box("snout", (0.20, 0.32, 0.18), (0, -0.34, -0.02), p["wood"], head, bevel=0.03)
    add_cyl("ear_l", 0.07, 0.01, 0.22, (-0.14, 0.0, 0.24), p["bark"], head, rot=(-0.2, 0.2, 0))
    add_cyl("ear_r", 0.07, 0.01, 0.22, (0.14, 0.0, 0.24), p["bark"], head, rot=(-0.2, -0.2, 0))
    add_sphere("eye_l", 0.036, (-0.11, -0.25, 0.09), p["ember_glow"], head)
    add_sphere("eye_r", 0.036, (0.11, -0.25, 0.09), p["ember_glow"], head)

    tail = make_pivot("tail", (0, 0.72, 0.06), torso)
    add_cyl("tail_m", 0.08, 0.02, 0.72, (0, 0.28, 0.14), p["bark"], tail, rot=(-1.1, 0, 0), segs=8)

    for nm, loc in [
        ("leg_fl", (-0.24, -0.44, -0.08)),
        ("leg_fr", (0.24, -0.44, -0.08)),
        ("leg_bl", (-0.22, 0.50, -0.08)),
        ("leg_br", (0.22, 0.50, -0.08)),
    ]:
        lg = make_pivot(nm, loc, torso)
        add_cyl(f"{nm}_u", 0.10, 0.07, 0.44, (0, 0, -0.22), p["bark"], lg, segs=8)
        add_cyl(f"{nm}_l", 0.07, 0.055, 0.36, (0, 0, -0.56), p["wood"], lg, segs=8)
        add_box(f"{nm}_paw", (0.12, 0.18, 0.08), (0, -0.04, -0.74), p["obsidian"], lg, bevel=0.015)

    export_glb("enemy_stalker.glb")


# ---------------------------------------------------------------------------
# 6. Enemy: Ironbound Wraith
# ---------------------------------------------------------------------------

def build_enemy_wraith():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 1.18), root)

    add_cyl("cloak_lower", 0.46, 0.22, 0.96, (0, 0, -0.48), p["cloth_charcoal"], torso, segs=12)
    add_box("plate", (0.50, 0.34, 0.56), (0, 0, 0.28), p["iron"], torso, bevel=0.04)
    add_sphere("core_flame", 0.16, (0, -0.06, 0.28), p["gold_glow"], torso)
    add_torus("chain1", 0.26, 0.03, (0, 0, 0.22), p["bronze"], torso, rot=(0.45, 0.55, 0))
    add_torus("chain2", 0.26, 0.03, (0, 0, 0.22), p["bronze"], torso, rot=(0.45, -0.55, 0))

    head = make_pivot("head", (0, 0, 0.64), torso)
    add_cyl("cowl", 0.22, 0.14, 0.38, (0, 0.02, 0.22), p["cloth_charcoal"], head, rot=(0.15, 0, 0), segs=12)
    add_box("mask", (0.20, 0.12, 0.24), (0, -0.14, 0.18), p["iron"], head, bevel=0.02)
    add_sphere("eye_l", 0.028, (-0.06, -0.20, 0.21), p["ember_glow"], head)
    add_sphere("eye_r", 0.028, (0.06, -0.20, 0.21), p["ember_glow"], head)

    arm_l = make_pivot("arm_l", (-0.36, 0, 0.44), torso)
    add_sphere("pad_l", 0.16, (0, 0, 0.03), p["iron"], arm_l)
    add_cyl("arm_lm", 0.08, 0.07, 0.50, (-0.02, -0.05, -0.24), p["cloth_charcoal"], arm_l, segs=10)
    # Spectral brass lantern
    add_cyl("lantern_top", 0.10, 0.03, 0.10, (-0.02, -0.12, -0.52), p["bronze"], arm_l, segs=8)
    add_sphere("lantern_glow", 0.085, (-0.02, -0.12, -0.62), p["ember_glow"], arm_l)
    add_cyl("lantern_bot", 0.08, 0.10, 0.05, (-0.02, -0.12, -0.71), p["bronze"], arm_l, segs=8)

    arm_r = make_pivot("arm_r", (0.36, 0, 0.44), torso)
    add_sphere("pad_r", 0.16, (0, 0, 0.03), p["iron"], arm_r)
    add_cyl("arm_rm", 0.08, 0.07, 0.50, (0.02, -0.05, -0.24), p["cloth_charcoal"], arm_r, segs=10)
    wpn = make_pivot("weapon", (0.02, -0.12, -0.50), arm_r)
    add_box("wguard", (0.30, 0.06, 0.06), (0, -0.08, 0), p["bronze"], wpn, bevel=0.01)
    add_extruded_poly(
        "wblade",
        [(-0.06, 0.0), (0.06, 0.0), (0.04, 1.05), (0.0, 1.25), (-0.04, 1.05)],
        0.03, p["steel"], wpn, loc=(0, -0.10, 0), rot=(math.radians(12), 0, 0),
    )

    export_glb("enemy_wraith.glb")


# ---------------------------------------------------------------------------
# 7. Boss: Vault Sentinel (Towering Bronze Automaton)
# ---------------------------------------------------------------------------

def build_enemy_sentinel():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 1.38), root)

    add_box("cuirass", (0.86, 0.54, 0.78), (0, 0, 0.42), p["verdigris"], torso, bevel=0.06)
    add_box("chest_core", (0.44, 0.58, 0.24), (0, -0.02, 0.48), p["bronze"], torso, bevel=0.03)
    add_torus("gear_belt", 0.36, 0.08, (0, 0, 0.0), p["gold"], torso)
    add_sphere("core_eye", 0.10, (0, -0.29, 0.48), p["ember_glow"], torso)

    head = make_pivot("head", (0, 0, 0.88), torso)
    add_cyl("helm", 0.24, 0.20, 0.42, (0, 0, 0.24), p["verdigris"], head, segs=12)
    add_sphere("helm_top", 0.21, (0, 0, 0.42), p["bronze"], head)
    add_box("visor_h", (0.28, 0.08, 0.04), (0, -0.20, 0.28), p["gold_glow"], head, bevel=0.004)
    add_box("visor_v", (0.045, 0.08, 0.18), (0, -0.20, 0.20), p["gold_glow"], head, bevel=0.004)

    arm_l = make_pivot("arm_l", (-0.58, 0, 0.68), torso)
    add_sphere("pauld_l", 0.26, (0, 0, 0.06), p["bronze"], arm_l, scale=(1.1, 1.0, 0.85))
    add_torus("gear_l", 0.18, 0.04, (-0.18, -0.14, 0.08), p["gold"], arm_l, rot=(math.radians(90), 0, 0))
    add_cyl("arm_lm", 0.14, 0.12, 0.64, (-0.04, -0.02, -0.34), p["verdigris"], arm_l, segs=10)
    add_box("fist_l", (0.24, 0.24, 0.24), (-0.05, -0.08, -0.72), p["bronze"], arm_l, bevel=0.03)

    arm_r = make_pivot("arm_r", (0.58, 0, 0.68), torso)
    add_sphere("pauld_r", 0.26, (0, 0, 0.06), p["bronze"], arm_r, scale=(1.1, 1.0, 0.85))
    add_torus("gear_r", 0.18, 0.04, (0.18, -0.14, 0.08), p["gold"], arm_r, rot=(math.radians(90), 0, 0))
    add_cyl("arm_rm", 0.14, 0.12, 0.64, (0.04, -0.02, -0.34), p["verdigris"], arm_r, segs=10)
    wpn = make_pivot("weapon", (0.06, -0.14, -0.68), arm_r)
    add_cyl("shaft", 0.048, 0.048, 2.55, (0, -0.06, 0.50), p["bronze"], wpn, segs=10)
    add_extruded_poly(
        "halberd_axe",
        [(0.0, -0.24), (0.48, -0.36), (0.62, 0.04), (0.44, 0.36), (0.0, 0.22)],
        0.055, p["gold"], wpn, loc=(0, -0.06, 1.44), rot=(math.radians(90), 0, 0),
    )
    add_cyl("halberd_tip", 0.09, 0.01, 0.52, (0, -0.06, 1.98), p["steel"], wpn, segs=8)

    leg_l = make_pivot("leg_l", (-0.24, 0, 1.24), root)
    add_cyl("thigh_l", 0.18, 0.15, 0.62, (0, 0, -0.30), p["verdigris"], leg_l, segs=10)
    add_cyl("shin_l", 0.16, 0.15, 0.54, (0, 0, -0.84), p["bronze"], leg_l, segs=10)
    add_box("foot_l", (0.28, 0.42, 0.16), (0, -0.09, -1.16), p["bronze"], leg_l, bevel=0.03)

    leg_r = make_pivot("leg_r", (0.24, 0, 1.24), root)
    add_cyl("thigh_r", 0.18, 0.15, 0.62, (0, 0, -0.30), p["verdigris"], leg_r, segs=10)
    add_cyl("shin_r", 0.16, 0.15, 0.54, (0, 0, -0.84), p["bronze"], leg_r, segs=10)
    add_box("foot_r", (0.28, 0.42, 0.16), (0, -0.09, -1.16), p["bronze"], leg_r, bevel=0.03)

    export_glb("enemy_sentinel.glb")


# ---------------------------------------------------------------------------
# 8. Boss: Vaelkor, Ember Drake (Massive Winged Dragon)
# ---------------------------------------------------------------------------

def build_enemy_drake():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    torso = make_pivot("torso", (0, 0, 1.68), root)

    # Massive muscular chest + molten glowing plates
    add_sphere("body_core", 0.92, (0, 0.0, 0.10), p["obsidian"], torso, scale=(0.95, 1.38, 0.90))
    add_box("molten_chest", (0.76, 0.52, 0.68), (0, -0.78, 0.14), p["ember_glow"], torso, rot=(0.4, 0, 0), bevel=0.08)
    add_box("armor_plate_1", (0.88, 0.18, 0.14), (0, -0.98, 0.34), p["obsidian"], torso, rot=(0.4, 0, 0), bevel=0.02)
    add_box("armor_plate_2", (0.78, 0.18, 0.14), (0, -1.04, 0.06), p["obsidian"], torso, rot=(0.4, 0, 0), bevel=0.02)

    # Neck & Horned Head
    head = make_pivot("head", (0, -0.95, 0.72), torso)
    add_cyl("neck", 0.38, 0.28, 1.05, (0, -0.22, 0.30), p["obsidian"], head, rot=(-0.55, 0, 0), segs=10)
    add_box("skull", (0.58, 0.72, 0.44), (0, -0.68, 0.68), p["obsidian"], head, bevel=0.06)
    add_box("snout", (0.36, 0.56, 0.24), (0, -1.20, 0.62), p["obsidian"], head, bevel=0.04)
    add_box("jaw_glow", (0.28, 0.44, 0.10), (0, -1.16, 0.46), p["ember_glow"], head, bevel=0.02)
    add_sphere("eye_l", 0.062, (-0.24, -0.88, 0.78), p["ember_glow"], head)
    add_sphere("eye_r", 0.062, (0.24, -0.88, 0.78), p["ember_glow"], head)
    # Sweeping horns
    for sx in (-1, 1):
        add_cyl(f"horn_a_{sx}", 0.095, 0.015, 0.92, (sx * 0.28, -0.30, 1.08), p["bone"], head, rot=(0.85, sx * 0.35, 0), segs=8)
        add_cyl(f"horn_b_{sx}", 0.065, 0.012, 0.56, (sx * 0.34, -0.52, 0.88), p["obsidian"], head, rot=(1.0, sx * 0.55, 0), segs=8)

    # Articulated Wings
    for sx, nm in [(-1, "wing_l"), (1, "wing_r")]:
        w = make_pivot(nm, (sx * 0.66, 0.08, 0.64), torso)
        add_cyl(f"{nm}_bone1", 0.09, 0.06, 1.45, (sx * 0.64, 0.12, 0.52), p["obsidian"], w, rot=(0, sx * 1.05, 0), segs=8)
        add_cyl(f"{nm}_bone2", 0.065, 0.03, 1.65, (sx * 1.85, 0.24, 0.86), p["obsidian"], w, rot=(0, sx * 1.38, 0), segs=8)
        pts = [
            (0.0, 0.0), (sx * 1.25, 0.88), (sx * 2.58, 0.95),
            (sx * 2.20, 0.12), (sx * 1.55, -0.32), (sx * 0.92, -0.22), (sx * 0.20, -0.52),
        ]
        add_extruded_poly(f"{nm}_mem", pts, 0.04, p["cloth_crimson"], w, loc=(0, 0.18, 0.0), rot=(math.radians(82), 0, 0))

    # Tail
    tail = make_pivot("tail", (0, 1.08, -0.10), torso)
    add_cyl("tail_seg1", 0.30, 0.16, 1.25, (0, 0.58, -0.14), p["obsidian"], tail, rot=(-1.35, 0, 0), segs=10)
    add_cyl("tail_seg2", 0.16, 0.05, 1.15, (0, 1.62, -0.22), p["obsidian"], tail, rot=(-1.55, 0, 0), segs=8)
    add_cyl("tail_spike", 0.12, 0.01, 0.42, (0, 2.25, -0.12), p["ember_glow"], tail, rot=(-1.3, 0, 0), segs=6)

    # Sturdy Legs
    for nm, loc in [
        ("leg_fl", (-0.64, -0.55, -0.28)),
        ("leg_fr", (0.64, -0.55, -0.28)),
        ("leg_bl", (-0.60, 0.58, -0.26)),
        ("leg_br", (0.60, 0.58, -0.26)),
    ]:
        lg = make_pivot(nm, loc, torso)
        add_cyl(f"{nm}_u", 0.24, 0.18, 0.78, (0, 0, -0.36), p["obsidian"], lg, segs=10)
        add_cyl(f"{nm}_l", 0.18, 0.15, 0.68, (0, 0, -0.96), p["obsidian"], lg, segs=10)
        add_box(f"{nm}_claw", (0.34, 0.46, 0.16), (0, -0.12, -1.32), p["obsidian"], lg, bevel=0.03)

    export_glb("enemy_drake.glb")


# ---------------------------------------------------------------------------
# 9. Environment Props (Pine, Ruined Arch, Wayshrine)
# ---------------------------------------------------------------------------

def build_prop_pine():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    add_cyl("trunk", 0.28, 0.10, 2.4, (0, 0, 1.2), p["bark"], root, segs=8)
    add_cyl("roots", 0.52, 0.26, 0.45, (0, 0, 0.22), p["bark"], root, segs=7)
    for i, (r, h, z) in enumerate([(1.38, 1.45, 2.15), (1.12, 1.35, 3.05), (0.86, 1.20, 3.88), (0.56, 1.05, 4.62)]):
        add_cyl(f"tier_{i}", r, 0.08, h, (0, 0, z), p["pine"], root, rot=(0, 0, i * 0.55), segs=7, smooth=False)
    export_glb("prop_pine.glb")


def build_prop_arch():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    for sx in (-1, 1):
        add_box(f"base_{sx}", (0.95, 0.95, 0.55), (sx * 1.65, 0, 0.275), p["stone_dark"], root, bevel=0.04)
        add_box(f"pillar_{sx}", (0.68, 0.68, 3.60), (sx * 1.65, 0, 2.35), p["stone"], root, bevel=0.04)
        add_box(f"cap_{sx}", (0.96, 0.96, 0.36), (sx * 1.65, 0, 4.30), p["bronze"], root, bevel=0.03)
    add_box("lintel", (4.45, 0.88, 0.56), (0, 0, 4.74), p["stone"], root, bevel=0.05)
    add_box("keystone", (0.76, 1.02, 0.72), (0, 0, 4.82), p["gold"], root, bevel=0.03)
    # Glowing lantern hanging beneath lintel
    add_cyl("chain", 0.03, 0.03, 0.62, (0, 0, 4.18), p["iron"], root, segs=6)
    add_sphere("lantern", 0.19, (0, 0, 3.78), p["ember_glow"], root)
    export_glb("prop_arch.glb")


def build_prop_shrine():
    clear_scene()
    p = get_palette()
    root = make_pivot("root")
    add_cyl("step1", 1.35, 1.25, 0.24, (0, 0, 0.12), p["stone_dark"], root, segs=8, smooth=False)
    add_cyl("step2", 0.92, 0.84, 0.26, (0, 0, 0.36), p["stone"], root, segs=8, smooth=False)
    add_box("altar", (0.76, 0.76, 1.05), (0, 0, 1.02), p["stone"], root, bevel=0.04)
    add_box("trim", (0.90, 0.90, 0.16), (0, 0, 1.60), p["gold"], root, bevel=0.02)
    add_cyl("pillar_l", 0.14, 0.10, 1.35, (-0.52, 0, 1.15), p["stone_dark"], root, segs=6)
    add_cyl("pillar_r", 0.14, 0.10, 1.35, (0.52, 0, 1.15), p["stone_dark"], root, segs=6)
    add_cyl("crystal", 0.22, 0.02, 0.76, (0, 0, 2.28), p["ember_glow"], root, segs=6, smooth=False)
    add_torus("ring", 0.44, 0.035, (0, 0, 2.22), p["gold"], root, rot=(math.radians(78), 0.25, 0))
    export_glb("prop_shrine.glb")


def main():
    build_hero_warden()
    build_hero_arcanist()
    build_hero_nightblade()
    build_enemy_goblin()
    build_enemy_stalker()
    build_enemy_wraith()
    build_enemy_sentinel()
    build_enemy_drake()
    build_prop_pine()
    build_prop_arch()
    build_prop_shrine()
    print("All 11 Emberveil Blender GLB assets exported successfully.")


if __name__ == "__main__":
    main()
