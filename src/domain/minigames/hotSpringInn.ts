import { clamp, gradeOf, rng, type MinigameRules } from './minigame';

/**
 * 溫泉旅館: three baths cool as the day goes on. Guests queue at the door, each wanting the water a certain
 * warmth; seat them in a bath and stoke its fire to keep it how they like it. Happy guests tip.
 */
export const INN = {
  seconds: 90, baths: 3, cooling: .7, stoke: 5, stokeCooldown: .8, startTemp: 40, minTemp: 30, maxTemp: 50,
  soak: 9, patience: 16, arrival: [2.2, 4.2] as const, queue: 5, happyAfter: 5,
} as const;
/** What a guest asks for: its name on the board and the range in °C. */
export const WANTS = [
  { name: '微溫', low: 35, high: 38.5 },
  { name: '溫', low: 38, high: 41.5 },
  { name: '熱', low: 41, high: 44.5 },
] as const;
export interface Guest { want: number; waited: number; look: number }
export interface Bath { temp: number; cooldown: number; guest: (Guest & { soaked: number; content: number }) | null }
export interface InnState {
  time: number; selected: number; baths: Bath[]; queue: Guest[]; nextArrival: number;
  coins: number; served: number; happy: number; lost: number; over: boolean;
  /** Whether left or right, and the stoke key, were held last step: each moves or stokes once per press. */
  held: boolean; stoking: boolean;
  /** Brief notes over the baths: coins earned or a guest gone off. */
  notes: { bath: number; text: string; age: number }[];
  random: () => number;
}

const guest = (s: InnState): Guest => ({ want: Math.floor(s.random() * WANTS.length), waited: 0, look: Math.floor(s.random() * 4) });
const inRange = (temp: number, want: number) => temp >= WANTS[want].low && temp <= WANTS[want].high;

export const hotSpringInn: MinigameRules<InnState> = {
  create(seed) {
    const s: InnState = { time: INN.seconds, selected: 1, baths: [], queue: [], nextArrival: 1, coins: 0, served: 0, happy: 0, lost: 0, over: false, held: false, stoking: false, notes: [], random: rng(seed) };
    s.baths = Array.from({ length: INN.baths }, (_, i) => ({ temp: INN.startTemp - 2 + i * 2, cooldown: 0, guest: null }));
    s.queue.push(guest(s), guest(s));
    return s;
  },
  step(s, input, dt) {
    if (s.over) return s;
    s.time = Math.max(0, s.time - dt);
    if (input.pointer?.pressed) {
      const bath = Math.floor((input.pointer.x - 140) / 160);
      if (bath >= 0 && bath < INN.baths) { if (s.selected === bath) seat(s); s.selected = bath; }
    }
    if (input.actionPressed && !input.pointer?.pressed) seat(s);
    // Left and right move between baths one press at a time: the input gives held keys, so a press is a fresh hold.
    if (input.left && !s.held) { s.selected = Math.max(0, s.selected - 1); }
    if (input.right && !s.held) { s.selected = Math.min(INN.baths - 1, s.selected + 1); }
    s.held = input.left || input.right;
    if (input.altPressed || input.up && !s.stoking) stoke(s, s.selected);
    s.stoking = input.up;
    for (const [i, b] of s.baths.entries()) {
      b.cooldown = Math.max(0, b.cooldown - dt);
      b.temp = clamp(b.temp - INN.cooling * dt * (b.guest ? 1.3 : 1), INN.minTemp, INN.maxTemp);
      const g = b.guest;
      if (!g) continue;
      g.soaked += dt;
      if (inRange(b.temp, g.want)) g.content += dt;
      if (g.soaked >= INN.soak) {
        const happy = g.content >= INN.happyAfter, coins = happy ? 12 + Math.round(g.content * 3) : 3;
        s.coins += coins; s.served++; if (happy) s.happy++;
        s.notes.push({ bath: i, text: happy ? `+${coins} 滿意` : `+${coins}`, age: 0 });
        b.guest = null;
      }
    }
    for (const q of s.queue) q.waited += dt;
    const gone = s.queue.filter(q => q.waited >= INN.patience).length;
    if (gone) { s.lost += gone; s.queue = s.queue.filter(q => q.waited < INN.patience); s.notes.push({ bath: -1, text: '客人等不及離開了', age: 0 }); }
    s.nextArrival -= dt;
    if (s.nextArrival <= 0 && s.time > 6) {
      if (s.queue.length < INN.queue) s.queue.push(guest(s));
      s.nextArrival = INN.arrival[0] + s.random() * (INN.arrival[1] - INN.arrival[0]);
    }
    for (const n of s.notes) n.age += dt;
    s.notes = s.notes.filter(n => n.age < 1.6);
    if (s.time <= 0) s.over = true;
    return s;
  },
  hud: s => ({ score: `${s.coins} 枚`, status: s.over ? '打烊' : `剩 ${Math.ceil(s.time)} 秒` }),
  result(s) {
    if (!s.over) return null;
    return { score: s.coins, grade: gradeOf(s.coins, 380, 260, 140), line: `接待 ${s.served} 位，${s.happy} 位滿意${s.lost ? `，${s.lost} 位等不及離開` : ''}` };
  },
};


function seat(s: InnState): void {
  const bath = s.baths[s.selected];
  if (bath.guest || !s.queue.length) return;
  bath.guest = { ...s.queue.shift()!, soaked: 0, content: 0 };
}
function stoke(s: InnState, i: number): void {
  const bath = s.baths[i];
  if (bath.cooldown > 0) return;
  bath.temp = clamp(bath.temp + INN.stoke, INN.minTemp, INN.maxTemp); bath.cooldown = INN.stokeCooldown;
}
