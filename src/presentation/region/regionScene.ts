import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { releaseSceneVertexCaches } from '../babylon/vertexCaches';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {waitForAudioReadiness} from '../audio/audioReadiness';
import {createRegionObjectiveMarker} from './regionObjectiveMarker';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import { REGION_SPAWN, REGION_SPAWN_FACING, isRegionPositionSafe, regionHeight, regionLocation } from '../../domain/region/regionLayout';
import { regionMusicScene } from '../../domain/region/regionMusic';
import { CAPSULE_HALF } from '../babylon/capsule';
import { createCharacterRig } from '../babylon/characterRig';
import { driveKnightAnimation, loadKnight, type KnightMotionSample } from '../babylon/knight';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MAX_DT as PLAYER_MAX_DT, type Player } from '../babylon/playerController';
import type { FollowCamera } from '../babylon/followCamera';
import { createCrystals } from '../babylon/crystals';
import { createEnvironment } from '../babylon/environment';
import { createAtmosphere } from '../babylon/postProcessing';
import { createClouds } from '../babylon/clouds';
import { createWind } from '../babylon/wind';
import { createShadows } from '../babylon/shadows';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { loadHavok } from '../babylon/havokModule';
import { fetchAhead } from '../babylon/assetsAhead';
import { REGION_MUSIC, regionDownloads } from './regionDownloads';
import { disposeLevel, type LevelParts } from '../babylon/levelTeardown';
import { exposeDevHandle } from '../babylon/devHandles';
import { createHubAudio, type HubAudio } from '../audio/hubAudio';
import { keepCameraClear } from '../city/cityCamera';
import { createCityWorld } from '../city/cityWorld';
import { createCityDressing } from '../city/cityDressing';
import { createPigeons } from '../city/cityPigeons';
import { createNearCasters } from '../babylon/nearCasters';
import { applyClearDay } from '../babylon/clearDay';
import { createDaySky } from '../sky/daySky';
import { createParlorFrontage } from '../town/parlorFrontage';
import { createPostFrontage } from '../town/postFrontage';
import { createLetterMarkers } from './letterMarkers';
import { createParlorInterior } from '../parlor/parlorInterior';
import { PARLOR_NAME } from '../../domain/town/mahjongParlor';
import { GALLERY_NAME, indoorsAt } from '../../domain/town/gallery';
import { createGalleryFrontage } from '../town/galleryFrontage';
import { createGallery } from '../gallery/gallery';
import type { Verdict } from '../../domain/minigames/inspection';
import { createRegionTerrain } from './regionTerrain';
import { createContinentTerrain } from './continentTerrain';
import { createContinentTowns } from './continentTowns';
import { createIslandRailway, type RideView } from '../railway/islandRailway';
import { createSpeedStance } from '../speed/speedStance';
import { onContinent } from '../../domain/continent/continent';
import { createContinentSignposts } from './continentSignposts';
import { createRegionScenery } from './regionScenery';
import { createStageHosts } from './stageHost';
import { createCityFolk, createCityWalkGrid } from '../city/cityFolk';
import type { Home } from '../../domain/city/townsfolk';
import type { WalkGrid } from '../../domain/city/cityWalks';
import { loadFolkModels } from '../city/folkFigure';
import { createBeachVolleyball, type VolleyCue, type VolleyState } from './beachVolleyball';
import { BEACH_COURT, COURT_FLOOR } from '../../domain/volleyball/beachCourt';
import { createCoveFishing, type FishingCue, type FishingView } from './coveFishing';
import { FISHING_FACING, FISHING_SPOT, JETTY_DECK_Y } from '../../domain/fishing/jetty';
import { spawnCentreY } from '../babylon/capsule';
import { createTownGames } from './townGames';
import { GUIDE_SPOT } from '../../domain/story/opening';
import { createHarbourArrival, type HarbourArrival } from './harbourArrival';
import type { TownGame, TownGameSession } from './townGames/townGame';
import type { MinigameId } from '../../domain/minigames/minigame';

