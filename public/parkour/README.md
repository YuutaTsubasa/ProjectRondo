# Parkour props

What stands on the roads of the 3D parkour stages (2026-12-26): `bounce-mushroom`, `fallen-log`, `bramble-pillar`, `bramble-spike` and `tree-house` for the fairy forest's stage; `city-obelisk`, `city-hurdle`, `city-spring` and `city-spike` for the White City's. Each was drawn for this project by Codex's image generation and turned into a model by Tripo's own MCP; `source-receipt.json` lists the Tripo task ids.

The pictures, the originals and the brief are outside the repository, in the owner's asset folder `2026-12-26_rondo-parkour-models`. The originals are meshopt-compressed, which Blender cannot read. To rebuild:

1. `node tools/continent/unpack-meshopt.mjs <that folder> <folder of unpacked GLBs>`
2. Put a `creations.json` in the unpacked folder: `{"<kind>": {"creation": "<Tripo task id>"}}`, from the folder's `result.json`.
3. `blender --background --factory-startup --python tools/continent/import-glb.py -- <folder of unpacked GLBs> <preview folder> parkour`
4. `node tools/town/shrink-surface-maps.mjs public/parkour 512`

Each file is one mesh with its front towards glTF +Z, at most 10,000 triangles, with a colour texture capped at 1024 px and a `-far` copy with 15% of the triangles. What a knight runs into is still the plain shape in `speedStage.ts`; the models are sized to it.
