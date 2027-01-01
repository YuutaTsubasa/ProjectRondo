import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** With the stars, between the sky and the clouds. */
const FAR = 1300;
/** Degrees from the middle of the sun to the edge of its disc, and to the end of its glow. */
const DISC = 2.1, GLOW = 62;
/** Brighter than white, so that the disc blooms. */
const BRIGHT = 1.7;
const RINGS = 24, SPOKES = 48;

/** The sun while it is low: a disc and the glow round it, on a cap of the sky. It sinks behind the sea by itself. */
export function createRisingSun(scene: Scene): { show(way: { readonly x: number; readonly y: number; readonly z: number } | null, amount: number): void } {
  // One line of colour from the middle outwards, drawn round the cap.
  const width = 2048, line = new DynamicTexture('sunrise-sun', { width, height: 4 }, scene, false), ctx = line.getContext(), fill = ctx.createLinearGradient(0, 0, width, 0), at = (degrees: number) => degrees / GLOW;
  for (const [stop, colour] of [[0, '#fff2c8'], [at(DISC * .93), '#ffdf9c'], [at(DISC), '#8f5a28'], [at(DISC * 1.5), '#6e421e'], [at(7), '#482714'], [at(16), '#26140c'], [at(32), '#0f0705'], [1, '#000']] as const) fill.addColorStop(stop, colour);
  ctx.fillStyle = fill; ctx.fillRect(0, 0, width, 4); line.update(); line.wrapU = line.wrapV = Texture.CLAMP_ADDRESSMODE;

  const data = new VertexData(), positions: number[] = [], indices: number[] = [], uvs: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++) for (let spoke = 0; spoke <= SPOKES; spoke++) {
    const off = ring / RINGS * GLOW * Math.PI / 180, round = spoke / SPOKES * Math.PI * 2;
    positions.push(Math.sin(off) * Math.cos(round) * FAR, Math.sin(off) * Math.sin(round) * FAR, Math.cos(off) * FAR); uvs.push(ring / RINGS, .5);
    if (ring < RINGS && spoke < SPOKES) { const a = ring * (SPOKES + 1) + spoke, b = a + SPOKES + 1; indices.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  Object.assign(data, { positions, indices, uvs });
  const mesh = new Mesh('sunrise-sun', scene), material = new StandardMaterial('sunrise-sun', scene); data.applyToMesh(mesh); mesh.material = material;
  material.disableLighting = true; material.diffuseColor = Color3.Black(); material.specularColor = Color3.Black(); material.fogEnabled = false; material.backFaceCulling = false;
  material.alphaMode = Constants.ALPHA_ADD; material.alpha = .999; material.disableDepthWrite = true; material.emissiveTexture = line;
  mesh.isPickable = false; mesh.infiniteDistance = true; mesh.alphaIndex = -1; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false);
  const way = new Vector3();
  return {
    show(to, amount) {
      mesh.setEnabled(to !== null && amount > .01);
      if (!to || amount <= .01) return;
      // The cap is built round +Z.
      mesh.rotation.set(-Math.asin(way.set(to.x, to.y, to.z).y), Math.atan2(way.x, way.z), 0); line.level = Math.min(1, amount * 1.5) * BRIGHT;
    },
  };
}
