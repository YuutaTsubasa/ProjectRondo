import type { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { SpeedRun } from '../../domain/speed/speedRun';
import type { SpeedStage } from '../../domain/speed/speedStage';
import { createBeveledBox } from '../palace/palaceArchitecture';

const BEHIND = 15, AHEAD = 220;

/** Minted coins as instances of one mesh. Only those near the knight are drawn. */
export function createSpeedCoins(scene: Scene, stage: SpeedStage) {
  const gold = new PBRMaterial('speedCoinGold', scene);
  gold.albedoColor = Color3.FromHexString('#eac668'); gold.metallic = .72; gold.roughness = .25; gold.emissiveColor = Color3.FromHexString('#6a4a12');
  const disc = CreateCylinder('coinDisc', { diameter: .9, height: .13, tessellation: 20 }, scene), pieces = [disc];
  disc.rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    const rim = CreateTorus('coinRim', { diameter: .8, thickness: .05, tessellation: 20 }, scene); rim.rotation.x = Math.PI / 2; rim.position.z = side * .08;
    const seal = createBeveledBox('coinSeal', { width: .36, height: .36, depth: .04, bevel: .012 }, scene); seal.rotation.z = Math.PI / 4; seal.position.z = side * .085;
    pieces.push(rim, seal);
  }
  for (const mesh of pieces) mesh.removeVerticesData(VertexBuffer.UVKind);
  const template = Mesh.MergeMeshes(pieces, true, true)!;
  template.name = 'speedCoin'; template.material = gold; template.isVisible = false;
  const meshes = stage.coins.map((coin, i) => {
    const mesh = template.createInstance(`speedCoin_${i}`), p = stage.position(coin.s, coin.d, stage.at(coin.s).y + coin.y);
    mesh.position.set(p.x, p.y, p.z); mesh.isPickable = false;
    return mesh;
  });
  return {
    meshes,
    update(run: SpeedRun) {
      meshes.forEach((mesh, i) => {
        const ahead = stage.coins[i].s - run.s, shown = ahead > -BEHIND && ahead < AHEAD && !run.takenCoins.has(i);
        mesh.setEnabled(shown);
        if (shown) mesh.rotation.y = run.time * 3 + i * .23;
      });
    },
  };
}
