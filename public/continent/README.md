# Continent town models

Twelve models for the four continental towns (2026-12-13): mushroom house, great tree and glowing mushrooms for the fairy village; timber house and bathhouse for the hot spring town; adobe house, palace and palm for the oasis; snow house, ice tower and snow pine for the ice town; and one post office shared by every town. They were generated for this project through Magnific with Tripo text-to-model, from the prompts kept on each creation; `source-receipt.json` lists each creation id.

The originals are outside the repository, in the owner's asset folder `2026-12-13_rondo-continent-models`. Rebuild with `blender --background --factory-startup --python tools/continent/import-glb.py -- <that folder> [preview folder]`. Each file is one mesh a metre tall after loading, front towards glTF +Z, with a colour texture capped at 1024 px and a `-far` copy with 15% of the triangles. The bathhouse came with its front to the side, so the importer turns it.

`src/presentation/region/continentTowns.ts` places them: one house model per town on every lot, the post office on the post lot, the landmark in the square and a ring of trees or mushrooms round the edge. Collision uses plain boxes and cylinders, never the models.

Six more are props for the towns' games (2026-12-13, originals in `2026-12-13_rondo-town-game-models`): `dirt-bike`, `snowman`, `snow-wall`, `inn-stove`, `cactus` and `desert-rocks`. The games in `src/presentation/region/townGames` build plain stand-ins first and swap them for these once they load (`dressWithProp`); the snowball yard also uses `snow-pine`. The bike came with its front to the side, so the importer turns it too.
