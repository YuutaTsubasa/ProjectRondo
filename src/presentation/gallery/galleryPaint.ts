import type { Scene } from '@babylonjs/core/scene';
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { painted } from './galleryKit';

type Ctx = CanvasRenderingContext2D;
const GOLD = '#c9a25a', DEEP = '#8d6a2e', NAVY = '#24436f', IVORY = '#f7f1e2';
/** Rondo's crown star, in a 48-unit box. */
const STAR = 'M24 0 27 17 35 9 31 21 48 24 31 27 39 39 27 31 24 48 21 31 9 39 17 27 0 24 17 21 13 9 21 17Z';

/** A white dial with twelve marks in a gilt ring, 512 square. */
export function paintClock(ctx: Ctx, hour: number, minute: number): void {
  ctx.clearRect(0, 0, 512, 512); ctx.translate(256, 256);
  const disc = (r: number, fill: string) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
  disc(252, DEEP); disc(244, GOLD); disc(214, NAVY); disc(204, IVORY);
  for (let k = 0; k < 60; k++) {
    ctx.save(); ctx.rotate(k * Math.PI / 30); ctx.fillStyle = NAVY;
    if (k % 15 === 0) ctx.fillRect(-9, -194, 18, 48); else if (k % 5 === 0) ctx.fillRect(-6, -194, 12, 34); else ctx.fillRect(-1.5, -194, 3, 12);
    ctx.restore();
  }
  const hand = (turn: number, length: number, width: number) => { ctx.save(); ctx.rotate(turn * Math.PI * 2); ctx.beginPath(); ctx.moveTo(-width / 2, 30); ctx.lineTo(-width / 2, -length + 30); ctx.lineTo(0, -length); ctx.lineTo(width / 2, -length + 30); ctx.lineTo(width / 2, 30); ctx.closePath(); ctx.fillStyle = NAVY; ctx.fill(); ctx.restore(); };
  hand((hour + minute / 60) / 12, 112, 24); hand(minute / 60, 172, 15); disc(18, GOLD);
}

/** A quartered shield, blue and white, with the crown star over it; 512 by 580. */
export function paintShield(ctx: Ctx): void {
  const outline = (inset: number) => { ctx.beginPath(); ctx.moveTo(inset, inset); ctx.lineTo(512 - inset, inset); ctx.lineTo(512 - inset, 290); ctx.bezierCurveTo(512 - inset, 430, 370, 530 - inset, 256, 578 - inset); ctx.bezierCurveTo(142, 530 - inset, inset, 430, inset, 290); ctx.closePath(); };
  ctx.clearRect(0, 0, 512, 580);
  outline(4); ctx.fillStyle = DEEP; ctx.fill(); outline(10); ctx.fillStyle = GOLD; ctx.fill();
  ctx.save(); outline(38); ctx.clip();
  ctx.fillStyle = IVORY; ctx.fillRect(0, 0, 512, 580);
  ctx.fillStyle = '#2f5f9e'; ctx.fillRect(0, 0, 256, 290); ctx.fillRect(256, 290, 256, 290);
  ctx.fillStyle = GOLD; ctx.fillRect(244, 0, 24, 580); ctx.fillRect(0, 278, 512, 24);
  // A tower in the white quarter at the top, waves in the one below: the way up shows at a glance.
  ctx.fillStyle = NAVY; ctx.fillRect(338, 130, 70, 120); ctx.fillRect(326, 112, 94, 22); ctx.beginPath(); ctx.moveTo(330, 112); ctx.lineTo(373, 62); ctx.lineTo(416, 112); ctx.fill();
  ctx.fillStyle = IVORY; ctx.fillRect(362, 196, 22, 54);
  ctx.strokeStyle = NAVY; ctx.lineWidth = 12;
  for (const y of [350, 392, 434]) { ctx.beginPath(); ctx.moveTo(60, y); for (let x = 60; x < 244; x += 46) ctx.quadraticCurveTo(x + 11, y - 22, x + 23, y), ctx.quadraticCurveTo(x + 34, y + 22, x + 46, y); ctx.stroke(); }
  ctx.restore();
  ctx.save(); ctx.translate(196, 230); ctx.scale(2.5, 2.5);
  const star = new Path2D(STAR); ctx.fillStyle = GOLD; ctx.strokeStyle = IVORY; ctx.lineWidth = 3; ctx.stroke(star); ctx.fill(star); ctx.restore();
}

/** A blue sea bream, head to the left, on nothing; 768 by 384. */
export function paintFish(ctx: Ctx): void {
  ctx.clearRect(0, 0, 768, 384);
  const shape = (fill: string | CanvasGradient, draw: () => void) => { ctx.beginPath(); draw(); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#1b3557'; ctx.stroke(); };
  const fins = '#d8a64c';
  shape(fins, () => { ctx.moveTo(570, 190); ctx.quadraticCurveTo(660, 90, 738, 60); ctx.quadraticCurveTo(690, 190, 738, 326); ctx.quadraticCurveTo(660, 290, 570, 196); });
  shape(fins, () => { ctx.moveTo(250, 100); ctx.quadraticCurveTo(300, 22, 390, 34); ctx.quadraticCurveTo(480, 60, 540, 140); });
  shape(fins, () => { ctx.moveTo(380, 296); ctx.quadraticCurveTo(420, 370, 500, 350); ctx.quadraticCurveTo(500, 300, 540, 246); });
  const body = ctx.createLinearGradient(0, 70, 0, 310); body.addColorStop(0, '#2c6aa6'); body.addColorStop(.5, '#7fb4da'); body.addColorStop(1, '#f3ead2');
  shape(body, () => { ctx.moveTo(36, 206); ctx.bezierCurveTo(130, 60, 380, 40, 600, 186); ctx.bezierCurveTo(400, 350, 150, 350, 36, 206); });
  ctx.strokeStyle = 'rgba(27,53,87,.4)'; ctx.lineWidth = 4;
  for (let x = 270; x < 540; x += 42) for (let y = 130; y < 280; y += 34) if (Math.hypot((x - 340) / 230, (y - 196) / 92) < .95) { ctx.beginPath(); ctx.arc(x + (y / 34 % 2) * 20, y, 17, -1.2, 1.2); ctx.stroke(); }
  ctx.strokeStyle = '#1b3557'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(120, 200, 100, -.85, .85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(40, 214); ctx.quadraticCurveTo(70, 232, 98, 226); ctx.stroke();
  shape(fins, () => { ctx.moveTo(236, 212); ctx.quadraticCurveTo(320, 210, 336, 262); ctx.quadraticCurveTo(270, 268, 236, 226); });
  ctx.beginPath(); ctx.arc(128, 172, 24, 0, Math.PI * 2); ctx.fillStyle = IVORY; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(122, 172, 11, 0, Math.PI * 2); ctx.fillStyle = '#12233b'; ctx.fill();
}

/** The face of a mahjong tile with a wind on it, in the signs' lettering. */
export async function windTile(scene: Scene, index: number, wind: string): Promise<DynamicTexture> {
  const font = '900 190px "Rondo Sign Serif", "Rondo Chapter Serif", serif';
  try { await document.fonts?.load(font, wind); } catch { /* fall back to the next face */ }
  return painted(scene, `wind-${index}`, 256, 364, ctx => {
    ctx.fillStyle = '#fbf7ea'; ctx.fillRect(0, 0, 256, 364); ctx.strokeStyle = '#d9cfb6'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 246, 354);
    ctx.fillStyle = '#1d3a63'; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(wind, 128, 190);
  });
}