const COURT_CENTRE = new Vector3(BEACH_COURT.x, COURT_FLOOR, BEACH_COURT.z);
import type { SoundCue } from '../../domain/audio/soundCue';

const VOLLEY_SOUNDS: Record<VolleyCue, SoundCue> = { hit: 'stage.hit', spike: 'sword.swing', jump: 'jump.takeoff', land: 'jump.land', score: 'stage.coin', win: 'stage.goal', whistle: 'ui.confirm' };
const FISHING_SOUNDS: Record<FishingCue, SoundCue> = { cast: 'sword.swing', splash: 'jump.land', nibble: 'ui.move', bite: 'ui.confirm', hook: 'stage.hit', caught: 'stage.coin', lost: 'ui.back' };
import { createTelescopeView } from './telescopeView';
import { deviceInput } from '../input/deviceInput';

/** Metres from the camera that shadows reach, on foot and through a telescope. */
const SHADOW_REACH = 105, TELESCOPE_SHADOW_REACH = 420;

export interface RegionScene {
  readonly scene: Scene;
  readonly player: Player;
  readonly follow: FollowCamera;
  readonly audio: HubAudio;
  /** The houses' front steps, and the walk grid the townsfolk use: the letter round picks and times its houses from these. */
  readonly homes: readonly Home[];
  readonly walkGrid: WalkGrid;
  suspendInput(on: boolean): void;
  reset(): void;
  /** Moves the player within this world (for example through the parlor door) and snaps the camera behind them. */
  teleport(point: { x: number; y: number; z: number }, facing: { x: number; z: number }): void;
  /** Looks through an overlook telescope (its place in TELESCOPES) until called with null. The world goes on; the player stands still. */
  lookThrough(telescope: number | null): void;
  /** Plays beach volleyball on the meadow's court, reporting the score, until called with null. */
  playVolleyball(onState: ((state: VolleyState) => void) | null): void;
  /** Starts the volleyball match over. */
  restartVolleyball(): void;
  /** Fishes from the end of the cove's jetty, reporting the gauges, until called with null. */
  fish(onView: ((view: FishingView) => void) | null): void;
  /** Plays a town's game in its arena, reporting to `session`, until called with null. */
  playTownGame(id: MinigameId | null, session: TownGameSession | null): void;
  /** Sails the hero in to the harbour, reporting the seconds under way, until called with null. Only in a world built with `opening.voyage`. */
  sailIn(onSeconds: ((seconds: number) => void) | null): void;
  /** Reports what the knight does every frame of play, until called with null: the opening's lessons watch it. */
  watchKnight(onFrame: ((sample: KnightMotionSample, dt: number) => void) | null): void;
  /** The player's ride on the island railway, or null; and sitting down on the seat at hand, or getting up. */
  ride(): RideView | null;
  useSeat(): void;
  /** Walks 白石藏品館's inspection in the gallery from its first room, reporting each room left, until called with null. */
  inspect(onVerdict: ((verdict: Verdict) => void) | null): void;
  /** Everything on show in the gallery has arrived. */
  galleryReady(): boolean;
  /** Starts the town game being played over. */
  restartTownGame(): void;
  getLocationLabel(): string;
  /** Draws the whole continent at once, for baking the map from above. */
  revealContinent(): void;
  setObjective(id: string | null): void;
  /**
   * Seconds of play so far: frame time clamped as the knight's own step is, so a slow machine's clock runs no
   * faster than its knight. Stops while paused. The letter round is timed with it.
   */
  playTime(): number;
  /** Marks the doors still waiting for a letter; an empty list clears them. */
  showLetters(doors: readonly { readonly x: number; readonly y: number; readonly z: number }[]): void;
  dispose(): void;
}

