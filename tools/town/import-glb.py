"""blender --background --factory-startup --python tools/town/import-glb.py -- <folder with the generated GLBs> [preview folder]
Packs Tripo GLBs generated through Magnific for the game: one mesh with its front towards glTF +Z, a light `-far` copy,
creased edges, textures capped at 2048 px and stored as JPEG. Panes and doors the generator left open get a closed core behind them.
With a preview folder it also renders the glTF +Z, +X, -Z and -X sides of each, left to right.
"""
import bpy, bmesh, hashlib, json, math, sys
import numpy as np
from pathlib import Path
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
source_dir, preview = Path(args[0]), Path(args[1]) if len(args) > 1 else None
output = Path(__file__).resolve().parents[2] / 'public' / 'town'
receipt = output / 'source-receipt.json'
data = json.loads(receipt.read_text(encoding='utf-8-sig'))
# The colour of the core seen through gaps in the walls, for the kinds that have them.
GLASS, STONE = (0.17, 0.25, 0.36), (0.80, 0.77, 0.71)
CORES = {'townhouse': GLASS, 'palace-wing': STONE}
KINDS = ('harbour-house', 'townhouse', 'villa', 'palace-wing')


def wall(mesh, axis, side, low, high):
    """Where most rays shot at one side of the lower walls land, along `axis`."""
    across, hits = 1 - axis, []
    for u in np.linspace(.2, .8, 25):
        for v in np.linspace(.12, .55, 25):
            origin = Vector((0, 0, low.z + (high.z - low.z) * v))
            origin[across] = low[across] + (high[across] - low[across]) * u
            origin[axis] = side * 100
            direction = Vector((0, 0, 0))
            direction[axis] = -side
            hit, point, _, _ = mesh.ray_cast(origin, direction)
            if hit:
                hits.append(point[axis])
    count, edges = np.histogram(hits, 60)
    return float(edges[int(count.argmax())] + edges[int(count.argmax()) + 1]) / 2


def add_core(mesh, colour):
    """A closed box inside the walls, well behind the recessed front windows, painted with one texel of the model's own texture."""
    low, high = (Vector(f(v.co[i] for v in mesh.data.vertices) for i in range(3)) for f in (min, max))
    tall = high.z - low.z
    x0, x1, y0, y1 = wall(mesh, 0, -1, low, high), wall(mesh, 0, 1, low, high), wall(mesh, 1, -1, low, high), wall(mesh, 1, 1, low, high)
    inset = tall * .012
    image = next(i for i in bpy.data.images if i.size[0])
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    # 8 px blocks, so filtering and mipmaps keep to the colour.
    blocks = pixels.reshape(height, width, 4)[:height // 8 * 8, :width // 8 * 8, :3].reshape(height // 8, 8, width // 8, 8, 3)

    def texel(colour):
        score = np.abs(blocks.mean((1, 3)) - np.array(colour)).sum(-1) + blocks.std((1, 3)).sum(-1) * 2
        row, column = np.unravel_index(score.argmin(), score.shape)
        return ((column * 8 + 4) / width, (row * 8 + 4) / height)

    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    layer = bm.loops.layers.uv.active

    def block(x0, x1, y0, y1, z0, z1, colour):
        uv = texel(colour)
        made = bmesh.ops.create_cube(bm, size=1)['verts']
        for v in made:
            v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
        for face in {f for v in made for f in v.link_faces}:
            for loop in face.loops:
                loop[layer].uv = uv
    x0, x1, y0, y1 = x0 + inset, x1 - inset, y0 + tall * .05, y1 - inset
    block(x0, x1, y0, y1, low.z, low.z + tall * .68, colour)
    # Behind the dormers and under the open top of a mansard.
    dx, dy = (x1 - x0) * .24, (y1 - y0) * .26
    block(x0 + dx, x1 - dx, y0 + dy, y1 - dy, low.z + tall * .68, low.z + tall * .84, GLASS)
    bm.to_mesh(mesh.data)
    bm.free()


for kind in KINDS:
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
    # These come with their front towards Blender's +X.
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    mesh.rotation_mode = 'XYZ'
    mesh.rotation_euler.z -= math.pi / 2
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if kind in CORES:
        add_core(mesh, CORES[kind])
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
        if max(width, height) > 2048:
            image.scale(round(width * 2048 / max(width, height)), round(height * 2048 / max(width, height)))
            image.pack()
    # A light copy for buildings far from the camera.
    far = mesh.copy()
    far.data = mesh.data.copy()
    bpy.context.scene.collection.objects.link(far)
    mesh.name, far.name = kind, kind + '-far'
    decimate = far.modifiers.new('far', 'DECIMATE')
    decimate.ratio = .15
    target = output / (kind + '.glb')
    bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_yup=True, export_apply=True)
    bpy.data.objects.remove(far)
    data['assets'] = [a for a in data['assets'] if a['kind'] != kind]
    data['assets'].append({'kind': kind, 'file': target.name, 'sourceFile': source.name, 'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'triangles': triangles, 'textureMaxSize': 2048, 'geometryRepaired': kind in CORES})
    print('MODEL', kind, triangles, 'materials', len(mesh.data.materials), 'size', [round(v, 3) for v in mesh.dimensions], 'images', [(i.name, tuple(i.size)) for i in bpy.data.images])
    if preview:
        scene = bpy.context.scene
        scene.render.engine = 'BLENDER_WORKBENCH'
        scene.display.shading.color_type = 'TEXTURE'
        scene.display.shading.light = 'FLAT'
        scene.view_settings.view_transform = 'Standard'
        scene.render.resolution_x, scene.render.resolution_y = 1800, 560
        centre = sum((mesh.matrix_world @ Vector(c) for c in mesh.bound_box), Vector()) / 8
        tall = max(mesh.dimensions)
        # Blender's -Y is glTF's +Z.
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

receipt.write_text(json.dumps(data, indent=2) + '\n', encoding='utf8')
