# Player model game derivative

The authoring VRM stays outside this repository. The game loads one of two knights, `public/models/knight-male.glb` or `knight-female.glb`, chosen on the first page of NEW GAME and stored as `rondo.hero.v1`; each matching JSON receipt records the input/output checksums and all conversion settings.

## Current release

The two knights were assembled in ProjectVtuber's vrm-model from Tripo heads and armour (2026-12-12), and imported from
`ProjectVtuber/projects/vrm-model/output/trials/rondo-knights-2026-12-12/codex-astra20/{male,female}/RondoKnight-{Male,Female}_VRM1.vrm` (2026-12-13, round 20).
Round 11 lowered the heads 25 / 20 mm below round 4 / 5, shortened the neck toward the chin, and lowered the collar and closed it against the neck with an added inner wall skinned to the head; the female keeps round 5's longer hair, and the game heights went from 1.9 / 1.82 m to 1.87 / 1.8 m so the bodies keep their size.
Since then: round 12 cleared baked shadows from the head skin and smoothed the male's cheek, and round 13 retextured the ears; the male has not changed after that.
For the female, round 12 raised the chin 6.5 mm, round 15 slimmed the face, round 16 rebuilt the skirt (four roll constraints and two springs), and round 17 shrank the head to 88%.
That took the model top from 1.680 to 1.647, so her game height is 1.764 m.
Rounds 18–20 reshaped only the neck: round 20 narrowed it right under the jaw to 55.6 mm against the 63 mm jaw, so the jaw line reads from the front, and added a soft shadow under the chin.
They have the 22 core humanoid bones (no fingers or eyes), a `blink` preset and no springs yet. The sword modelled at the hip is a
mesh of its own, `HipSword` (body role): play hides it because the knight always holds a sword (`knightEquipment`), and the menu
portrait keeps it. Later rounds (necks, the female's hair) replace these files under the same names:

```powershell
node tools/player-model/import.mjs <vrm-model trials>/<round>/male/RondoKnight-Male_VRM1.vrm public/models/knight-male.glb
node tools/player-model/import.mjs <vrm-model trials>/<round>/female/RondoKnight-Female_VRM1.vrm public/models/knight-female.glb
```

## Earlier release (H01-B01)

`player-v20.glb` is no longer loaded by the game; the importer's tests still use it as their fixture. It contains **H01(Small Eyes)-B01** (cs02, y30 side plates, rebuilt soles), imported from
`ProjectVtuber/projects/vrm-model/output/trials/b01-soles-2026-11-02/H01-B01-small-eyes/H01-B01-small-eyes_face01-cuff01-lf01-js01-eo01-ec01-tf01-hb02-tsB-cs02-y30-soles_VRM1.vrm` on 2026-11-02
(the soles rebuild had not yet been promoted to ProjectVtuber's `current`).
Source SHA-256: `f2311a9fd27c2102ab96a0964deea3c7bcaba7fa9041a60c94cfa4b69105483d`.
The receipt hash changes the runtime URL automatically for every gameplay and menu portrait consumer.
Its face keeps V33's authored soft-cheek/lip textures; the exact-name V20 seam correction intentionally does not apply.
AVG video portraits and the HUD's static portrait are independent assets and still show the earlier knight.

The boot rims and soles are weighted 100% to a Foot joint. GPU-skinned with the bone-matrix texture, Babylon drew them
with that 264×1 texture's colors as rainbow bands along the heel, so the game re-parents such single-joint meshes as rigid
children of their joint (`src/presentation/babylon/rigidAttachments.ts`) after the knight is seated.

## Update the player

From the project root, with dependencies installed:

```powershell
node tools/player-model/import.mjs C:/path/to/new-model.vrm
node tools/player-model/verify.mjs C:/path/to/new-model.vrm
pnpm test tests/tools/playerModel.test.ts tests/tools/playerBlinkImport.test.ts tests/presentation/playerModelAsset.test.ts
```

An optional second argument selects a different output `.glb`. Its receipt uses the same basename. Review the five animations in the game before shipping an updated model. In particular, retargeting preserves motion and timing but cannot guarantee foot contact across different body proportions.

The importer preserves neutral positions, normals, UVs, indices, joint weights and inverse bind matrices. It retains only the original continuous VRM1 preset `blink`, combining its weighted POSITION/NORMAL/TANGENT deltas into one `playerBlink` target per participating primitive. All targets start at zero (open eyes); one shared influence from 0 to 1 closes all bound face/eye/mouth pieces together. Other expression targets and unused data are removed, and resizes textures to at most 2048 pixels using WebP quality 90. It does not decimate or quantize geometry. glTF-Transform may omit rest-transform components within float precision of identity; verification allows 1e-6 for TRS while requiring exact geometry and skin accessor bytes.

`animations.glb` is the immutable, render-free donor: 26 skeleton nodes and the original Idle, Walk, Run, Jump and FlyingKick curves. Importing a new VRM never reads the currently active player as its donor. Its provenance records the archived original's SHA256. The one-time `--extract-donor <original.glb>` mode refuses to replace an existing donor. It removes RL_BoneRoot's known corrupt orientation channel and undoes the old mesh's embedded ankle calibration before extracting motion; those shoe-specific offsets are not applied to this player.

Rotations transfer through each rig's parent and bone rest-world frames. The target keeps its own neutral bone axes and proportions. Hips displacement from the donor rest position is scaled by the target/source hips height ratio; key times and interpolation stay unchanged. Unmapped animated bones fail conversion.

The importer classifies materials through explicit mesh roles: `Armor` and H01-B01's split boot rim, steel sole and undersuit lining meshes are body; named face, hair, eye, neck and mouth pieces are head. A future unknown mesh name fails with a request to update this policy. MToon factors are retained in `material.extras.playerMaterial`; base-color factors/textures remain ordinary glTF material data. Unsupported active rim effects, UV animation, shade-shift textures, independent shade textures, non-world outlines and transparency fail conversion. Materials no primitive draws are skipped and pruned (H01-B01's soles rebuild left its old matcap sole material behind). Authoring VRM extension blocks are removed. The safe baseline remains unlit; the game's material adapter applies its toon lighting.

`asset.extras.playerModel` contains schema version, hips/root names, orientation, material roles, humanoid bone map, donor/source hashes, motion scale and settings. The sidecar adds output SHA256, byte count, texture sizes and clip durations. Conversion checks references, clip presence, finite accessors and increasing key times before publishing. Each file is written to a temporary sibling and renamed into place; the GLB and receipt are not a two-file transaction. Compare the receipt checksum if a run was interrupted between the two renames. Repeated runs with the same inputs and dependency lockfile are byte-identical.

The Windows dependency override keeps direct and glTF-Transform's transitive sharp versions aligned; loading two libvips versions in one process can break encoding. Keep that alignment when upgrading dependencies.

## Relaxed gameplay pose

After retargeting, `relaxedPose.mjs` widens the V20 idle stance by 4.5 degrees per hip and counter-rotates
the ankles to limit boot roll. Walking and running use 6.6-degree hip spread plus ankle roll
compensation and a 12-degree outward foot-heading correction. This counters the narrow/crossing
foot paths produced by transferring the old rig to the V20 straight bind legs. Jump and kick curves,
upper-body curves and original key times remain unchanged.
The donor has no finger animation: constant relaxed curls are added to each clip for available VRM
finger joints (30/45/20 degrees, thumb 8/12/8). Authored finger tracks take precedence if supplied by a
future donor. This changes animation curves only, retaining the neutral mesh, bind transforms and
immutable donor. These authoring-world-axis settings suit the current V20 T-pose and must be visually
reviewed for future models. The receipt records the settings and the updated asset hash.

## Blink import policy

A source must contain a nonempty VRM1 preset `blink` with finite morph weights in [0,1]. Binary, material-color, texture-transform, instanced-mesh, invalid accessor and missing target bindings fail clearly. Sparse morph accessors are expanded before weighted consolidation. The source file is never modified. Neutral mesh data, bind transforms, skeletal retargeting and the relaxed pose are unchanged by blinking.

The receipt records the source preset, source bind count, affected node names and output primitive count; `settings.morphTargets` is `preset-blink-only`. `verify.mjs` independently reads every original blink binding and compares its weighted closed-eye delta arrays with the output, in addition to checking exact neutral geometry and skin data. Review fully open/closed eyes and automatic blinks after each source update, checking lashes, irises, sclera and face details together. The durable runtime target name is `playerBlink`; do not rename it without updating the scene adapter.

## Mouth material seam

V20's rebuilt lip patch shares positions and normals with the lower-face surface but uses a different color texture. `lipSeam.mjs` records a local vertex color blend on both sides of that boundary, with a 6mm fade and neighboring skin samples. It adds linear RGB plus a blend weight to COLOR_0; the game material adapter interprets alpha as a surface weight, not opacity. A separate shader varying preserves that weight while vertex transparency is disabled. Face silhouette outlines are disabled on these two surfaces to avoid redrawing the internal split; hair and armor outlines remain.

This is a game derivative correction. Original images, UVs, material factors, geometry, skin weights, morphs and the source VRM are unchanged. The existing source verifier still checks them. The receipt records the correction version, materials and boundary count, and the runtime URL changes with the generated hash. Other source models without this exact material pair are left alone and require visual review.

## Secondary motion (side plates)

VRM1 `VRMC_node_constraint` roll constraints and `VRMC_springBone` springs are read before the VRM extensions are
stripped and written to the receipt's `secondaryMotion` (node names, roll source rest rotation, spring tail offset,
stiffness, gravity, drag, hit radius and sphere/capsule colliders). Aim/rotation constraints, spring `center` and other
collider shapes fail conversion. Spring tail nodes are pruned as empty leaves; `verify.mjs` allows only that.

`src/presentation/babylon/secondaryMotion.ts` drives them every frame after the clips pose the skeleton: B01's
`TassetHinge` follows the thigh's outward roll (weight 1), `TassetSplayYaw` opens like a door by 0.3 of the thigh lift,
and `TassetPlate` is a VRM 1.0 spring against the thigh capsules. Springs run in the character root's frame, so running
speed does not fling the plates. While airborne and falling, their gravity turns upward (wind 1.5 per unit/s of fall,
capped at 2.4 units/s, and at most 50° from rest); on landing normal gravity returns and the plates swing back once.
`driveKnightAnimation` supplies the off-ground signal and `KnightMotionSample.verticalSpeed`.
