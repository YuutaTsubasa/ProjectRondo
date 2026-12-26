"""blender --background --factory-startup --python tools/continent/import-glb.py -- <folder with the generated GLBs> [preview folder] [folder under public/, `continent` unless given]
Packs the continent's Tripo GLBs, generated through Magnific, for the game: one mesh each with its front towards glTF +Z,
a light `-far` copy, creased edges, textures capped at 1024 px and stored as JPEG. The towns draw dozens of these, so
the textures are smaller than the White City's. With a preview folder it also renders the glTF +Z, +X, -Z and -X sides.
The parkour stages' props go to `public/parkour`; they were generated through Tripo's own MCP, so `creations.json` holds
Tripo task ids there.
"""
import bpy, hashlib, json, math, sys
from pathlib import Path
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
source_dir, preview = Path(args[0]), Path(args[1]) if len(args) > 1 else None
output = Path(__file__).resolve().parents[2] / 'public' / (args[2] if len(args) > 2 else 'continent')
output.mkdir(exist_ok=True)
receipt = output / 'source-receipt.json'
data = json.loads(receipt.read_text(encoding='utf-8')) if receipt.exists() else {'generator': 'Blender glTF import and export; see tools/continent/import-glb.py', 'assets': []}
creations = json.loads((source_dir / 'creations.json').read_text(encoding='utf-8'))
KINDS = ('mushroom-house', 'great-tree', 'timber-house', 'bathhouse', 'snow-house', 'ice-tower', 'adobe-house', 'oasis-palace', 'palm', 'post-office', 'snow-pine', 'glow-mushrooms',
         # The town games' props (2026-12-13, a second folder: `2026-12-13_rondo-town-game-models`).
         'dirt-bike', 'snowman', 'snow-wall', 'inn-stove', 'cactus', 'desert-rocks',
         # The White City's street props (2026-12-13, `2026-12-13_rondo-city-props`).
         'street-lamp', 'stone-planter', 'market-stall-blue', 'market-stall-gold',
         # The post office's front (2026-12-14, `2026-12-14_rondo-post-props`).
         'post-box', 'post-counter',
         # Café furniture, benches and the sailing boats (2026-12-15, `2026-12-15_rondo-cafe-boats`).
         'cafe-table', 'cafe-chair', 'park-bench', 'sailboat',
         # The quay's cargo (2026-12-15, `2026-12-15_rondo-harbour-props`).
         'cargo-crate', 'cargo-barrel',
         # What stands on the parkour stages' roads (2026-12-26, `2026-12-26_rondo-parkour-models`, to `public/parkour`).
         'bounce-mushroom', 'fallen-log', 'bramble-pillar', 'bramble-spike', 'tree-house', 'city-obelisk', 'city-hurdle', 'city-spring', 'city-spike',
         # The outdoor stages' (2026-12-27, `2026-12-27_rondo-outdoor-parkour-models`, to `public/parkour`).
         'meadow-stone', 'meadow-hurdle', 'coast-post', 'coast-hurdle', 'coast-urchin', 'city-bar', 'slide-banner', 'boost-plate')
# Extra turn (degrees about the vertical) for models whose front did not come towards Blender's +X.
TURN = {'bathhouse': 90, 'dirt-bike': -90, 'boost-plate': 180}
TEXTURE = 1024
# Triangle budgets for kinds that came much denser than they are drawn: the city stands dozens of each.
LIMIT = {'street-lamp': 9000, 'stone-planter': 6000, 'market-stall-blue': 16000, 'market-stall-gold': 16000, 'post-box': 8000, 'post-counter': 12000,
         'cafe-table': 4000, 'cafe-chair': 4000, 'park-bench': 8000, 'sailboat': 12000,
         'cargo-crate': 3000, 'cargo-barrel': 3000,
         'bounce-mushroom': 6000, 'fallen-log': 5000, 'bramble-pillar': 7000, 'bramble-spike': 5000, 'tree-house': 14000,
         'city-obelisk': 6000, 'city-hurdle': 6000, 'city-spring': 7000, 'city-spike': 5000,
         'meadow-stone': 6000, 'meadow-hurdle': 6000, 'coast-post': 6000, 'coast-hurdle': 6000, 'coast-urchin': 5000, 'city-bar': 4000, 'slide-banner': 5000, 'boost-plate': 3000}

