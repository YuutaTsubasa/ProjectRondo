import { BOARD, type MinigameId } from '../../domain/minigames/minigame';
import { TENNIS, type TennisState } from '../../domain/minigames/fairyTennis';
import { INN, WANTS, type InnState } from '../../domain/minigames/hotSpringInn';
import { SNOW, type SnowState } from '../../domain/minigames/snowballFight';
import { BIKE, type BikeState } from '../../domain/minigames/desertBike';

type Ctx = CanvasRenderingContext2D;
const circle = (c: Ctx, x: number, y: number, r: number, fill: string) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); };
const text = (c: Ctx, value: string, x: number, y: number, size: number, fill: string, align: CanvasTextAlign = 'center') => { c.font = `700 ${size}px system-ui, sans-serif`; c.textAlign = align; c.fillStyle = fill; c.fillText(value, x, y); };

function tennis(c: Ctx, s: TennisState): void {
  const g = c.createLinearGradient(0, 0, 0, BOARD.height); g.addColorStop(0, '#2f6b3a'); g.addColorStop(1, '#3f8a44'); c.fillStyle = g; c.fillRect(0, 0, BOARD.width, BOARD.height);
  c.strokeStyle = '#f4f0d8'; c.lineWidth = 3; c.strokeRect(TENNIS.court[0], 14, TENNIS.court[1] - TENNIS.court[0], BOARD.height - 28);
  c.beginPath(); c.moveTo(TENNIS.court[0] - 10, BOARD.height / 2); c.lineTo(TENNIS.court[1] + 10, BOARD.height / 2); c.lineWidth = 5; c.strokeStyle = '#ffffffcc'; c.stroke();
  // Glowing mushrooms round the court.
  for (let i = 0; i < 8; i++) { const x = i % 2 ? 26 : BOARD.width - 26, y = 40 + i * 40; circle(c, x, y, 9, '#7fd8f0'); circle(c, x, y, 16, '#7fd8f022'); }
  // The fairy, wings beating.
  const f = s.fairy, wing = 10 + Math.sin(performance.now() / 60) * 4;
  c.fillStyle = '#e8f7ffcc'; c.beginPath(); c.ellipse(f.x - 12, TENNIS.fairyY - 4, wing, 6, -.5, 0, Math.PI * 2); c.ellipse(f.x + 12, TENNIS.fairyY - 4, wing, 6, .5, 0, Math.PI * 2); c.fill();
  circle(c, f.x, TENNIS.fairyY, 9, '#ffb6e1'); circle(c, f.x, TENNIS.fairyY - 12, 6, '#ffe0c0');
  racket(c, f.x + 14, TENNIS.fairyY + 6, f.swing, false);
  // The knight.
  const y = s.you; circle(c, y.x, y.y, 13, '#dfe7f2'); circle(c, y.x, y.y - 18, 8, '#f5efe6'); c.fillStyle = '#e9ecf2'; c.fillRect(y.x - 7, y.y - 30, 14, 6);
  racket(c, y.x + 16, y.y - 10, y.swing, true);
  c.strokeStyle = '#ffffff33'; c.lineWidth = 1; c.beginPath(); c.arc(y.x, y.y - 12, TENNIS.reach, 0, Math.PI * 2); c.stroke();
  // The ball and its shadow.
  circle(c, s.ball.x + 4, s.ball.y + 6, 6, '#00000033'); circle(c, s.ball.x, s.ball.y, 7, '#e8ff5a');
}
function racket(c: Ctx, x: number, y: number, swing: number, up: boolean): void {
  c.save(); c.translate(x, y); c.rotate((swing > 0 ? -1.2 : .3) * (up ? 1 : -1));
  c.strokeStyle = '#8a5a2b'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, up ? -14 : 14); c.stroke();
  c.strokeStyle = '#f2c64a'; c.beginPath(); c.ellipse(0, up ? -22 : 22, 7, 9, 0, 0, Math.PI * 2); c.stroke(); c.restore();
}

