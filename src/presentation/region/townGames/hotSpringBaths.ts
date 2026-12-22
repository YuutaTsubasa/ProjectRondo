import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Constants } from '@babylonjs/core/Engines/constants';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { CAPSULE_HALF } from '../../babylon/capsule';
import { createFolkFigure, type FolkFigure } from '../../city/folkFigure';
import { TOWNS } from '../../../domain/continent/continent';
import { INN, WANTS, createInn, follower, innHud, innResult, innTarget, stepInn, stoveOf, suits, type Guest, type InnEvent, type InnState } from '../../../domain/minigames/hotSpringInn';
import type { SoundCue } from '../../../domain/audio/soundCue';
import { createGameControls, dressWithProp, flat, type TownGame, type TownGameHost, type TownGameSession } from './townGame';

const FRAME = 1 / 60;
const SOUNDS: Record<InnEvent, SoundCue> = { arrive: 'game.inn.bell', follow: 'ui.confirm', seat: 'game.inn.splash', stoke: 'game.inn.stoke', tip: 'game.inn.tip', plain: 'stage.coin', lost: 'ui.back', deny: 'ui.type', close: 'stage.checkpoint' };

/**
 * Where the inn's yard lies: in 溫泉鄉's square south of the bathhouse and its three decorative pools (which reach
 * 14 m south of the middle), north of the inner ring of houses (whose nearest walls stand 27 m out). The arena's
 * axes are the world's, from this point; the baths run west to east along it and the gate is at its east end,
 * where the road to 湯林道 leaves the square.
 */
const town = TOWNS.find(t => t.id === 'hot-spring')!;
export const INN_YARD = { x: town.x, z: town.z - 20 } as const;
const COOL = new Color3(.3, .62, .72), HOT = new Color3(.96, .56, .32);
/** Sign backgrounds: suits its guest, does not, and nobody to suit. */
const SIGN = { good: '#2f9e57', bad: '#c9423a', none: '#6e85b5', wait: '#b07a2a' } as const;

/** Metres from the camera at which a sign is its full size; nearer, it shrinks to keep the size it has there. */
const SIGN_NEAR = 8;
/** A sign's scale at a distance from the camera, so one the camera stands beside does not cover the screen. */
export const signScale = (distance: number) => Math.max(.2, Math.min(1, distance / SIGN_NEAR));

/** A billboard sign drawn on a canvas, redrawn only when what it says changes. */
function createSign(host: TownGameHost, name: string, width: number, height: number, pixels: [number, number]) {
  const { scene } = host, texture = new DynamicTexture(name, { width: pixels[0], height: pixels[1] }, scene, true);
  // Uploaded blank at once: a dynamic texture is not ready until its first update, and the region's load waits on every texture.
  texture.hasAlpha = true; texture.update();
  const material = new StandardMaterial(name, scene);
  material.diffuseTexture = texture; material.emissiveTexture = texture; material.useAlphaFromDiffuseTexture = true;
  material.disableLighting = true; material.backFaceCulling = false; material.specularColor = Color3.Black();
  const mesh = CreatePlane(name, { width, height, sideOrientation: Mesh.DOUBLESIDE }, scene);
  mesh.material = material; mesh.billboardMode = Mesh.BILLBOARDMODE_ALL; mesh.isPickable = false; mesh.setEnabled(false);
  let key = '';
  return {
    mesh,
    draw(next: string, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
      if (next === key) return;
      key = next;
      const ctx = texture.getContext() as CanvasRenderingContext2D, [w, h] = pixels;
      ctx.clearRect(0, 0, w, h); paint(ctx, w, h); texture.update();
    },
  };
}
/**
 * The menu's Light kit on a sign: a pale plate with two chamfered corners, ringed and edged on the left in the
 * state's colour, so the signs read as the same UI as the board over the screen. Text goes on in INK, shifted
 * right by the edge (TEXT_X).
 */
const EDGE = .08, INK = '#122552';
const panel = (ctx: CanvasRenderingContext2D, w: number, h: number, accent: string) => {
  const c = h * .2, x0 = 5, y0 = 5, x1 = w - 5, y1 = h - 5, edge = w * EDGE;
  const plate = () => { ctx.beginPath(); ctx.moveTo(x0 + c, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1 - c); ctx.lineTo(x1 - c, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y0 + c); ctx.closePath(); };
  plate(); ctx.fillStyle = 'rgba(244,248,255,.95)'; ctx.fill();
  ctx.save(); plate(); ctx.clip();
  ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + edge + c * .6, y0); ctx.lineTo(x0 + edge, y1); ctx.lineTo(x0, y1); ctx.closePath(); ctx.fill();
  ctx.restore();
  plate(); ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.stroke();
};
const TEXT_X = (w: number) => w * (.5 + EDGE / 2);
const FONT = '"Noto Sans TC", "Microsoft JhengHei", sans-serif';

