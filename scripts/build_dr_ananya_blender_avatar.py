"""Build Dr. Ananya's photo-relief Blender avatar and GLB blendshape asset.

Run from the repository root:
    blender --background --python scripts/build_dr_ananya_blender_avatar.py

The photo remains the identity source. The dense relief mesh adds subtle depth and
exports facial and hair morph targets for the web avatar rig; it is not a full
volumetric scan or a replacement for a licensed 3D head model.
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parents[1]
PHOTO = ROOT / "frontend/public/doctor/dr_ananya.jpg"
OUT_DIR = ROOT / "frontend/public/avatars"
BLEND_DIR = ROOT / "assets/blender"
GLB = OUT_DIR / "dr_ananya.glb"
BLEND = BLEND_DIR / "dr_ananya_avatar.blend"
PREVIEW = BLEND_DIR / "dr_ananya_avatar_preview.png"

WIDTH = 3.8
HEIGHT = WIDTH * 581 / 1024
COLS = 129
ROWS = 74


def gauss(u: float, v: float, cu: float, cv: float, sx: float, sy: float) -> float:
    return math.exp(-0.5 * (((u - cu) / sx) ** 2 + ((v - cv) / sy) ** 2))


def face_depth(u: float, v: float) -> float:
    # Shallow, camera-facing depth cues preserve the photo's likeness from the front.
    return (
        0.095 * gauss(u, v, 0.505, 0.285, 0.105, 0.225)
        + 0.055 * gauss(u, v, 0.505, 0.335, 0.029, 0.055)
        + 0.026 * gauss(u, v, 0.463, 0.365, 0.041, 0.067)
        + 0.026 * gauss(u, v, 0.548, 0.365, 0.041, 0.067)
        + 0.024 * gauss(u, v, 0.505, 0.223, 0.12, 0.075)
    )


def to_world(u: float, v: float, z: float | None = None) -> tuple[float, float, float]:
    return ((u - 0.5) * WIDTH, (0.5 - v) * HEIGHT, face_depth(u, v) if z is None else z)


def put_shape(obj: bpy.types.Object, name: str, transform) -> bpy.types.ShapeKey:
    key = obj.shape_key_add(name=name, from_mix=False)
    for index, vertex in enumerate(obj.data.vertices):
        u = index % COLS / (COLS - 1)
        v = index // COLS / (ROWS - 1)
        dx, dy, dz = transform(u, v)
        key.data[index].co.x += dx
        key.data[index].co.y += dy
        key.data[index].co.z += dz
    return key


def shape_patch(name: str, center_u: float, center_v: float, width_u: float, height_v: float,
                material: bpy.types.Material, source_v: float, z_offset: float,
                target_name: str) -> bpy.types.Object:
    cols, rows = 9, 3
    verts = []
    uvs = []
    faces = []
    for row in range(rows):
        t = row / (rows - 1)
        for col in range(cols):
            s = col / (cols - 1)
            u = center_u + (s - 0.5) * width_u
            v = center_v  # collapsed in the Basis, so the patch is invisible until its morph is set.
            verts.append(to_world(u, v, face_depth(u, center_v) + z_offset))
            uvs.append((u, 1.0 - source_v))
    for row in range(rows - 1):
        for col in range(cols - 1):
            a = row * cols + col
            faces.append((a, a + cols, a + cols + 1, a + 1))

    mesh = bpy.data.meshes.new(f"{name}Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for loop_index in poly.loop_indices:
            vi = mesh.loops[loop_index].vertex_index
            uv_layer.data[loop_index].uv = uvs[vi]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    obj.shape_key_add(name="Basis", from_mix=False)
    key = obj.shape_key_add(name=target_name, from_mix=False)
    for shape in obj.data.shape_keys.key_blocks:
        shape.value = 0.0
    for row in range(rows):
        t = row / (rows - 1)
        for col in range(cols):
            index = row * cols + col
            u = center_u + (col / (cols - 1) - 0.5) * width_u
            # Taper vertically toward the left and right corners, leaving the
            # middle rows free to form a visible eyelid or mouth interior.
            profile = math.sin(math.pi * (col / (cols - 1)))
            v = center_v + (t - 0.5) * height_v * profile
            key.data[index].co = to_world(u, v, face_depth(u, center_v) + z_offset)
    return obj


def set_active(obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    BLEND_DIR.mkdir(parents=True, exist_ok=True)
    if not PHOTO.exists():
        raise FileNotFoundError(PHOTO)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.images, bpy.data.actions):
        for datablock in list(datablocks):
            if datablock.users == 0:
                datablocks.remove(datablock)

    verts = []
    faces = []
    for row in range(ROWS):
        v = row / (ROWS - 1)
        for col in range(COLS):
            u = col / (COLS - 1)
            verts.append(to_world(u, v))
    for row in range(ROWS - 1):
        for col in range(COLS - 1):
            a = row * COLS + col
            faces.append((a, a + COLS, a + COLS + 1, a + 1))

    mesh = bpy.data.meshes.new("AnanyaPhotoReliefMesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        poly.use_smooth = True
        for loop_index in poly.loop_indices:
            vi = mesh.loops[loop_index].vertex_index
            u = vi % COLS / (COLS - 1)
            v = vi // COLS / (ROWS - 1)
            uv_layer.data[loop_index].uv = (u, 1.0 - v)

    avatar = bpy.data.objects.new("DrAnanya_PhotoRelief", mesh)
    bpy.context.collection.objects.link(avatar)
    avatar["character"] = "Dr. Ananya"
    avatar["asset_note"] = "Photo-relief portrait with web-driven facial and hair shape keys."
    avatar["shape_keys"] = "Smile, Brow_Raise, Mouth_Open, Blink_L, Blink_R, Gaze_Left, Gaze_Right, Hair_Sway_L, Hair_Sway_R"

    image = bpy.data.images.load(str(PHOTO), check_existing=True)
    image.pack()
    material = bpy.data.materials.new("AnanyaPortraitPhotoMaterial")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexImage")
    tex.name = "DrAnanyaIdentityPhoto"
    tex.image = image
    tex.interpolation = "Linear"
    links.new(tex.outputs["Color"], principled.inputs["Base Color"])
    principled.inputs["Roughness"].default_value = 0.82
    if "Emission Color" in principled.inputs:
        links.new(tex.outputs["Color"], principled.inputs["Emission Color"])
        principled.inputs["Emission Strength"].default_value = 0.28
    avatar.data.materials.append(material)

    avatar.shape_key_add(name="Basis", from_mix=False)

    def smile(u: float, v: float) -> tuple[float, float, float]:
        left = gauss(u, v, 0.486, 0.410, 0.031, 0.028)
        right = gauss(u, v, 0.531, 0.407, 0.031, 0.028)
        center = gauss(u, v, 0.509, 0.409, 0.031, 0.025)
        cheeks = max(gauss(u, v, 0.462, 0.365, 0.040, 0.060), gauss(u, v, 0.548, 0.365, 0.040, 0.060))
        # Gentle corner lift only. Large vertical displacement made the source
        # photo's naturally closed lips look puckered instead of smiling.
        return ((right - left) * 0.003, (left + right) * 0.018 - center * 0.001 + cheeks * 0.002, 0.001 * center)

    put_shape(avatar, "Smile", smile)

    def brow_raise(u: float, v: float) -> tuple[float, float, float]:
        w = max(gauss(u, v, 0.461, 0.226, 0.034, 0.018), gauss(u, v, 0.543, 0.218, 0.034, 0.018))
        return (0.0, 0.018 * w, 0.0)

    put_shape(avatar, "Brow_Raise", brow_raise)

    def mouth_open(u: float, v: float) -> tuple[float, float, float]:
        w = gauss(u, v, 0.509, 0.414, 0.027, 0.025)
        return (0.0, -0.028 * w * max(0.0, min(1.0, (v - 0.405) / 0.025)), 0.0)

    put_shape(avatar, "Mouth_Open", mouth_open)

    for name, center_u, center_v in (("Blink_L", 0.462, 0.277), ("Blink_R", 0.538, 0.258)):
        def blink(u: float, v: float, cu=center_u, cv=center_v) -> tuple[float, float, float]:
            w = gauss(u, v, cu, cv, 0.030, 0.022)
            return (0.0, (cv - v) * 0.90 * w, 0.0)
        put_shape(avatar, name, blink)
        shape_patch(f"{name}_LidPatch", center_u, center_v, 0.054, 0.035,
                    material, center_v - 0.030, 0.012, name)

    def gaze(direction: float):
        def move(u: float, v: float) -> tuple[float, float, float]:
            w = max(gauss(u, v, 0.462, 0.277, 0.021, 0.014), gauss(u, v, 0.538, 0.258, 0.021, 0.014))
            return (direction * 0.010 * w, 0.0, 0.002 * w)
        return move

    put_shape(avatar, "Gaze_Left", gaze(-1.0))
    put_shape(avatar, "Gaze_Right", gaze(1.0))

    def hair_sway(direction: float):
        def move(u: float, v: float) -> tuple[float, float, float]:
            if v < 0.18 or v > 0.58:
                return (0.0, 0.0, 0.0)
            side = max(0.0, min(1.0, (0.455 - u) / 0.10)) if direction < 0 else max(0.0, min(1.0, (u - 0.565) / 0.10))
            vertical = math.sin(math.pi * (v - 0.18) / 0.40) ** 0.8
            w = side * vertical
            return (direction * 0.070 * w, 0.010 * w, 0.002 * w)
        return move

    put_shape(avatar, "Hair_Sway_L", hair_sway(-1.0))
    put_shape(avatar, "Hair_Sway_R", hair_sway(1.0))

    # A hidden-until-open mouth cavity and a small tooth line make the speech target read cleanly.
    cavity_mat = bpy.data.materials.new("MouthInteriorWarm")
    cavity_mat.diffuse_color = (0.27, 0.065, 0.075, 1.0)
    cavity_mat.use_nodes = True
    cavity_bsdf = cavity_mat.node_tree.nodes.get("Principled BSDF")
    cavity_bsdf.inputs["Base Color"].default_value = (0.27, 0.065, 0.075, 1.0)
    cavity_bsdf.inputs["Roughness"].default_value = 0.75
    cavity = shape_patch("MouthCavity", 0.509, 0.414, 0.047, 0.009,
                         cavity_mat, 0.414, 0.026, "Mouth_Open")
    cavity["detail"] = "Appears with the Mouth_Open shape key."

    # A restrained upper-tooth glint makes an open speaking pose read as a
    # mouth without covering the original lips with a broad white block.
    teeth_mat = bpy.data.materials.new("NaturalUpperTeeth")
    teeth_mat.diffuse_color = (0.72, 0.63, 0.52, 1.0)
    teeth_mat.use_nodes = True
    teeth_bsdf = teeth_mat.node_tree.nodes.get("Principled BSDF")
    teeth_bsdf.inputs["Base Color"].default_value = (0.72, 0.63, 0.52, 1.0)
    teeth_bsdf.inputs["Roughness"].default_value = 0.55
    teeth = shape_patch("MouthUpperTeeth", 0.509, 0.4115, 0.027, 0.004,
                        teeth_mat, 0.4115, 0.034, "Mouth_Open")
    teeth["detail"] = "Small warm upper-tooth highlight during speech."

    # Subtle professional relief, lit for a useful Blender preview.
    light_data = bpy.data.lights.new("Softbox_Key", "AREA")
    light = bpy.data.objects.new("Softbox_Key", light_data)
    bpy.context.collection.objects.link(light)
    light.location = (-2.0, 2.8, 4.0)
    light_data.energy = 180.0
    light_data.shape = "DISK"
    light_data.size = 4.2
    fill_data = bpy.data.lights.new("Softbox_Fill", "AREA")
    fill = bpy.data.objects.new("Softbox_Fill", fill_data)
    bpy.context.collection.objects.link(fill)
    fill.location = (2.4, 0.2, 2.5)
    fill_data.energy = 70.0
    fill_data.size = 3.5

    camera_data = bpy.data.cameras.new("Portrait_Camera")
    camera = bpy.data.objects.new("Portrait_Camera", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (0.0, 0.0, 6.0)
    camera.rotation_euler = (0.0, 0.0, 0.0)
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = WIDTH * 1.08
    bpy.context.scene.camera = camera

    scene = bpy.context.scene
    engine_ids = [item.identifier for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    preferred_engine = next((name for name in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES") if name in engine_ids), engine_ids[0])
    try:
        scene.render.engine = preferred_engine
    except TypeError:
        scene.render.engine = engine_ids[0]
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 581
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.world.color = (0.08, 0.10, 0.12)
    scene.render.filepath = str(PREVIEW)
    scene.view_settings.view_transform = "AgX"

    # Store a friendly pose in the editable .blend. Web GLB users drive these keys themselves.
    for obj in (avatar, *[o for o in bpy.context.scene.objects if o.name.endswith("LidPatch")], cavity, teeth):
        keys = obj.data.shape_keys
        if not keys:
            continue
        if "Smile" in keys.key_blocks:
            keys.key_blocks["Smile"].value = 0.12
        if "Brow_Raise" in keys.key_blocks:
            keys.key_blocks["Brow_Raise"].value = 0.12
        if "Hair_Sway_L" in keys.key_blocks:
            keys.key_blocks["Hair_Sway_L"].value = 0.0
        if "Hair_Sway_R" in keys.key_blocks:
            keys.key_blocks["Hair_Sway_R"].value = 0.0

    # Add a reusable idle action with soft hair drift and one blink.
    scene.frame_start = 1
    scene.frame_end = 72
    scene.render.fps = 24
    key_data = avatar.data.shape_keys
    key_data.animation_data_create()
    action = bpy.data.actions.new("Ananya_Warm_Idle")
    key_data.animation_data.action = action
    hair_l = key_data.key_blocks["Hair_Sway_L"]
    hair_r = key_data.key_blocks["Hair_Sway_R"]
    blink_l = key_data.key_blocks["Blink_L"]
    blink_r = key_data.key_blocks["Blink_R"]
    # Keep both locks in motion through the complete loop, including the join
    # between the final and first frame; opposing phases read like a soft sway.
    hair_motion = ((1, 0.22, 0.48), (19, 0.58, 0.18), (37, 0.48, 0.58), (55, 0.18, 0.48), (72, 0.22, 0.48))
    for frame, left_value, right_value in hair_motion:
        hair_l.value = left_value
        hair_r.value = right_value
        hair_l.keyframe_insert(data_path="value", frame=frame, group="Hair sway")
        hair_r.keyframe_insert(data_path="value", frame=frame, group="Hair sway")
    smile_key = key_data.key_blocks["Smile"]
    brow_key = key_data.key_blocks["Brow_Raise"]
    for frame, smile_value, brow_value in ((1, 0.12, 0.08), (18, 0.40, 0.16), (36, 0.22, 0.10), (54, 0.38, 0.17), (72, 0.12, 0.08)):
        smile_key.value = smile_value
        brow_key.value = brow_value
        smile_key.keyframe_insert(data_path="value", frame=frame, group="Warm expression")
        brow_key.keyframe_insert(data_path="value", frame=frame, group="Warm expression")
    mouth_key = key_data.key_blocks["Mouth_Open"]
    cavity_key = cavity.data.shape_keys.key_blocks["Mouth_Open"]
    # A 3-second speech-shaped loop for the Blender scene: open vowels, smaller
    # consonant gaps, and closed pauses. The app preview separately follows live audio.
    speech_motion = (
        (1, 0.0), (4, 0.25), (7, 0.88), (10, 0.30), (13, 0.04),
        (16, 0.62), (19, 0.10), (22, 0.92), (25, 0.28), (28, 0.03),
        (31, 0.72), (34, 0.20), (37, 0.0), (40, 0.48), (43, 0.12),
        (46, 0.86), (49, 0.26), (52, 0.04), (55, 0.66), (58, 0.18),
        (61, 0.0), (64, 0.78), (67, 0.28), (70, 0.0), (72, 0.0),
    )
    cavity.data.shape_keys.animation_data_create()
    cavity_action = bpy.data.actions.new("Ananya_Speaking_Mouth_Interior")
    cavity.data.shape_keys.animation_data.action = cavity_action
    teeth.data.shape_keys.animation_data_create()
    teeth_action = bpy.data.actions.new("Ananya_Speaking_Teeth")
    teeth.data.shape_keys.animation_data.action = teeth_action
    for frame, value in speech_motion:
        mouth_key.value = value
        mouth_key.keyframe_insert(data_path="value", frame=frame, group="Speech lip sync demo")
        cavity_key.value = value
        cavity_key.keyframe_insert(data_path="value", frame=frame, group="Speech mouth interior")
        teeth_key = teeth.data.shape_keys.key_blocks["Mouth_Open"]
        teeth_key.value = max(0.0, min(0.68, (value - 0.12) * 0.88))
        teeth_key.keyframe_insert(data_path="value", frame=frame, group="Speech teeth highlight")
    for frame, value in ((1, 0.0), (31, 0.0), (32, 0.35), (33, 1.0), (34, 0.35), (35, 0.0), (72, 0.0)):
        blink_l.value = value
        blink_r.value = value
        blink_l.keyframe_insert(data_path="value", frame=frame, group="Natural blink")
        blink_r.keyframe_insert(data_path="value", frame=frame, group="Natural blink")
    # Blend-shape defaults for the exported interactive avatar.
    for key in key_data.key_blocks:
        key.value = 0.0
    key_data.key_blocks["Smile"].value = 0.12
    key_data.key_blocks["Brow_Raise"].value = 0.08

    set_active(avatar)
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
    # The companion PNG shows the speaking pose; opening the .blend starts at rest
    # and immediately plays the continuous 72-frame animation when scrubbed.
    scene.frame_set(7)
    bpy.ops.render.render(write_still=True)

    # Export the photo-relief and blendshapes as a self-contained GLB for Three.js.
    set_active(avatar)
    bpy.ops.export_scene.gltf(
        filepath=str(GLB),
        export_format="GLB",
        export_apply=True,
        export_morph=True,
        export_animations=True,
        export_nla_strips=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_yup=True,
    )
    scene.frame_set(1)
    print(f"Saved Blender source: {BLEND}")
    print(f"Exported GLB: {GLB}")
    print(f"Rendered preview: {PREVIEW}")


if __name__ == "__main__":
    main()