function inn(c: Ctx, s: InnState): void {
  c.fillStyle = '#3b2a22'; c.fillRect(0, 0, BOARD.width, BOARD.height);
  c.fillStyle = '#5a3d2c'; for (let x = 0; x < BOARD.width; x += 40) c.fillRect(x, 0, 38, BOARD.height);
  // The queue at the door.
  text(c, '排隊', 64, 34, 16, '#f8e3a4');
  s.queue.forEach((g, i) => {
    const y = 70 + i * 54, left = 1 - g.waited / INN.patience;
    circle(c, 46, y, 16, ['#f0c9a0', '#d9a47a', '#f3d6b8', '#c48a62'][g.look]); text(c, WANTS[g.want].name, 92, y + 6, 17, '#fffdf4');
    c.fillStyle = left > .35 ? '#7fd07a' : '#ff8a6a'; c.fillRect(24, y + 20, 92 * left, 4);
  });
  for (const [i, b] of s.baths.entries()) {
    const x = 140 + i * 160, sel = i === s.selected;
    c.fillStyle = sel ? '#f2c64a' : '#7d746b'; c.fillRect(x + 6, 110, 148, 170);
    const hot = (b.temp - INN.minTemp) / (INN.maxTemp - INN.minTemp);
    c.fillStyle = `rgb(${Math.round(110 + hot * 120)},${Math.round(200 - hot * 60)},${Math.round(210 - hot * 90)})`; c.fillRect(x + 14, 118, 132, 154);
    for (let k = 0; k < 3; k++) { const t = (performance.now() / 900 + k / 3 + i) % 1; c.fillStyle = `rgba(255,255,255,${(1 - t) * .45 * hot})`; c.beginPath(); c.ellipse(x + 40 + k * 40, 110 - t * 50, 12, 18, 0, 0, Math.PI * 2); c.fill(); }
    text(c, `${b.temp.toFixed(1)}°C`, x + 80, 300, 20, '#fffdf4');
    // The thermometer marks for each wish.
    WANTS.forEach((w, k) => { const lo = 118 + 154 * (1 - (w.low - INN.minTemp) / (INN.maxTemp - INN.minTemp)), hi = 118 + 154 * (1 - (w.high - INN.minTemp) / (INN.maxTemp - INN.minTemp)); c.fillStyle = ['#9fd0f2', '#f2c64a', '#ff8a6a'][k]; c.fillRect(x + 148 + k * 3, hi, 3, lo - hi); });
    const level = 118 + 154 * (1 - hot); c.fillStyle = '#fff'; c.fillRect(x + 140, level - 1, 18, 3);
    if (b.guest) {
      const g = b.guest, ok = b.temp >= WANTS[g.want].low && b.temp <= WANTS[g.want].high;
      circle(c, x + 80, 190, 22, ['#f0c9a0', '#d9a47a', '#f3d6b8', '#c48a62'][g.look]); text(c, ok ? '♨' : b.temp > WANTS[g.want].high ? '燙!' : '冷…', x + 80, 160, 18, ok ? '#fff2a8' : '#ffb4a3');
      text(c, WANTS[g.want].name, x + 80, 236, 15, '#173d74');
      c.fillStyle = '#173d74aa'; c.fillRect(x + 20, 252, 120 * (1 - g.soaked / INN.soak), 6);
    } else text(c, '空', x + 80, 200, 26, '#ffffff88');
    if (b.cooldown > 0) text(c, '🔥', x + 80, 336, 20, '#ff8a3a');
  }
  for (const n of s.notes) text(c, n.text, n.bath < 0 ? 320 : 220 + n.bath * 160, 96 - n.age * 30, 18, n.bath < 0 ? '#ffb4a3' : '#fff2a8');
}

