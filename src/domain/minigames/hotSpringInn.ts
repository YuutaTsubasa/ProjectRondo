import { clamp, gradeOf, rng, type MinigameResult } from './minigame';

/**
 * 溫泉旅館: three stone baths in the square south of 溫泉鄉's bathhouse cool as the day goes on. Guests queue at
 * the gate, each wanting the water a certain warmth; the knight, on foot, leads one at a time to a bath and
 * keeps its stove fed so the water stays how the guest likes it. Content guests tip; guests kept waiting at the
 * gate too long go off.
 *
 * Arena units are metres, the axes the world's (x is west, z north), measured from the arena's middle. One
 * button does the nearest thing in reach: at the gate a waiting guest follows, at an empty bath the follower
 * gets in, at a stove the fire is stoked.
 */
export const INN = {
  seconds: 90, cooling: .3, guestCooling: 1.3, stoke: 3.5, stokeCooldown: .5, startTemps: [37, 40, 43] as const, minTemp: 32, maxTemp: 50,
  soak: 10, happyAfter: 5.5, patience: 24, warnAt: 6, arrival: [4, 6.5] as const, queue: 5, closing: 8,
  /** How far past a thing's edge the knight may stand and still use it. */
  reach: 1.4,
  /** Guests walk at this; one following keeps this far behind the knight and hurries to keep up. */
  walk: 1.6, follow: 1.4, followSpeed: 7.5,
  gate: { x: -14, z: 1, radius: .6 }, queueStep: 1.1, queueFirst: 1.6, exit: { x: -26, z: 1.5 },
  baths: [{ x: -8, z: 0 }, { x: 0, z: -.5 }, { x: 8, z: 0 }] as const, bathRadius: 1.5, rimRadius: 1.95,
  /** Each bath's stove stands this far west of it. */
  stoveOffset: 2.6, stoveRadius: .45,
  /** Guests leaving a bath walk north of the baths to the gate, then out. */
  pathZ: 2.9,
} as const;
/** What a guest asks for: its name on the sign and the range in °C. */
export const WANTS = [
  { name: '微溫', low: 35, high: 38.5 },
  { name: '溫', low: 38, high: 41.5 },
  { name: '熱', low: 41, high: 44.5 },
] as const;

export type GuestPhase = 'queue' | 'following' | 'entering' | 'soaking' | 'leaving';
export interface Guest {
  readonly id: number; readonly want: number; readonly look: number;
  phase: GuestPhase; x: number; z: number; yaw: number; moving: boolean;
  waited: number; warned: boolean; bath: number | null; soaked: number; content: number;
  /** For a guest leaving: the points still to walk, and whether it left in a huff. */
  path: { x: number; z: number }[]; huff: boolean;
}
export interface Bath { temp: number; cooldown: number; guest: number | null; /** 0..1, flares on a stoke and dies down. */ fire: number }
export type InnEvent = 'arrive' | 'follow' | 'seat' | 'stoke' | 'tip' | 'plain' | 'lost' | 'deny' | 'close';
export type InnStation = { kind: 'gate' } | { kind: 'bath' | 'stove'; index: number };
export interface InnInput { readonly x: number; readonly z: number; readonly act: boolean }
export interface InnState {
  time: number; over: boolean;
  baths: Bath[]; guests: Guest[]; nextId: number; nextArrival: number;
  coins: number; served: number; happy: number; lost: number;
  /** A short line for the middle of the screen, and how long it has shown. */
  call: { text: string; age: number } | null;
  events: InnEvent[];
  random: () => number;
}

export const stoveOf = (i: number) => ({ x: INN.baths[i].x + INN.stoveOffset, z: INN.baths[i].z });
export const queueSlot = (i: number) => ({ x: INN.gate.x - INN.queueFirst - i * INN.queueStep, z: INN.gate.z });
export const suits = (temp: number, want: number) => temp >= WANTS[want].low && temp <= WANTS[want].high;
const queued = (s: InnState) => s.guests.filter(g => g.phase === 'queue');
export const follower = (s: InnState) => s.guests.find(g => g.phase === 'following') ?? null;
/** The guest at the front of the queue, once it stands at the gate. */
export function frontGuest(s: InnState): Guest | null {
  const g = queued(s)[0], slot = queueSlot(0);
  return g && Math.hypot(g.x - slot.x, g.z - slot.z) < .4 ? g : null;
}

