import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, resample } from '@gltf-transform/functions';
import sharp from 'sharp';

/** Packs a rigged Tripo character with one idle animation, exported as an uncompressed GLB, for the region scene. */
const [source, output = 'public/models/stage-host.glb'] = process.argv.slice(2);
if (!source) { console.error('usage: node tools/npc-model/import-host.mjs <rigged.glb> [output.glb]'); process.exit(2); }
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const sourceBytes = await fs.readFile(source), document = await io.readBinary(sourceBytes), root = document.getRoot();
if (root.listSkins().length !== 1 || root.listAnimations().length !== 1) throw Error('Expected one skin and one animation');
root.listAnimations()[0].setName('idle');
for (const material of root.listMaterials()) {
  // The generated roughness map makes cloth shine; the town's light wants it matte.
  material.setName('stage-host').setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(.85);
}
await document.transform(resample(), prune({ keepLeaves: true }));
const textures = [];
for (const texture of root.listTextures()) {
  const size = /normal/i.test(texture.getName()) ? 512 : 1024;
  const { data, info } = await sharp(texture.getImage()).resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
  texture.setImage(data).setMimeType('image/webp').setURI('');
  textures.push({ name: texture.getName(), width: info.width, height: info.height });
}
document.createExtension(EXTTextureWebP).setRequired(true);
const bytes = Buffer.from(await io.writeBinary(document));
await fs.writeFile(output, bytes);
const receipt = { schemaVersion: 1, sourceFile: path.basename(source), sourceSha256: sha256(sourceBytes), outputSha256: sha256(bytes), outputBytes: bytes.length, textures };
await fs.writeFile(output.replace(/\.glb$/i, '.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(`${output}: ${bytes.length} bytes`);
