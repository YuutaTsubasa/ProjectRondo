import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { SpeedStage } from '../../domain/speed/speedStage';
import type { TownModel } from '../city/townModels';
import type { Footing } from '../../domain/region/shoreMap';
import { MASONRY_METRES } from '../babylon/masonry';
import { createBeveledBox, createColumn } from '../palace/palaceArchitecture';
import { createPalaceMaterials, type PalaceMaterials } from '../palace/palaceMaterials';

/** The sea's surface, as speedScene lays it. */
export const SPEED_SEA_Y = -8;

/** Quads that follow the route: each joins two edges given as (offset, height above the route). */
export class Strip {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];
  private readonly uvs: number[] = [];
  constructor(private readonly stage: SpeedStage) {}
  /** `side` and `up` are the outward normal in the route's own frame. */
  add(from: number, to: number, a: readonly [number, number], b: readonly [number, number], side: number, up: number): void {
    const start = this.positions.length / 3, corners: Vector3[] = [], outward = new Vector3();
    for (const s of [from, to]) for (const [d, h] of [a, b]) {
      const at = this.stage.at(s), p = this.stage.position(s, d, at.y + h);
      corners.push(new Vector3(p.x, p.y, p.z));
      outward.set(-Math.cos(at.heading) * side, up, Math.sin(at.heading) * side);
      this.uvs.push(d / MASONRY_METRES, s / MASONRY_METRES); this.positions.push(p.x, p.y, p.z); this.normals.push(outward.x, outward.y, outward.z);
    }
    // The same winding as palaceArchitecture's solids: front faces use the reverse cross product.
    const front = Vector3.Dot(Vector3.Cross(corners[2].subtract(corners[0]), corners[1].subtract(corners[0])), outward) > 0;
    this.indices.push(...(front ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]).map(i => start + i));
  }
  build(scene: Scene, name: string): Mesh {
    const mesh = new Mesh(name, scene);
    Object.assign(new VertexData(), { positions: this.positions, normals: this.normals, indices: this.indices, uvs: this.uvs }).applyToMesh(mesh);
    return mesh;
  }
}

/** What every stage's dressing shares: the palace's materials, and ways to put things on the route. */
export interface SpeedKit {
  readonly scene: Scene;
  readonly stage: SpeedStage;
  readonly palace: PalaceMaterials;
  readonly receivers: Mesh[];
  readonly casters: { readonly s: number; readonly mesh: Mesh }[];
  readonly footings: Footing[];
  /** The route every 10 m. */
  readonly centre: readonly { readonly s: number; readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly slope: number }[];
  /** A flat colour with a little glow of its own. */
  paint(name: string, hex: string, glow: number): PBRMaterial;
  /** Places a mesh on the route, turned to face along it. */
  place<T extends Mesh | InstancedMesh>(mesh: T, s: number, d: number, height: number): T;
  box(width: number, height: number, depth: number, material: PBRMaterial): Mesh;
  column(height: number, radius: number, material: PBRMaterial): Mesh;
  strip(material: PBRMaterial, fill: (strip: Strip) => void): Mesh;
}

/** An obstacle made of loaded models: an empty mesh carries them, so that a pillar that slides from side to side can be moved. */
export function propObstacle(kit: SpeedKit, name: string, s: number, parts: readonly { readonly model: AbstractMesh; readonly x?: number; readonly y?: number }[]): Mesh {
  const holder = new Mesh(name, kit.scene);
  holder.isPickable = false;
  for (const { model, x = 0, y = 0 } of parts) { model.unfreezeWorldMatrix(); model.parent = holder; model.position.set(x, y, 0); kit.casters.push({ s, mesh: model as Mesh }); }
  return holder;
}

/**
 * A row of one model side by side across the road, `wide` in all and `tall` high, as a `propObstacle`. Each is stretched
 * a little to fit, and faces back along the road at the knight; models with a post at each end overlap by `post`, that much of one's length, so as to share it.
 */
export function propRow(kit: SpeedKit, name: string, s: number, model: TownModel, { wide, tall, y = 0, post = 0, depth = 1 }: { readonly wide: number; readonly tall: number; readonly y?: number; readonly post?: number; readonly depth?: number }): Mesh {
  const one = model.width * tall, count = Math.max(1, Math.round((wide / one - post) / (1 - post))), long = wide / (count * (1 - post) + post), step = long * (1 - post);
  return propObstacle(kit, name, s, Array.from({ length: count }, (_, k) => ({ model: model.place(0, 0, 0, tall, Math.PI, long / one, depth), x: (k - (count - 1) / 2) * step, y })));
}

export function createSpeedKit(scene: Scene, stage: SpeedStage): SpeedKit {
  const palace = createPalaceMaterials(scene);
  return {
    scene, stage, palace, receivers: [], casters: [], footings: [],
    centre: Array.from({ length: Math.ceil(stage.length / 10) }, (_, i) => ({ s: i * 10, ...stage.at(i * 10) })),
    paint(name, hex, glow) {
      const material = new PBRMaterial(`speed-${name}`, scene), color = Color3.FromHexString(hex).toLinearSpace();
      material.albedoColor = color; material.emissiveColor = color.scale(glow); material.roughness = .5; material.metallic = 0; material.environmentIntensity = .3;
      return material;
    },
    place(mesh, s, d, height) {
      const at = stage.at(s), p = stage.position(s, d, at.y + height);
      mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = at.heading; mesh.isPickable = false;
      return mesh;
    },
    box(width, height, depth, material) { const mesh = createBeveledBox('speed-box', { width, height, depth }, scene); mesh.material = material; return mesh; },
    column(height, radius, material) { const mesh = createColumn('speed-column', { height, radius }, scene); mesh.material = material; return mesh; },
    strip(material, fill) { const result = new Strip(stage); fill(result); const mesh = result.build(scene, 'speed-strip'); mesh.material = material; return mesh; },
  };
}