/** Every station within reach of (x, z), nearest first, with how far past its edge the point is. */
export function stationsNear(x: number, z: number): { station: InnStation; gap: number }[] {
  const near: { station: InnStation; gap: number }[] = [];
  const gate = Math.hypot(x - INN.gate.x, z - INN.gate.z) - INN.gate.radius;
  if (gate <= INN.reach) near.push({ station: { kind: 'gate' }, gap: gate });
  INN.baths.forEach((b, index) => {
    const bath = Math.hypot(x - b.x, z - b.z) - INN.rimRadius, stove = stoveOf(index), fire = Math.hypot(x - stove.x, z - stove.z) - INN.stoveRadius;
    if (bath <= INN.reach) near.push({ station: { kind: 'bath', index }, gap: bath });
    if (fire <= INN.reach) near.push({ station: { kind: 'stove', index }, gap: fire });
  });
  return near.sort((a, b) => a.gap - b.gap);
}

/** Why a station cannot be used now, or null when it can. */
function refusal(s: InnState, station: InnStation): string | null {
  if (station.kind === 'gate') return follower(s) ? '一次只能帶一位客人' : frontGuest(s) ? null : '門口沒有客人在等';
  const bath = s.baths[station.index];
  if (station.kind === 'bath') return bath.guest !== null ? '這池已經有客人了' : follower(s) ? null : '先到門口帶客人來';
  if (bath.temp >= INN.maxTemp) return '已經燒到最熱了';
  return bath.cooldown > 0 ? '' : null;
}
/** What pressing the button at (x, z) would do: the nearest station in reach that can be used, else the nearest. */
export function innTarget(s: InnState, x: number, z: number): { station: InnStation; refusal: string | null } | null {
  const near = stationsNear(x, z);
  if (!near.length) return null;
  const usable = near.find(n => refusal(s, n.station) === null);
  return usable ? { station: usable.station, refusal: null } : { station: near[0].station, refusal: refusal(s, near[0].station) };
}

const say = (s: InnState, text: string) => { s.call = { text, age: 0 }; };
function spawn(s: InnState, at: { x: number; z: number }): Guest {
  const g: Guest = { id: s.nextId++, want: Math.floor(s.random() * WANTS.length), look: Math.floor(s.random() * 8), phase: 'queue', x: at.x, z: at.z, yaw: Math.PI / 2, moving: false, waited: 0, warned: false, bath: null, soaked: 0, content: 0, path: [], huff: false };
  s.guests.push(g);
  return g;
}
/** Walks a guest towards a point at `speed`; true once there. */
function walkTo(g: Guest, x: number, z: number, speed: number, dt: number, stopShort = 0): boolean {
  const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz) - stopShort;
  if (d <= 1e-3) return true;
  const step = Math.min(d, speed * dt);
  g.x += dx / (d + stopShort) * step; g.z += dz / (d + stopShort) * step; g.yaw = Math.atan2(dx, dz); g.moving = true;
  return step >= d - 1e-3;
}
function leave(g: Guest, huff: boolean): void {
  g.phase = 'leaving'; g.huff = huff; g.bath = null;
  const out = { x: INN.exit.x, z: INN.exit.z };
  // From a bath: north of the baths, through the gate, out; from the queue, straight out.
  g.path = huff ? [out] : [{ x: g.x, z: INN.pathZ }, { x: INN.gate.x + 1.4, z: INN.gate.z }, { x: INN.gate.x - 1, z: INN.gate.z }, out];
}

function act(s: InnState, x: number, z: number): void {
  const target = innTarget(s, x, z);
  if (!target) return;
  if (target.refusal !== null) { if (target.refusal) { say(s, target.refusal); s.events.push('deny'); } return; }
  const { station } = target;
  if (station.kind === 'gate') {
    const g = frontGuest(s)!;
    g.phase = 'following'; s.events.push('follow'); say(s, `客人想泡「${WANTS[g.want].name}」的湯`);
  } else if (station.kind === 'bath') {
    const g = follower(s)!, bath = s.baths[station.index];
    g.phase = 'entering'; g.bath = station.index; bath.guest = g.id; s.events.push('seat');
    say(s, suits(bath.temp, g.want) ? '請慢慢泡' : bath.temp < WANTS[g.want].low ? '水太涼了，快加柴！' : '水太燙了，等它涼一點');
  } else {
    const bath = s.baths[station.index];
    bath.temp = clamp(bath.temp + INN.stoke, INN.minTemp, INN.maxTemp); bath.cooldown = INN.stokeCooldown; bath.fire = 1;
    s.events.push('stoke');
  }
}

