/**
 * Halves the maps that only shape the light on the town's and the continent's models: normal maps, and the
 * metal/roughness maps, which also go from PNG to JPEG. Colour maps, geometry and materials are left byte for byte
 * as they were. A model's maps already at or under the cap are skipped, so running it again changes nothing.
 *
 *   node tools/town/shrink-surface-maps.mjs public/town 1024
 *   node tools/town/shrink-surface-maps.mjs public/continent 512
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;

export function readGlb(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error('Not a GLB (a Git LFS pointer? run git lfs pull)');
  const length = bytes.readUInt32LE(12), start = 20 + length + 8;
  return { json: JSON.parse(bytes.toString('utf8', 20, 20 + length)), bin: bytes.subarray(start, start + bytes.readUInt32LE(20 + length)) };
}

/** The images only the normal and metal/roughness slots read. One a colour slot shares is left alone. */
export function surfaceImages(json) {
  const kinds = new Map(), source = info => {
    const texture = json.textures[info.index];
    return texture.extensions?.EXT_texture_webp?.source ?? texture.source;
  };
  const mark = (info, kind) => { if (info) { const image = source(info); kinds.set(image, (kinds.get(image) ?? new Set()).add(kind)); } };
  for (const material of json.materials ?? []) {
    mark(material.normalTexture, 'normal');
    mark(material.pbrMetallicRoughness?.metallicRoughnessTexture, 'surface');
    mark(material.occlusionTexture, 'surface');
    mark(material.pbrMetallicRoughness?.baseColorTexture, 'colour');
    mark(material.emissiveTexture, 'colour');
  }
  return new Map([...kinds].filter(([, k]) => !k.has('colour')).map(([image, k]) => [image, k.has('normal') ? 'normal' : 'surface']));
}

/** Averages the pixels down as the plain numbers they are; a normal is brought back to length one, or slopes would flatten. */
async function shrink(image, cap, normal) {
  const { width, height } = await sharp(image).metadata();
  if (Math.max(width, height) <= cap) return null;
  const scale = cap / Math.max(width, height);
  const { data, info } = await sharp(image).removeAlpha().toColourspace('srgb')
    .resize(Math.round(width * scale), Math.round(height * scale), { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  if (normal) for (let i = 0; i < data.length; i += info.channels) {
    const x = data[i] / 127.5 - 1, y = data[i + 1] / 127.5 - 1, z = data[i + 2] / 127.5 - 1, l = Math.hypot(x, y, z) || 1;
    data[i] = Math.round((x / l + 1) * 127.5); data[i + 1] = Math.round((y / l + 1) * 127.5); data[i + 2] = Math.round((z / l + 1) * 127.5);
  }
  // 4:4:4, because the channels are separate measurements here, not a colour.
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
}

const padded = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - buffer.length % 4) % 4, fill)]);

/** The GLB with some buffer views' bytes replaced. */
export function replaceViews(json, bin, changed) {
  const parts = []; let offset = 0;
  const bufferViews = json.bufferViews.map((view, i) => {
    const bytes = changed.get(i) ?? bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength), part = padded(bytes, 0);
    const next = { ...view, byteOffset: offset, byteLength: bytes.length };
    parts.push(part); offset += part.length;
    return next;
  });
  const body = Buffer.concat(parts);
  const head = padded(Buffer.from(JSON.stringify({ ...json, bufferViews, buffers: [{ ...json.buffers[0], byteLength: body.length }] })), 0x20);
  const out = Buffer.alloc(20);
  out.write('glTF', 0, 'ascii'); out.writeUInt32LE(2, 4); out.writeUInt32LE(28 + head.length + body.length, 8);
  out.writeUInt32LE(head.length, 12); out.writeUInt32LE(JSON_CHUNK, 16);
  const binHead = Buffer.alloc(8); binHead.writeUInt32LE(body.length, 0); binHead.writeUInt32LE(BIN_CHUNK, 4);
  return Buffer.concat([out, head, binHead, body]);
}

export async function shrinkSurfaceMaps(bytes, cap) {
  const { json, bin } = readGlb(bytes), changed = new Map(), images = [...(json.images ?? [])];
  for (const [index, kind] of surfaceImages(json)) {
    const image = images[index], view = json.bufferViews[image.bufferView], start = view.byteOffset ?? 0;
    const small = await shrink(bin.subarray(start, start + view.byteLength), cap, kind === 'normal');
    if (!small) continue;
    changed.set(image.bufferView, small); images[index] = { ...image, mimeType: 'image/jpeg' };
  }
  return changed.size ? replaceViews({ ...json, images }, bin, changed) : null;
}

async function main([folder, cap]) {
  if (!folder || !(Number(cap) > 0)) throw new Error('Usage: shrink-surface-maps.mjs <folder of GLBs> <largest side in pixels>');
  const hashes = new Map();
  for (const file of readdirSync(folder).filter(name => name.endsWith('.glb'))) {
    const path = join(folder, file), before = readFileSync(path), after = await shrinkSurfaceMaps(before, Number(cap));
    if (!after) continue;
    writeFileSync(path, after); hashes.set(file, createHash('sha256').update(after).digest('hex'));
    console.log(file, `${(before.length / 1024) | 0} KB -> ${(after.length / 1024) | 0} KB`);
  }
  // The import scripts keep a list of what they made, with each file's hash.
  const list = join(folder, 'source-receipt.json');
  if (!hashes.size || !existsSync(list)) return;
  const data = JSON.parse(readFileSync(list, 'utf8'));
  for (const asset of data.assets ?? []) if (hashes.has(asset.file)) Object.assign(asset, { sha256: hashes.get(asset.file), surfaceMapMaxSize: Number(cap) });
  writeFileSync(list, JSON.stringify(data, null, 2) + '\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2));