function snow(c: Ctx, s: SnowState): void {
  const g = c.createLinearGradient(0, 0, 0, BOARD.height); g.addColorStop(0, '#bfe0f7'); g.addColorStop(.5, '#e9f4fb'); g.addColorStop(1, '#ffffff'); c.fillStyle = g; c.fillRect(0, 0, BOARD.width, BOARD.height);
  for (const [i, x] of SNOW.walls.entries()) {
    const kid = s.kids.find(k => k.wall === i);
    if (kid) {
      const rise = kid.hit !== null ? Math.max(0, 1 - kid.hit * 3) : Math.min(1, kid.up * 4);
      const y = SNOW.wallY - 20 - rise * 36;
      circle(c, x, y + 26, 18, ['#d0342c', '#3a7bd5', '#4caf50', '#f2a33a', '#9a5bb8'][i]); circle(c, x, y, 14, '#ffe0c0');
      c.fillStyle = ['#d0342c', '#3a7bd5', '#4caf50', '#f2a33a', '#9a5bb8'][i]; c.fillRect(x - 14, y - 16, 28, 8);
      if (kid.windUp !== null) { circle(c, x + 20, y - 8 - (1 - kid.windUp / SNOW.windUp) * 14, 7, '#ffffff'); text(c, '!', x, y - 26, 22, '#d0342c'); }
      if (kid.hit !== null) text(c, '命中!', x, y - 26, 18, '#173d74');
    }
    c.fillStyle = '#f7fbff'; c.beginPath(); c.ellipse(x, SNOW.wallY + 4, SNOW.wallHalf + 6, 26, 0, Math.PI, 0); c.fill();
    c.strokeStyle = '#c9dcea'; c.lineWidth = 2; c.stroke();
  }
  for (const b of s.flying) { const t = b.t / SNOW.flight; circle(c, BOARD.width / 2 + (b.x - BOARD.width / 2) * t, 340 + (b.y - 340) * t - Math.sin(t * Math.PI) * 50, 9 - t * 4, '#ffffff'); }
  for (const b of s.incoming) { const k = 1 - b.t / .45; circle(c, SNOW.walls[b.wall] + (320 - SNOW.walls[b.wall]) * k, SNOW.wallY + (300 - SNOW.wallY) * k, 6 + k * 30, '#ffffffee'); }
  // Your own wall, and you over it unless ducking.
  if (!s.ducking) { circle(c, 320, 318, 24, '#e9ecf2'); circle(c, 320, 292, 14, '#f5efe6'); }
  c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(320, 368, 130, 50, 0, Math.PI, 0); c.fill(); c.strokeStyle = '#c9dcea'; c.stroke();
  if (s.stunned > 0) text(c, '被打中！', 320, 250, 26, '#d0342c');
  if (s.ducking) text(c, '蹲下中', 320, 330, 16, '#173d74');
  c.strokeStyle = s.cooldown > 0 ? '#173d7466' : '#d0342c'; c.lineWidth = 3; c.beginPath(); c.arc(s.aim.x, s.aim.y, 14, 0, Math.PI * 2); c.moveTo(s.aim.x - 22, s.aim.y); c.lineTo(s.aim.x + 22, s.aim.y); c.moveTo(s.aim.x, s.aim.y - 22); c.lineTo(s.aim.x, s.aim.y + 22); c.stroke();
}

