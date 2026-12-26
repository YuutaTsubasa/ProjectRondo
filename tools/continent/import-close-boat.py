"""blender --background --factory-startup --python tools/continent/import-close-boat.py -- <sailboat.glb, the original>
Packs the sailing boat a second time for the opening, whose cameras stand on its deck: ten times the triangles of the
harbour's boats (tools/continent/import-glb.py) and a sharper colour texture, the same way up and round. It is loaded
only for the voyage. Prints the deck's height over a grid, in metres for a boat 15 m long, to find where one can stand.
"""
import bpy, hashlib, json, math, sys
from pathlib import Path
from mathutils import Vector
source = Path(sys.argv[sys.argv.index('--') + 1])
target = Path(__file__).resolve().parents[2] / 'public' / 'continent' / 'sailboat-close.glb'
TRIANGLES, COLOUR, SURFACE = 110000, 2048, 512

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
mesh = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
bpy.ops.object.select_all(action='DESELECT')
mesh.select_set(True)
bpy.context.view_layer.objects.active = mesh
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
mesh.rotation_mode = 'XYZ'
mesh.rotation_euler.z -= math.pi / 2
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
cut = mesh.modifiers.new('limit', 'DECIMATE')
cut.ratio = TRIANGLES / sum(len(p.vertices) - 2 for p in mesh.data.polygons)
bpy.ops.object.modifier_apply(modifier=cut.name)
bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.shade_smooth()
mesh.data.set_sharp_from_angle(angle=math.radians(50))
colour = None
for material in mesh.data.materials:
    shader = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    colour = shader.inputs['Base Color'].links[0].from_node.image
    for name, value in (('Metallic', 0), ('Roughness', .85)):
        for link in list(shader.inputs[name].links):
            material.node_tree.links.remove(link)
        shader.inputs[name].default_value = value
for image in bpy.data.images:
    size = COLOUR if image == colour else SURFACE
    if max(image.size) > size:
        image.scale(size, size)
        image.pack()
mesh.name = 'sailboat-close'
bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86, export_yup=True, export_apply=True)

receipt = target.with_name('source-receipt.json')
data = json.loads(receipt.read_text(encoding='utf-8'))
boat = next(a for a in data['assets'] if a['kind'] == 'sailboat')
data['assets'] = [a for a in data['assets'] if a['kind'] != 'sailboat-close']
data['assets'].insert(data['assets'].index(boat) + 1, {**boat, 'kind': 'sailboat-close', 'file': target.name, 'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'triangles': sum(len(p.vertices) - 2 for p in mesh.data.polygons), 'textureMaxSize': COLOUR})
receipt.write_text(json.dumps(data, indent=2) + '\n', encoding='utf8')

# The bow is towards Blender's +Y (glTF -Z). Heights are over the keel; the game sinks .045 of the height.
low = [min(v.co[i] for v in mesh.data.vertices) for i in range(3)]
high = [max(v.co[i] for v in mesh.data.vertices) for i in range(3)]
scale = 15 / (high[1] - low[1])
middle = [(low[i] + high[i]) / 2 for i in range(3)]
water = low[2] + .045 * (high[2] - low[2])
print('BOAT', target.stat().st_size, 'metres', [round((high[i] - low[i]) * scale, 2) for i in range(3)])
print('forward \\ right', *(f'{r / 4:5.2f}' for r in range(-9, 10)))
for f in range(28, -29, -2):
    row = []
    for r in range(-9, 10):
        hit, where, normal, _ = mesh.ray_cast(Vector((middle[0] + r / 4 / scale, middle[1] + f / 4 / scale, water + 2.6 / scale)), Vector((0, 0, -1)))
        row.append(f'{(where[2] - water) * scale:5.2f}' if hit else '    -')
    print(f'DECK {f / 4:6.2f}', *row)