export function createHotSpringInn(host: TownGameHost): TownGame {
  const { scene } = host, casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [];
  const floor = host.ground(INN_YARD.x, INN_YARD.z);
  const at = (x: number, z: number) => ({ x: INN_YARD.x + x, z: INN_YARD.z + z });
  const solid = (mesh: Mesh, shape: PhysicsShapeType) => { mesh.isVisible = false; mesh.isPickable = false; new PhysicsAggregate(mesh, shape, { mass: 0 }, scene); };
  const still = (...meshes: AbstractMesh[]) => { for (const m of meshes) { m.isPickable = false; m.freezeWorldMatrix(); } };

  const stone = flat(scene, 'inn-stone', '#8a8178', .05), slab = flat(scene, 'inn-slab', '#a59a8c', .04), dark = flat(scene, 'inn-basin', '#3f4a4c');
  const iron = flat(scene, 'inn-iron', '#3d3532', .03), wood = flat(scene, 'inn-wood', '#6e4b2e', .05), log = flat(scene, 'inn-log', '#8a6440', .05);

  // The baths: a paved round, a dark basin, water that warms in colour, a stone rim the knight cannot cross.
  const baths = INN.baths.map((b, i) => {
    const p = at(b.x, b.z);
    const pave = CreateCylinder(`inn-pave-${i}`, { height: .05, diameter: INN.rimRadius * 2 + 1.6, tessellation: 32 }, scene);
    pave.position.set(p.x, floor + .025, p.z); pave.material = slab; receivers.push(pave);
    const basin = CreateCylinder(`inn-basin-${i}`, { height: .1, diameter: INN.bathRadius * 2, tessellation: 32 }, scene);
    basin.position.set(p.x, floor + .06, p.z); basin.material = dark;
    const waterMaterial = flat(scene, `inn-water-${i}`, '#4fa6b8', .35, .86);
    const water = CreateCylinder(`inn-water-${i}`, { height: .04, diameter: INN.bathRadius * 2 - .02, tessellation: 32 }, scene);
    water.position.set(p.x, floor + .4, p.z); water.material = waterMaterial; receivers.push(water);
    const rim = CreateTorus(`inn-rim-${i}`, { diameter: INN.rimRadius * 2 - .55, thickness: .55, tessellation: 32 }, scene);
    rim.position.set(p.x, floor + .28, p.z); rim.scaling.y = .95; rim.material = stone; casters.push(rim); receivers.push(rim);
    // Stones round the rim, so it reads as laid rock rather than a ring.
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2 + i, rock = CreateSphere(`inn-rock-${i}-${k}`, { diameter: .5 + (k % 3) * .08, segments: 5 }, scene);
      rock.position.set(p.x + Math.sin(a) * INN.rimRadius * .9, floor + .4, p.z + Math.cos(a) * INN.rimRadius * .9); rock.scaling.y = .7; rock.material = stone; casters.push(rock); still(rock);
    }
    const block = CreateCylinder(`inn-rim-solid-${i}`, { height: 1.3, diameter: INN.rimRadius * 2, tessellation: 16 }, scene);
    block.position.set(p.x, floor + .65, p.z); solid(block, PhysicsShapeType.CYLINDER);
    still(pave, basin, water, rim);
    return { p, waterMaterial };
  });

  // Each bath's stove, west of it: an iron box with a firebox mouth that glows as the fire is fed, and a chimney.
  // The Tripo stove (stone, iron, a fire mouth and logs) replaces the box, chimney and firewood once it loads;
  // the flame and halo stay, at its mouth, to show how hard the fire burns.
  const stoveStandIns: Mesh[] = [];
  const stoves = INN.baths.map((_, i) => {
    const s = stoveOf(i), p = at(s.x, s.z);
    const body = CreateBox(`inn-stove-${i}`, { width: .9, height: .95, depth: .9 }, scene); body.position.set(p.x, floor + .475, p.z); body.material = iron;
    const top = CreateBox(`inn-stove-top-${i}`, { width: 1.02, height: .08, depth: 1.02 }, scene); top.position.set(p.x, floor + .99, p.z); top.material = iron;
    const chimney = CreateCylinder(`inn-chimney-${i}`, { height: 1.5, diameter: .2, tessellation: 10 }, scene); chimney.position.set(p.x, floor + 1.75, p.z + .25); chimney.material = iron;
    const mouthMaterial = flat(scene, `inn-fire-${i}`, '#2a0c04', 0);
    const mouth = CreateBox(`inn-mouth-${i}`, { width: .52, height: .36, depth: .04 }, scene); mouth.position.set(p.x, floor + .4, p.z - .46); mouth.material = mouthMaterial;
    const flameMaterial = flat(scene, `inn-flame-${i}`, '#ff9a3a', 1, .85);
    const flame = CreateCylinder(`inn-flame-${i}`, { height: .5, diameterTop: 0, diameterBottom: .34, tessellation: 8 }, scene);
    flame.position.set(p.x, floor + .3, p.z - .5); flame.material = flameMaterial; flame.isPickable = false;
    const haloMaterial = flat(scene, `inn-halo-${i}`, '#ff8a2a', 1, .5); haloMaterial.disableLighting = true; haloMaterial.alphaMode = Constants.ALPHA_ADD; haloMaterial.disableDepthWrite = true;
    const halo = CreateDisc(`inn-halo-${i}`, { radius: .7, tessellation: 20 }, scene); halo.billboardMode = Mesh.BILLBOARDMODE_ALL; halo.position.set(p.x, floor + .42, p.z - .62); halo.material = haloMaterial; halo.isPickable = false;
    // Firewood stacked beside it.
    for (const [dz, h] of [[-.11, .08], [.11, .08], [0, .22]] as const) {
      const piece = CreateCylinder(`inn-firewood-${i}`, { height: .7, diameter: .16, tessellation: 7 }, scene);
      piece.rotation.x = Math.PI / 2; piece.position.set(p.x + .78, floor + h, p.z + dz); piece.material = log; casters.push(piece); still(piece); stoveStandIns.push(piece);
    }
    stoveStandIns.push(body, top, chimney, mouth);
    const block = CreateBox(`inn-stove-solid-${i}`, { width: .95, height: 1.3, depth: .95 }, scene); block.position.set(p.x, floor + .65, p.z); solid(block, PhysicsShapeType.BOX);
    casters.push(body, top, chimney); receivers.push(body, top); still(body, top, chimney, mouth);
    return { mouthMaterial, flame, halo, haloMaterial };
  });
  // Its mouth faces south (-Z), where the knight feeds it, as the box's did.
  dressWithProp(host, 'inn-stove', stoveStandIns, model => INN.baths.map((_, i) => {
    const s = stoveOf(i), p = at(s.x, s.z); return model.place(p.x, floor, p.z, 1.5, Math.PI);
  }));

  // The gate at the yard's east end: two posts, a beam and a little roof, and a noren of three panels, 湯 on the middle.
  const gate = at(INN.gate.x, INN.gate.z);
  for (const side of [-1, 1]) {
    const post = CreateCylinder('inn-gate-post', { height: 2.7, diameter: .24, tessellation: 10 }, scene);
    post.position.set(gate.x, floor + 1.35, gate.z + side * 1.3); post.material = wood; casters.push(post); still(post);
    const block = CreateCylinder('inn-gate-solid', { height: 2.7, diameter: .3, tessellation: 8 }, scene); block.position.copyFrom(post.position); solid(block, PhysicsShapeType.CYLINDER);
    const lantern = CreateSphere('inn-lantern', { diameter: .38, segments: 8 }, scene); lantern.scaling.y = 1.3;
    lantern.position.set(gate.x - .35, floor + 2.05, gate.z + side * 1.3); lantern.material = flat(scene, 'inn-lantern', '#ffb35a', .9); still(lantern);
  }
  const beam = CreateBox('inn-gate-beam', { width: .26, height: .24, depth: 3.2 }, scene); beam.position.set(gate.x, floor + 2.6, gate.z); beam.material = wood;
  const roof = CreateBox('inn-gate-roof', { width: 1.1, height: .1, depth: 3.6 }, scene); roof.position.set(gate.x, floor + 2.86, gate.z); roof.material = flat(scene, 'inn-roof', '#4a5560', .05);
  casters.push(beam, roof); still(beam, roof);
  const norenTexture = new DynamicTexture('inn-noren', { width: 256, height: 256 }, scene, true);
  {
    const ctx = norenTexture.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#23365a'; ctx.fillRect(0, 0, 256, 256); ctx.fillStyle = '#f4efe2'; ctx.fillRect(0, 226, 256, 10);
    // A plane shows its texture mirrored (see continentSignposts): draw mirrored so 湯 reads right.
    ctx.translate(256, 0); ctx.scale(-1, 1);
    ctx.font = `bold 150px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('湯', 128, 112);
    norenTexture.update();
  }
  const norenPlain = flat(scene, 'inn-noren-plain', '#23365a', .15), norenSign = new StandardMaterial('inn-noren-sign', scene);
  norenSign.diffuseTexture = norenTexture; norenSign.emissiveColor = new Color3(.2, .2, .2); norenSign.specularColor = Color3.Black();
  const norens = [-1, 0, 1].map(k => {
    const pivot = new TransformNode(`inn-noren-${k}`, scene); pivot.position.set(gate.x, floor + 2.48, gate.z + k * .84);
    for (const side of [-1, 1]) {
      const face = CreatePlane(`inn-noren-${k}-${side}`, { width: .8, height: 1.05 }, scene);
      face.parent = pivot; face.position.set(side * .01, -.525, 0); face.rotation.y = side * Math.PI / 2;
      face.material = k === 0 ? norenSign : norenPlain; face.isPickable = false;
    }
    return pivot;
  });

  // Steam over each bath: translucent puffs that rise, swell and fade, thicker the hotter the water.
  const steamMaterial = flat(scene, 'inn-steam', '#ffffff', .9, .5); steamMaterial.disableDepthWrite = true;
  const steam = baths.map((_, i) => Array.from({ length: 8 }, (_, k) => {
    const puff = CreateSphere(`inn-steam-${i}-${k}`, { diameter: .6, segments: 6 }, scene);
    puff.material = steamMaterial; puff.isPickable = false; puff.setEnabled(false);
    return { puff, age: k * .35, life: 2.6, dx: 0, dz: 0, drift: 0 };
  }));

  // Signs: each bath's warmth above it; each guest's wish above its head.
  const bathSigns = baths.map((b, i) => { const sign = createSign(host, `inn-bath-sign-${i}`, 1.3, .62, [256, 122]); sign.mesh.position.set(b.p.x, floor + 2.7, b.p.z); return sign; });
  // A ring on the ground round whatever the button would use now: gold when it can, grey when it cannot.
  const ringMaterial = flat(scene, 'inn-ring', '#ffd36a', .9, .8); ringMaterial.disableLighting = true;
  const ring = CreateTorus('inn-ring', { diameter: 1, thickness: .035, tessellation: 48 }, scene); ring.material = ringMaterial; ring.isPickable = false; ring.setEnabled(false);

  const controls = createGameControls(['互動', '—'], { pad: false });
  scene.onDisposeObservable.add(() => controls.dispose());
  let game: InnState = createInn(1), session: TownGameSession | null = null, playing = false, held = false, carry = 0, finished = false, lastHud = '', seconds = 0, pendingAct = false;

  // Townsfolk for the guests, kept and reused: a figure for each guest on the ground, hidden when it leaves.
  interface GuestView { figure: FolkFigure | null; model: number; sign: ReturnType<typeof createSign>; stride: number }
  const views = new Map<number, GuestView>(), spare: GuestView[] = [];
  let made = 0;
  const viewFor = (g: Guest): GuestView => {
    let view = views.get(g.id);
    if (view) return view;
    const models = host.folkModels, model = models.length ? g.look % models.length : -1;
    const reuse = spare.findIndex(v => v.model === model);
    view = reuse >= 0 ? spare.splice(reuse, 1)[0] : { figure: model >= 0 ? createFolkFigure(scene, models[model], `inn-guest-${made}`) : null, model, sign: createSign(host, `inn-guest-sign-${made}`, .95, .56, [192, 112]), stride: 0 };
    made++;
    views.set(g.id, view); view.figure?.show(true); view.sign.mesh.setEnabled(true);
    return view;
  };
  const release = (id: number) => {
    const view = views.get(id);
    if (!view) return;
    views.delete(id); view.figure?.show(false); view.sign.mesh.setEnabled(false); spare.push(view);
  };

  const pose = (dt: number) => {
    const player = host.playerPosition(), you = { x: player.x - INN_YARD.x, z: player.z - INN_YARD.z };
    const lead = follower(game);
    // Baths: the water's colour, the steam, and the sign, judged for the guest in it or the one being led.
    game.baths.forEach((bath, i) => {
      const t = Math.min(1, Math.max(0, (bath.temp - 32) / 16)), colour = Color3.Lerp(COOL, HOT, t);
      baths[i].waterMaterial.diffuseColor = colour; baths[i].waterMaterial.emissiveColor = colour.scale(.38);
      const guest = bath.guest !== null ? game.guests.find(g => g.id === bath.guest) : lead ?? undefined;
      const state = !guest ? 'none' : suits(bath.temp, guest.want) ? 'good' : 'bad';
      bathSigns[i].draw(`${bath.temp.toFixed(1)}|${state}`, (ctx, w, h) => {
        panel(ctx, w, h, SIGN[state]); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `bold 60px ${FONT}`; ctx.fillText(`${bath.temp.toFixed(1)}°C`, TEXT_X(w), h / 2 + 4);
      });
      const strength = Math.min(1, Math.max(.12, (bath.temp - 33) / 12)), p = baths[i].p;
      for (const s of steam[i]) {
        s.age += dt;
        if (s.age >= s.life) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * INN.bathRadius * .8; s.age = 0; s.life = 1.8 + Math.random() * 1.4; s.dx = Math.sin(a) * r; s.dz = Math.cos(a) * r; s.drift = (Math.random() - .5) * .5; }
        const k = s.age / s.life;
        s.puff.position.set(p.x + s.dx + s.drift * s.age, floor + .45 + s.age * .6, p.z + s.dz + s.drift * s.age * .5);
        s.puff.scaling.setAll(.5 + k * 1.5); s.puff.visibility = strength * Math.sin(Math.PI * k) * .5;
      }
      const fire = bath.fire, glow = (.12 + .88 * fire) * (.85 + .15 * Math.sin(seconds * 17 + i * 2));
      stoves[i].mouthMaterial.emissiveColor.set(1 * glow, .42 * glow, .1 * glow);
      stoves[i].flame.scaling.set(.6 + .5 * fire, .3 + 1.4 * fire + .1 * Math.sin(seconds * 23 + i), .6 + .5 * fire);
      stoves[i].halo.visibility = .15 + fire * .85; stoves[i].halo.scaling.setAll(.6 + fire * .8);
    });
    // Guests: walking, standing in the queue, or sitting in the water up to the shoulders.
    for (const id of [...views.keys()]) if (!game.guests.some(g => g.id === id)) release(id);
    for (const g of game.guests) {
      const view = viewFor(g), p = at(g.x, g.z), f = view.figure, height = f?.height ?? 1.7;
      const bath = g.bath !== null ? INN.baths[g.bath] : null, d = bath ? Math.hypot(g.x - bath.x, g.z - bath.z) : 9;
      const soaking = g.phase === 'soaking';
      // Stepping over the rim and down into the water.
      const lift = g.phase === 'entering' ? Math.max(0, 1 - Math.abs(d - 1.7) / .45) * .3 - (d < 1.7 ? .25 * (1 - d / 1.7) : 0) : 0;
      if (f) {
        const scale = .94 + (g.look % 4) * .03;
        if (soaking) { f.place(p.x, floor - .12, p.z, Math.PI, scale); f.sit(); }
        else {
          f.place(p.x, floor + lift, p.z, g.yaw, scale);
          if (g.moving) { view.stride += dt * (g.phase === 'following' ? 9 : 6.5); f.walk(view.stride, g.huff ? 1.3 : 1); } else f.stand();
          if (g.huff) f.bend('Spine01', .25);
        }
      }
      const top = soaking ? floor + 1.55 : floor + lift + height + .45;
      view.sign.mesh.position.set(p.x, top, p.z);
      const wish = WANTS[g.want].name, mood = soaking || g.phase === 'entering' ? (suits(game.baths[g.bath!].temp, g.want) ? 'good' : 'bad') : g.phase === 'queue' ? 'wait' : g.phase === 'following' ? 'none' : g.huff ? 'bad' : 'good';
      const bar = g.phase === 'queue' ? 1 - g.waited / INN.patience : soaking ? g.soaked / INN.soak : -1, quantised = Math.round(bar * 20);
      view.sign.draw(`${wish}|${mood}|${quantised}|${g.phase}`, (ctx, w, h) => {
        panel(ctx, w, h, SIGN[mood]); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const text = g.phase === 'leaving' ? (g.huff ? '哼！' : '舒服～') : wish;
        ctx.font = `bold ${text.length > 1 ? 50 : 60}px ${FONT}`; ctx.fillText(text, TEXT_X(w), bar >= 0 ? h / 2 - 8 : h / 2 + 2);
        if (bar >= 0) {
          const left = w * EDGE + 18, span = w - left - 20;
          ctx.fillStyle = '#d5e2f7'; ctx.fillRect(left, h - 30, span, 12);
          ctx.fillStyle = g.phase === 'queue' && g.waited >= INN.patience - INN.warnAt ? '#e0446a' : '#326bff'; ctx.fillRect(left, h - 30, span * Math.max(0, Math.min(1, quantised / 20)), 12);
        }
      });
    }
    // The noren sways, and parts as the knight walks through.
    const near = Math.max(0, 1 - Math.hypot(you.x - INN.gate.x, you.z - INN.gate.z) / 1.6);
    norens.forEach((n, k) => { n.rotation.z = Math.sin(seconds * 1.4 + k * .9) * .05 + near * .5 * Math.sin(seconds * 6 + k); });
    // The ring under what the button would use.
    const target = game.over ? null : innTarget(game, you.x, you.z);
    ring.setEnabled(!!target);
    if (target) {
      const station = target.station, spot = station.kind === 'gate' ? INN.gate : station.kind === 'bath' ? INN.baths[station.index] : stoveOf(station.index);
      const size = station.kind === 'bath' ? INN.rimRadius * 2 + .5 : station.kind === 'gate' ? 1.8 : 1.6, w = at(spot.x, spot.z);
      ring.position.set(w.x, floor + .08, w.z); ring.scaling.set(size, 1, size);
      if (target.refusal === null) ringMaterial.emissiveColor.set(1, .83, .42); else ringMaterial.emissiveColor.set(.55, .58, .62);
    }
  };

  const sizeSigns = () => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye) return;
    for (const { mesh } of [...bathSigns, ...[...views.values()].map(v => v.sign)]) mesh.scaling.setAll(signScale(Vector3.Distance(eye, mesh.position)));
  };

  const showPlay = (on: boolean) => {
    for (const s of bathSigns) s.mesh.setEnabled(on);
    for (const puffs of steam) for (const s of puffs) s.puff.setEnabled(on);
    if (!on) { ring.setEnabled(false); for (const id of [...views.keys()]) release(id); }
  };
  const report = () => {
    if (!session) return;
    const hud = innHud(game), key = JSON.stringify(hud);
    if (key !== lastHud) { lastHud = key; session.hud(hud); }
    const result = innResult(game);
    if (result && !finished) { finished = true; session.finish(result); if (result.grade !== 'C') host.playCue('stage.goal'); }
  };
  const inside = at(INN.gate.x + 1.6, INN.gate.z);

  return {
    id: 'hot-spring-inn', casters, receivers, view: null,
    // Just inside the gate, facing out to the queue.
    startAt: { point: { x: inside.x, y: floor + CAPSULE_HALF + .1, z: inside.z }, facing: { x: -1, z: 0 } },
    centre: { x: INN_YARD.x, y: floor, z: INN_YARD.z },
    get playing() { return playing; },
    start(next) {
      session = next; game = createInn(Date.now()); playing = true; held = false; pendingAct = false; finished = false; carry = 0; lastHud = '';
      for (const id of [...views.keys()]) release(id);
      controls.setEnabled(true); showPlay(true); pose(0); sizeSigns(); report();
    },
    stop() { playing = false; session = null; controls.setEnabled(false); showPlay(false); },
    suspend(on) { held = on; controls.setEnabled(playing && !on); },
    update(dt) {
      if (!playing) return;
      seconds += dt;
      // The steam and the fire keep moving while paused only if time does; nothing steps while held.
      if (held) return;
      carry += dt;
      pendingAct ||= controls.pressed('act');
      const player = host.playerPosition(), x = player.x - INN_YARD.x, z = player.z - INN_YARD.z;
      for (let steps = 0; carry >= FRAME && steps < 6; steps++) {
        carry -= FRAME;
        stepInn(game, { x, z, act: pendingAct }, FRAME); pendingAct = false;
        for (const event of game.events) host.playCue(SOUNDS[event]);
      }
      if (carry > FRAME) carry = 0;
      pose(dt); sizeSigns(); report();
    },
  };
}