# Only the kinds in the given folder; the receipt keeps the others' entries.
for kind in [k for k in KINDS if k in creations]:
    source = source_dir / (kind + '.glb')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    mesh.rotation_mode = 'XYZ'
    mesh.rotation_euler.z -= math.pi / 2 - math.radians(TURN.get(kind, 0))
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if kind in LIMIT:
        dense = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
        if dense > LIMIT[kind]:
            cut = mesh.modifiers.new('limit', 'DECIMATE')
            cut.ratio = LIMIT[kind] / dense
            bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth()
    mesh.data.set_sharp_from_angle(angle=math.radians(32))
    for material in mesh.data.materials:
        shader = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        for name, value in (('Metallic', 0), ('Roughness', .85)):
            for link in list(shader.inputs[name].links):
                material.node_tree.links.remove(link)
            shader.inputs[name].default_value = value
    triangles = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    for image in bpy.data.images:
        width, height = image.size
        if max(width, height) > TEXTURE:
            image.scale(round(width * TEXTURE / max(width, height)), round(height * TEXTURE / max(width, height)))
            image.pack()
    far = mesh.copy()
    far.data = mesh.data.copy()
    bpy.context.scene.collection.objects.link(far)
    mesh.name, far.name = kind, kind + '-far'
    decimate = far.modifiers.new('far', 'DECIMATE')
    decimate.ratio = .15
    target = output / (kind + '.glb')
    bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86, export_yup=True, export_apply=True)
    bpy.data.objects.remove(far)
    data['assets'] = [a for a in data['assets'] if a['kind'] != kind]
    data['assets'].append({'kind': kind, 'file': target.name, 'creation': creations[kind]['creation'], 'sourceFile': source.name, 'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'triangles': triangles, 'textureMaxSize': TEXTURE})
    print('MODEL', kind, triangles, 'size', [round(v, 3) for v in mesh.dimensions], 'bytes', target.stat().st_size)
    if preview:
        scene = bpy.context.scene
        scene.render.engine = 'BLENDER_WORKBENCH'
        scene.display.shading.color_type = 'TEXTURE'
        scene.display.shading.light = 'FLAT'
        scene.view_settings.view_transform = 'Standard'
        scene.render.resolution_x, scene.render.resolution_y = 1600, 420
        centre = sum((mesh.matrix_world @ Vector(c) for c in mesh.bound_box), Vector()) / 8
        tall = max(mesh.dimensions)
        # Blender's -Y is glTF's +Z: the first view is the front.
        for i, turn in enumerate((0, -90, 180, 90)):
            copy = mesh.copy()
            scene.collection.objects.link(copy)
            holder = bpy.data.objects.new('holder', None)
            scene.collection.objects.link(holder)
            holder.location = centre
            bpy.context.view_layer.update()
            world = copy.matrix_world.copy()
            copy.parent = holder
            copy.matrix_parent_inverse = holder.matrix_world.inverted()
            copy.matrix_world = world
            holder.rotation_euler.z = math.radians(turn)
            holder.location.x += (i - 1.5) * tall * 1.15
        mesh.hide_render = True
        camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
        scene.collection.objects.link(camera)
        scene.camera = camera
        camera.data.type, camera.data.ortho_scale = 'ORTHO', tall * 4.7
        camera.location = centre + Vector((0, -10 * tall, 2 * tall))
        camera.rotation_euler = (centre - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera.data.clip_end = 100 * tall
        scene.render.filepath = str(preview / (kind + '.png'))
        bpy.ops.render.render(write_still=True)

data['assets'].sort(key=lambda a: KINDS.index(a['kind']))
receipt.write_text(json.dumps(data, indent=2) + '\n', encoding='utf8')
