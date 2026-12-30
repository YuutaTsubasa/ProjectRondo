import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ROOMS_TO_PASS, leaveRoom, startInspection, type ChangeId, type Inspection, type Verdict } from '../../domain/minigames/inspection';
import { crossing, fromCellar, inHall, indoorsAt, toCellar } from '../../domain/town/gallery';
import type { FolkModel } from '../city/folkFigure';
import type { Player } from '../babylon/playerController';
import type { FollowCamera } from '../babylon/followCamera';
import { createGalleryMaterials } from './galleryKit';
import { createGalleryCellar } from './galleryCellar';
import { createGalleryLobby } from './galleryLobby';

export interface Gallery {
  readonly casters: AbstractMesh[]; readonly receivers: AbstractMesh[];
  /** The gallery's last models, once they have arrived. */
  readonly late: Promise<AbstractMesh[]>;
  isReady(): boolean;
  /** Walks the inspection from room 0, reporting each room left, until called with null. */
  inspect(onVerdict: ((verdict: Verdict) => void) | null, random?: () => number): void;
  /** Call once a frame after the player and the camera have moved. */
  update(player: Player, follow: FollowCamera): void;
  /** For looking at one change on its own. */
  show(change: ChangeId | null): void;
}

/** How much of the sun comes through the skylights. */
const SKYLIGHT = .42;

/** 白石藏品館, inside the region world: its front room, and the gallery below where the inspection is walked. */
export async function createGallery(scene: Scene, keeper: FolkModel): Promise<Gallery> {
  const materials = createGalleryMaterials(scene);
  const [lobby, cellar] = await Promise.all([createGalleryLobby(scene, materials, keeper), createGalleryCellar(scene, materials)]);
  // Its shaders would hold up the city's first frame, which waits for every mesh of the scene. So the rooms stay out of
  // the scene until the city is on show, and are made ready then, behind their closed door.
  const held = new Set<AbstractMesh>(), hold = (meshes: readonly AbstractMesh[]) => { for (const mesh of meshes) { scene.removeMesh(mesh); held.add(mesh); } };
  const release = () => { for (const mesh of held) scene.addMesh(mesh); const meshes = [...held]; held.clear(); return meshes; };
  let opened = false, warm = false;
  lobby.root.setEnabled(false); cellar.root.setEnabled(false);
  hold([...lobby.root.getChildMeshes(), ...cellar.root.getChildMeshes()]);
  const late = cellar.ready.then(models => { if (!opened && !scene.isDisposed) hold(models); return models; });
  scene.onDisposeObservable.add(() => { for (const mesh of held) mesh.dispose(); });
  const open = async () => {
    const compile = async (meshes: readonly AbstractMesh[]) => { for (const mesh of meshes) { if (scene.isDisposed) return; await mesh.material?.forceCompilationAsync(mesh); } };
    const models = await compile(release()).then(() => late);
    await compile(models); warm = !scene.isDisposed;
  };
  const sun = scene.lights.find((light): light is DirectionalLight => light instanceof DirectionalLight)!;
  let state: Inspection = startInspection(), listener: ((verdict: Verdict) => void) | null = null, draw = Math.random, entered = false, daylight: { direction: Vector3; intensity: number } | null = null;
  const enter = (next: Inspection) => { state = next; entered = false; cellar.show(next.change); };
  return {
    casters: [...lobby.casters, ...lobby.keeper.getChildMeshes(), ...cellar.casters], receivers: [...lobby.receivers, ...cellar.receivers], late, isReady: () => warm, show: cellar.show,
    inspect(onVerdict, random = Math.random) { listener = onVerdict; draw = random; enter(startInspection(state.shown)); },
    update(player, follow) {
      if (!opened) { opened = true; open().catch(error => console.warn('The gallery stays shut.', error)); }
      const at = player.capsulePosition(), where = indoorsAt(at), below = where === 'cellar';
      // Out of sight, and out of the city's way, unless someone is in them.
      lobby.root.setEnabled(where === 'lobby'); lobby.keeper.setEnabled(where === 'lobby'); cellar.root.setEnabled(below);
      // In here the light falls straight from the skylights, so half a turn of the way on (see `crossing`) turns no shadow.
      const roofed = below || where === 'lobby';
      if (roofed && !daylight) { daylight = { direction: sun.direction.clone(), intensity: sun.intensity }; sun.direction = new Vector3(0, -1, 0); sun.intensity *= SKYLIGHT; }
      else if (!roofed && daylight) { sun.direction = daylight.direction; sun.intensity = daylight.intensity; daylight = null; }
      if (!below || !listener) return;
      const here = toCellar(at);
      if (inHall(here)) entered = true;
      const across = entered ? crossing(here) : null;
      if (!across || state.right >= ROOMS_TO_PASS) return;
      const to = fromCellar(across.to);
      player.shift(new Vector3(to.x, to.y, to.z), across.turned ? Math.PI : 0); follow.carry(across.turned);
      const verdict = leaveRoom(state, across.way, draw);
      enter(verdict.next); if (verdict.outcome === 'done') cellar.show(null);
      listener(verdict);
    },
  };
}
