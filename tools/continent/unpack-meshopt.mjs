/**
 * Unpacks GLBs that come meshopt-compressed, as Tripo's own MCP gives them, since Blender's importer cannot read them.
 * The decoder is the one Babylon carries.
 *
 *   node tools/continent/unpack-meshopt.mjs <source folder> <output folder>
 */
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import vm from 'node:vm';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';

const [source, output] = process.argv.slice(2);
const code = readFileSync(createRequire(import.meta.url).resolve('@babylonjs/core/assets/meshopt/meshopt_decoder.js'), 'utf8');
const decoder = vm.runInThisContext(`${code};MeshoptDecoder`);
await decoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': decoder });
mkdirSync(output, { recursive: true });
for (const file of readdirSync(source).filter(name => name.endsWith('.glb'))) {
  const document = await io.read(join(source, file));
  for (const extension of document.getRoot().listExtensionsUsed()) if (extension.extensionName === 'EXT_meshopt_compression') extension.dispose();
  await io.write(join(output, file), document);
  console.log(`UNPACKED ${file}`);
}