export function createInn(seed: number): InnState {
  const s: InnState = { time: INN.seconds, over: false, baths: INN.startTemps.map(temp => ({ temp, cooldown: 0, guest: null, fire: 0 })), guests: [], nextId: 0, nextArrival: 2, coins: 0, served: 0, happy: 0, lost: 0, call: null, events: [], random: rng(seed) };
  spawn(s, queueSlot(0)); spawn(s, queueSlot(1));
  return s;
}

export function stepInn(s: InnState, input: InnInput, dt: number): InnState {
  s.events = [];
  if (s.call) { s.call.age += dt; if (s.call.age > 1.8) s.call = null; }
  if (s.over) return s;
  s.time = Math.max(0, s.time - dt);
  if (input.act) act(s, input.x, input.z);
  for (const b of s.baths) {
    b.cooldown = Math.max(0, b.cooldown - dt); b.fire = Math.max(0, b.fire - dt * .45);
    const g = b.guest !== null ? s.guests.find(q => q.id === b.guest) : undefined;
    b.temp = clamp(b.temp - INN.cooling * dt * (g?.phase === 'soaking' ? INN.guestCooling : 1), INN.minTemp, INN.maxTemp);
    if (g?.phase !== 'soaking') continue;
    g.soaked += dt;
    if (suits(b.temp, g.want)) g.content += dt;
    if (g.soaked >= INN.soak) {
      const happy = g.content >= INN.happyAfter, coins = happy ? 12 + Math.round(g.content * 3) : 3;
      s.coins += coins; s.served++; if (happy) s.happy++;
      s.events.push(happy ? 'tip' : 'plain'); say(s, happy ? `+${coins} 枚　客人很滿意！` : `+${coins} 枚　客人覺得普通`);
      b.guest = null; leave(g, false);
    }
  }
  // The queue shuffles up to the gate; the patience of those standing in it runs out.
  queued(s).forEach((g, i) => {
    const slot = queueSlot(i);
    g.moving = false; walkTo(g, slot.x, slot.z, INN.walk, dt);
    if (!g.moving) g.yaw = Math.PI / 2;
    g.waited += dt;
    if (!g.warned && g.waited >= INN.patience - INN.warnAt) { g.warned = true; if (!s.call) say(s, '門口的客人快等不及了'); }
    if (g.waited >= INN.patience) { s.lost++; leave(g, true); s.events.push('lost'); say(s, '客人等不及，走掉了…'); }
  });
  for (const g of s.guests) {
    if (g.phase === 'queue') continue;
    g.moving = false;
    if (g.phase === 'following') {
      const d = Math.hypot(input.x - g.x, input.z - g.z);
      if (d > INN.follow) walkTo(g, input.x, input.z, Math.min(INN.followSpeed, INN.walk + (d - INN.follow) * 4), dt, INN.follow);
    } else if (g.phase === 'entering') {
      const b = INN.baths[g.bath!];
      if (walkTo(g, b.x, b.z, INN.walk, dt)) { g.phase = 'soaking'; g.moving = false; }
    } else if (g.phase === 'leaving') {
      const next = g.path[0];
      if (next && walkTo(g, next.x, next.z, INN.walk * (g.huff ? 1.3 : 1), dt)) g.path.shift();
    }
  }
  s.guests = s.guests.filter(g => g.phase !== 'leaving' || g.path.length);
  s.nextArrival -= dt;
  if (s.nextArrival <= 0) {
    if (s.time > INN.closing && queued(s).length < INN.queue) { spawn(s, INN.exit); s.events.push('arrive'); }
    s.nextArrival = INN.arrival[0] + s.random() * (INN.arrival[1] - INN.arrival[0]);
  }
  if (s.time <= 0) { s.over = true; s.events.push('close'); say(s, '打烊！'); }
  return s;
}

export function innHud(s: InnState): { score: string; status: string; call?: string } {
  const g = follower(s), status = s.over ? '打烊' : `剩 ${Math.ceil(s.time)} 秒${g ? `　帶著：${WANTS[g.want].name}` : ''}`;
  return { score: `${s.coins} 枚`, status, call: s.call?.text };
}

export function innResult(s: InnState): MinigameResult | null {
  if (!s.over) return null;
  return { score: s.coins, grade: gradeOf(s.coins, 280, 190, 100), line: `接待 ${s.served} 位，${s.happy} 位滿意${s.lost ? `，${s.lost} 位等不及離開` : ''}` };
}