const LANE_X = [200, 320, 440];
function bike(c: Ctx, s: BikeState): void {
  c.fillStyle = '#e8c48a'; c.fillRect(0, 0, BOARD.width, BOARD.height);
  // Dunes either side, scrolling with the race.
  const scroll = s.you.at * 6;
  for (let k = -1; k < 8; k++) { const y = ((k * 60 + scroll) % 480) - 60; c.fillStyle = '#d6a266'; c.beginPath(); c.ellipse(60, y, 70, 22, 0, 0, Math.PI * 2); c.ellipse(580, y + 30, 70, 22, 0, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#f0d3a0'; c.fillRect(140, 0, 360, BOARD.height);
  c.strokeStyle = '#ffffffaa'; c.lineWidth = 3; c.setLineDash([22, 20]); c.lineDashOffset = -scroll;
  for (const x of [260, 380]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, BOARD.height); c.stroke(); }
  c.setLineDash([]);
  // Things ahead: 6 px a metre, the bike at the bottom.
  const toY = (at: number) => 300 - (at - s.you.at) * 6;
  const finish = toY(BIKE.length); if (finish > -10) { for (let i = 0; i < 18; i++) { c.fillStyle = i % 2 ? '#222' : '#fff'; c.fillRect(140 + i * 20, finish - 8, 20, 8); c.fillStyle = i % 2 ? '#fff' : '#222'; c.fillRect(140 + i * 20, finish, 20, 8); } }
  for (const t of s.things) {
    const y = toY(t.at); if (y < -30 || y > 400) continue;
    const x = LANE_X[t.lane];
    if (t.kind === 'cactus') { c.fillStyle = t.used ? '#6a8a4a88' : '#4c8a3a'; c.fillRect(x - 6, y - 26, 12, 30); c.fillRect(x - 18, y - 16, 10, 6); c.fillRect(x - 18, y - 24, 6, 12); c.fillRect(x + 8, y - 20, 10, 6); c.fillRect(x + 12, y - 30, 6, 14); }
    else if (t.kind === 'rock') { c.fillStyle = t.used ? '#8a7a6a88' : '#8a7a6a'; c.beginPath(); c.ellipse(x, y - 8, 22, 14, 0, 0, Math.PI * 2); c.fill(); }
    else if (t.kind === 'boost') { c.fillStyle = t.used ? '#3fa9f566' : '#3fa9f5'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(x - 24, y - k * 12); c.lineTo(x, y - 12 - k * 12); c.lineTo(x + 24, y - k * 12); c.lineTo(x + 24, y + 6 - k * 12); c.lineTo(x, y - 6 - k * 12); c.lineTo(x - 24, y + 6 - k * 12); c.fill(); } }
    else { c.fillStyle = '#b07a44'; c.beginPath(); c.moveTo(x - 28, y + 6); c.lineTo(x + 28, y + 6); c.lineTo(x + 28, y - 20); c.lineTo(x - 28, y - 20); c.fill(); c.fillStyle = '#d6a266'; c.fillRect(x - 28, y - 20, 56, 6); }
  }
  const colours = ['#d0342c', '#3a7bd5', '#9a5bb8'];
  for (const [i, r] of s.rivals.entries()) { const y = toY(r.at); if (y > -30 && y < 400) rider(c, LANE_X[r.lane] + (i - 1) * 8, y, colours[i], 0); }
  const x = LANE_X[s.you.from] + (LANE_X[s.you.lane] - LANE_X[s.you.from]) * s.you.shift;
  if (s.you.boosted > 0) { c.fillStyle = '#3fa9f588'; c.beginPath(); c.moveTo(x - 10, 320); c.lineTo(x, 360); c.lineTo(x + 10, 320); c.fill(); }
  rider(c, x, 300 - s.you.air * 0, '#f2f4f8', s.you.air > 0 ? Math.sin(s.you.air / BIKE.air * Math.PI) : 0, s.you.crashed > 0);
  if (s.countdown > 0) text(c, `${Math.ceil(s.countdown)}`, 320, 190, 64, '#173d74');
  // Progress bar of the four bikes.
  c.fillStyle = '#00000033'; c.fillRect(612, 40, 8, 280);
  for (const [i, r] of s.rivals.entries()) circle(c, 616, 320 - Math.min(1, r.at / BIKE.length) * 280, 6, colours[i]);
  circle(c, 616, 320 - Math.min(1, s.you.at / BIKE.length) * 280, 7, '#ffffff');
}
function rider(c: Ctx, x: number, y: number, colour: string, lift: number, crashed = false): void {
  const up = lift * 26;
  if (lift > 0) circle(c, x, y + 10, 14 - lift * 4, '#00000033');
  c.save(); c.translate(x, y - up); if (crashed) c.rotate(Math.sin(performance.now() / 50) * .4);
  c.fillStyle = '#333'; c.fillRect(-5, -2, 10, 30); c.fillStyle = colour; c.fillRect(-9, -8, 18, 22); circle(c, 0, -14, 7, colour); c.restore();
}

export const DRAW: Record<MinigameId, (c: Ctx, state: never) => void> = {
  'fairy-tennis': tennis as (c: Ctx, s: never) => void,
  'hot-spring-inn': inn as (c: Ctx, s: never) => void,
  'snowball-fight': snow as (c: Ctx, s: never) => void,
  'desert-bike': bike as (c: Ctx, s: never) => void,
};