/**
 * Balances sun and shade. The environment map reaches shade as much as sunlight, so stone lit mostly by it shows no
 * shadows: its share goes to the sun, and the ambient light drops. Standard materials get no environment light, so
 * a flat fill keeps their shade from turning black. Call after applyClearDay.
 */
function balanceLight(scene: Scene, meshes: readonly AbstractMesh[]): void {
  scene.getLightByName('ambient')!.intensity = .36;
  scene.ambientColor = new Color3(.34, .38, .44);
  for (const material of new Set(meshes.map(mesh => mesh.material))) {
    if (material instanceof PBRMaterial) { material.directIntensity = 2; material.environmentIntensity *= .2; }
    else if (material instanceof StandardMaterial) material.ambientColor = material.diffuseColor;
  }
}

/** A single physics world connects city, meadow, ridgeline and coast. The session owns expeditions. */
export async function createRegionScene(
  engine: Engine,
  canvas: HTMLCanvasElement,
  spawn: { x: number; y: number; z: number } = REGION_SPAWN,
  /** World X/Z direction the player faces on arrival; the camera starts behind it. Defaults to north. */
  facing: { x: number; z: number } = REGION_SPAWN_FACING,
  /** While the opening is being played: its guide waits on the quay, and with `voyage` the boat is out at sea. */
  opening: { readonly voyage: boolean } | null = null,
): Promise<RegionScene> {
  const scene = new Scene(engine), parts: LevelParts = {};
  let downloaded = () => {};
  try {
    scene.useRightHandedSystem = true;
    const { sun } = createEnvironment(scene, -1);
    scene.enablePhysics(Vector3.Zero(), new HavokPlugin(true, await loadHavok()));
    // Nothing can be built before the physics, so it had the line to itself; the rest downloads while the city is worked out.
    downloaded = fetchAhead(regionDownloads());
    const city = createCityWorld(scene, false);
    const dressing = await createCityDressing(scene);
    const parlorFrontage = await createParlorFrontage(scene);
    const postFrontage = await createPostFrontage(scene);
    const galleryFrontage = await createGalleryFrontage(scene);
    const parlor = await createParlorInterior(scene);
    const terrain = createRegionTerrain(scene);
    createWind(scene);
    const scenery = createRegionScenery(scene);
    const stageHosts = await createStageHosts(scene);
    const folkModels = await loadFolkModels(scene);
    const gallery = await createGallery(scene, folkModels[1]);
    const walkGrid = createCityWalkGrid(opening ? [[GUIDE_SPOT.x, GUIDE_SPOT.z, .6]] : []), folk = createCityFolk(scene, dressing.homes, folkModels, walkGrid, (x, z, near) => regionHeight(x, z, near + .6));
    let playCue: (cue: SoundCue) => void = () => {}, playFirework: (loudness: number) => void = () => {};
    const volley = createBeachVolleyball(scene, folkModels, cue => playCue(VOLLEY_SOUNDS[cue]));
    const fishing = createCoveFishing(scene, cue => playCue(FISHING_SOUNDS[cue]));
    const objectiveMarker = createRegionObjectiveMarker(scene), letterMarkers = createLetterMarkers(scene);
    const initial = isRegionPositionSafe(spawn) ? spawn : REGION_SPAWN;
    const arrival = initial === spawn ? facing : REGION_SPAWN_FACING, arrivalYaw = Math.atan2(-arrival.x, -arrival.z);
    let playerY = initial.y;
    const continent = createContinentTerrain(scene, initial);
    createContinentTowns(scene);
    createContinentSignposts(scene);
    const railway = createIslandRailway(scene, () => playCue('game.inn.bell'));
    const rig = await createCharacterRig(scene, {
      canvas,
      makeShadows: camera => createShadows(sun, camera, { maxZ: SHADOW_REACH, cascades: 3 }),
      groundHeight: (x, z) => indoorsAt({ x, y: 1.2, z }) ? 0 : isRegionPositionSafe({ x, y: 1, z }) ? regionHeight(x, z, playerY + 1) : null,
      spawn: new Vector3(initial.x, initial.y, initial.z),
      crystals: createCrystals(scene, []),
      initialYaw: arrivalYaw,
      interact: true,
      dash: true,
      // Depth precision falls with the near plane: any closer and distant streets flicker. The camera keeps .3 m off walls.
      cameraFraming: { distance: 7.5, height: 1.8, initialPitch: -.035, nearPlane: .15 },
      descentFollow: false,
    });
    parts.rig = rig;
    // Measured on the city's paving and walls: free of acne, and legs keep their shadow, which the shared normal bias thins away.
    rig.shadows.generator.bias = .002; rig.shadows.generator.normalBias = .01;
    rig.player.motion = { ...rig.player.motion, facing: { x: arrival.x, y: arrival.z } };
    rig.player.root.rotation.y = arrivalYaw;
    rig.shadows.cast(...parlorFrontage.casters, ...postFrontage.casters, ...galleryFrontage.casters, ...parlor.casters, ...gallery.casters, ...folk.meshes, ...volley.casters, ...fishing.casters); // These move, so they always cast; hidden ones draw nothing.
    const castNear = createNearCasters(rig.shadows, [...city.casters, ...dressing.casters, ...scenery.casters, ...stageHosts.meshes, ...railway.casters], 70);
    rig.shadows.receive(terrain.ground, ...city.receivers, ...dressing.receivers, ...scenery.receivers, ...stageHosts.meshes, ...railway.receivers, ...parlor.receivers, ...gallery.receivers, ...volley.receivers, ...fishing.receivers);
    void gallery.late.then(models => { if (!scene.isDisposed) rig.shadows.cast(...models); }).catch(error => console.warn('Some of the gallery did not load; its inspection stays shut.', error));
    createPigeons(scene, () => rig.player.capsulePosition());
    createClouds(scene);
    createAtmosphere(scene, rig.follow.camera);
    applyClearDay(scene, sun);
    balanceLight(scene, [terrain.ground, ...city.receivers, ...dressing.casters, ...dressing.receivers, ...scenery.receivers, ...railway.receivers]);
    scene.fogDensity = .0013;
    // Last, once everything that stands in the open is lit for midday.
    const day = createDaySky(scene, sun, dressing.lanterns, loudness => playFirework(loudness));
    const audio = createHubAudio(scene, rig.readMotion, rig.knight, {musicCues:REGION_MUSIC});
    parts.audio = audio;
    playCue = cue => audio.play(cue); playFirework = loudness => audio.play('sky.firework', loudness);
    let musicZone = onContinent(initial.x, initial.z) ? 'meadow' as const : regionMusicScene(initial.z), musicScene: 'town' | 'meadow' | 'parlor' = musicZone;
    audio.setMusicScene(musicScene);
    let disposed = false, suspended = true, view: ReturnType<typeof createTelescopeView> | null = null;
    const viewInput = deviceInput.registerGameplay(true, true, false, true);
    scene.onDisposeObservable.add(() => { view?.dispose(); viewInput.dispose(); });
    const lookThrough = (telescope: number | null) => {
      if (disposed || (telescope === null && !view)) return;
      view?.dispose(); view = telescope === null ? null : createTelescopeView(telescope);
      if (!view) viewInput.setEnabled(false);
      rig.holdMovement(!!view); rig.follow.setView(view);
      if (view) viewInput.setEnabled(!suspended);
      // The whole city is in view, through a frustum narrow enough to keep its shadows sharp.
      if (rig.shadows.generator instanceof CascadedShadowGenerator) rig.shadows.generator.shadowMaxZ = view ? TELESCOPE_SHADOW_REACH : SHADOW_REACH;
    };
    /** A second knight for a game, its animation driven by `motion`; hidden until its game shows it. */
    const loadDouble = async (name: string, motion: () => KnightMotionSample) => {
      const node = new TransformNode(name, scene); node.setEnabled(false);
      const knight = await loadKnight(scene, node, rig.shadows, (x, z) => regionHeight(x, z));
      const config = rig.player.config;
      const stop = driveKnightAnimation(scene, knight, motion, () => ({ walk: config.maxSpeed, run: config.runSpeed, airtime: (2 * config.jumpSpeed) / config.gravity }));
      scene.onDisposeObservable.add(() => { stop(); knight.release(); });
      return node;
    };
    const townGames = createTownGames({
      scene, folkModels, playCue: cue => playCue(cue), ground: (x, z) => regionHeight(x, z), knight: loadDouble,
      playerPosition: () => rig.player.capsulePosition(),
      castShadows: (...meshes) => rig.shadows.cast(...meshes),
    });
    let townGame: TownGame | null = null, townSession: TownGameSession | null = null;
    rig.shadows.cast(...townGames.flatMap(g => g.casters)); rig.shadows.receive(...townGames.flatMap(g => g.receivers));
    const playTownGame = (id: MinigameId | null, session: TownGameSession | null) => {
      if (disposed || (!id && !townGame)) return;
      townGame?.stop();
      townGame = id && session ? townGames.find(g => g.id === id) ?? null : null; townSession = townGame ? session : null;
      if (townGame && townSession) {
        lookThrough(null);
        if (townGame.startAt) teleport(townGame.startAt.point, townGame.startAt.facing);
        townGame.start(townSession);
      }
      // A game with a camera of its own has a double play; the knight you walk with steps aside.
      const view = townGame?.view ?? null;
      rig.holdMovement(!!view); rig.follow.setView(view); rig.player.root.setEnabled(!view);
    };
    // The opening is an extra: without its models the journey starts on the pier, and goes on.
    const harbour: HarbourArrival | null = opening && await createHarbourArrival(scene, opening.voyage, loadDouble).catch(error => { console.warn('The harbour opening did not load.', error); return null; });
    if (harbour) rig.shadows.cast(...harbour.casters);
    const sailIn = (onSeconds: ((seconds: number) => void) | null) => {
      if (disposed || (!onSeconds && !harbour?.sailing)) return;
      // No boat to watch: straight to the pier.
      if (onSeconds && !harbour) { onSeconds(Infinity); return; }
      if (onSeconds) harbour!.sail(onSeconds); else harbour!.land();
      rig.holdMovement(!!onSeconds); rig.follow.setView(onSeconds ? harbour!.view : null); rig.player.root.setEnabled(!onSeconds);
    };
    let knightWatcher: ((sample: KnightMotionSample, dt: number) => void) | null = null;
    let volleyListener: ((state: VolleyState) => void) | null = null;
    // A second knight plays your side of the net, loaded the first time you play.
    let hero: Promise<void> | null = null;
    const loadHero = () => hero ??= (async () => {
      const node = new TransformNode('volley-hero', scene), court = COURT_CENTRE;
      node.position.set(court.x, court.y + CAPSULE_HALF, court.z); node.setEnabled(false);
      const knight = await loadKnight(scene, node, rig.shadows, () => COURT_FLOOR);
      const config = rig.player.config;
      const stop = driveKnightAnimation(scene, knight, volley.heroMotion, () => ({ walk: config.maxSpeed, run: config.runSpeed, airtime: (2 * config.jumpSpeed) / config.gravity }));
      scene.onDisposeObservable.add(() => { stop(); knight.release(); });
      if (!disposed) volley.setHero(node);
    })().catch(error => console.warn('The volleyball knight did not load; a townsperson plays your side.', error));
    const playVolleyball = (onState: ((state: VolleyState) => void) | null) => {
      if (disposed || (!onState && !volley.playing)) return;
      if (onState) void loadHero();
      volleyListener = onState;
      if (onState) { lookThrough(null); volley.start(onState); } else volley.stop();
      // The knight you walk with steps aside; its double plays the near side.
      rig.holdMovement(!!onState); rig.follow.setView(onState ? volley.view : null); rig.player.root.setEnabled(!onState);
    };
    const fish = (onView: ((view: FishingView) => void) | null) => {
      if (disposed || (!onView && !fishing.playing)) return;
      const sword = rig.knight.equipment?.sword;
      if (onView) {
        lookThrough(null);
        teleport({ x: FISHING_SPOT.x, y: spawnCentreY(JETTY_DECK_Y), z: FISHING_SPOT.z }, FISHING_FACING);
        // The rod takes the sword's place in the right hand.
        fishing.start((sword?.parent as TransformNode | null) ?? rig.player.root, onView); sword?.setEnabled(false);
      } else { fishing.stop(); sword?.setEnabled(true); }
      rig.holdMovement(!!onView); rig.follow.setView(onView ? fishing.view : null);
    };
    // The two last footholds, a second apart: a fall returns to the older one, clear of the edge.
    const start = new Vector3(initial.x, initial.y, initial.z);
    let footholds = [start, start], sinceFoothold = 0;
    const teleport = (point: { x: number; y: number; z: number }, facing: { x: number; z: number }) => {
      if (disposed) return;
      const to = new Vector3(point.x, point.y, point.z);
      if (railway.riding) { railway.leave(rig.player); showSeated(); }
      continent.update(to.x, to.z); // solid ground before the first step there
      rig.player.teleport(to); playerY = to.y;
      if (!indoorsAt(to)) footholds = [to, to];
      rig.player.motion = { ...rig.player.motion, facing: { x: facing.x, y: facing.z } };
      const yaw = Math.atan2(-facing.x, -facing.z);
      rig.player.root.rotation.y = yaw;
      rig.follow.snap(yaw); scene.resetLastAnimationTimeFrame();
    };
    const reset = () => teleport(REGION_SPAWN, REGION_SPAWN_FACING);
    const stance = createSpeedStance(scene, rig.player.root, () => railway.seated ? 'sit' : null);
    /** Sword and shield are put by, and the controls held, for as long as the player sits. */
    const showSeated = () => { const { sword, shield } = rig.knight.equipment ?? {}; sword?.setEnabled(!railway.seated); shield?.setEnabled(!railway.seated); rig.holdMovement(railway.seated); };
    let seconds = 0, playSeconds = 0;
    // A dash widens the view a little, so the speed reads; it eases back when the dash ends.
    const followFov = rig.follow.camera.fov, DASH_FOV = 1.14, FOV_EASE = 5;
    scene.onBeforeRenderObservable.add(() => {
      const position = rig.player.capsulePosition();
      const dt = Math.min(.05, engine.getDeltaTime() / 1000);
      scenery.partGrass(position.x, position.y - CAPSULE_HALF, position.z);
      playerY = position.y; seconds += dt; sinceFoothold += dt;
      playSeconds += Math.min(engine.getDeltaTime() / 1000, PLAYER_MAX_DT);
      railway.after(rig.player, rig.follow); rig.player.root.position.y -= stance.drop();
      if (!indoorsAt(position) && !railway.riding) {
        if (!isRegionPositionSafe(position)) { rig.player.teleport(footholds[0]); playerY = footholds[0].y; rig.follow.snap(); }
        else if (sinceFoothold > 1) {
          const ground = regionHeight(position.x, position.z, position.y);
          if (ground > -1.5 && Math.abs(position.y - CAPSULE_HALF - ground) < .3) { footholds = [footholds[1], position.clone()]; sinceFoothold = 0; }
        }
      }
      if (!view && !volley.playing && !fishing.playing && !townGame?.view && !harbour?.sailing) {
        const fov = followFov * (rig.player.dashing ? DASH_FOV : 1);
        rig.follow.camera.fov += (fov - rig.follow.camera.fov) * (1 - Math.exp(-FOV_EASE * dt));
      }
      continent.update(position.x, position.z); castNear(volley.playing ? COURT_CENTRE : townGame?.view ? new Vector3(townGame.centre.x, townGame.centre.y, townGame.centre.z) : position, !!view); stageHosts.update(position, dt); folk.update(dt); volley.update(dt); fishing.update(dt); harbour?.update(position, dt);
      knightWatcher?.(rig.readMotion(), dt);
      for (const game of townGames) game.update(dt);
      parlor.update(seconds, rig.player.root.position.add(new Vector3(0, 1.6, 0)));
      gallery.update(rig.player, rig.follow);
      const indoors = indoorsAt(position);
      day.update(dt, !!indoors, railway.riding);
      // The rooms sit far outside the city, so their own z says nothing about the zone.
      if (!indoors) musicZone = onContinent(rig.player.root.position.x, rig.player.root.position.z) ? 'meadow' : regionMusicScene(rig.player.root.position.z, musicZone); // the wilds beyond take the meadow's music until they have their own
      const nextMusicScene = indoors === 'parlor' ? 'parlor' : musicZone;
      if (nextMusicScene !== musicScene) {
        musicScene = nextMusicScene;
        audio.setMusicScene(musicScene);
      }
    });
    // First in the frame, so the camera and the player both start from where the train has carried them.
    scene.onBeforeRenderObservable.add(() => railway.before(Math.min(engine.getDeltaTime() / 1000, PLAYER_MAX_DT), rig.player, rig.follow), undefined, true);
    keepCameraClear(scene, rig.follow.camera, () => !view && !volley.playing && !fishing.playing && !townGame?.view && !harbour?.sailing);
    const region: RegionScene = {
      scene, player: rig.player, follow: rig.follow, audio, homes: dressing.homes, walkGrid, reset, teleport, lookThrough, playVolleyball, restartVolleyball: () => { if (volley.playing && volleyListener) volley.start(volleyListener); }, fish,
      playTownGame, restartTownGame: () => { if (townGame && townSession) townGame.start(townSession); },
      ride: () => railway.view(rig.player),
      useSeat: () => { if (!disposed && railway.useSeat(rig.player, rig.follow)) showSeated(); },
      inspect: onVerdict => { if (!disposed) gallery.inspect(onVerdict); }, galleryReady: gallery.isReady,
      sailIn, watchKnight: onFrame => { knightWatcher = onFrame; },
      revealContinent: () => { day.holdDay(); continent.revealAll(); },
      getLocationLabel: () => ({ parlor: `${PARLOR_NAME} · MAHJONG PARLOR`, lobby: `${GALLERY_NAME} · WHITE STONE COLLECTION`, cellar: '地下藏品廊 · WHITE STONE COLLECTION' })[indoorsAt(rig.player.root.position)!] ?? railway.label(rig.player) ?? regionLocation(rig.player.root.position.x, rig.player.capsulePosition().y, rig.player.root.position.z),
      suspendInput: on => { if (disposed) return; suspended = on; rig.suspendInput(on); viewInput.setEnabled(!on && !!view); volley.suspend(on); fishing.suspend(on); for (const game of townGames) game.suspend(on); },
      setObjective: id => { if (!disposed) objectiveMarker.setTarget(id); },
      playTime: () => playSeconds,
      showLetters: doors => { if (!disposed) letterMarkers.show(doors); },
      dispose: () => { if (disposed) return; disposed = true; disposeLevel(scene, parts); },
    };
    exposeDevHandle(scene, 'region', region);
    exposeDevHandle(scene, 'day', day);
    exposeDevHandle(scene, 'railway', railway);
    exposeDevHandle(scene, 'gallery', gallery);
    exposeDevHandle(scene, 'shadows', rig.shadows);
    await waitForAudioReadiness(()=>audio.whenReady());
    releaseSceneVertexCaches(scene);
    return region;
  } catch (error) { disposeLevel(scene, parts); throw error; } finally { downloaded(); }
}
