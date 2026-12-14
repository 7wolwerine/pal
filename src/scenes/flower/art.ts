import type { View } from '../../pixel/frame.ts';
import { paintGrid, progress, px, type Rect } from '../../pixel/stage.ts';
import { PEST_COUNT, chewAt, eatenAt, pestPose, settleSpot } from './model.ts';
import { BLOOM_SIZE, DRIED_ROWS, FLOWER_PALETTE, bloomRows, chewedRows } from './sprites.ts';

type G = CanvasRenderingContext2D;

/**
 * The room has two shapes: a windowsill seen across on a wide screen, and the same sill upright
 * on a phone, where the dome stands tall in the middle with the can beside it. `layoutFlower`
 * picks one before the scene starts; everything else is worked out from these.
 */
export let STAGE_W = 160;
export let STAGE_H = 100;

export let DOME_RECT: Rect = { x: 58, y: 12, w: 45, h: 68 };
export let CAN_RECT: Rect = { x: 92, y: 45, w: 36, h: 34 };
export let FLOWER_RECT: Rect = { x: 66, y: 32, w: 28, h: 34 };

/** Base of the plant, on the soil in the pot. */
let PLANT_X = 80;
let SOIL_Y = 66;
export let TABLE_Y = 79;
/** The window and the framed heart on the wall behind it. */
let WINDOW: Rect = { x: 8, y: 6, w: 50, h: 58 };
let HEART_AT = { x: 120, y: 16 };

/**
 * The room upright is drawn 96 wide, which is no phone's shape. The picture widens to what the
 * screen asks and everything in it slides to the middle; the extra is wall and table, painted
 * across the whole width anyway.
 */
const UP_DESIGN_W = 96;

export function layoutFlower(upright: boolean, ratio?: number): void {
  if (upright) {
    STAGE_H = 204;
    const want = ratio === undefined ? UP_DESIGN_W : Math.round(STAGE_H * ratio);
    const pad = Math.max(0, Math.round((want - UP_DESIGN_W) / 2));
    STAGE_W = UP_DESIGN_W + pad * 2;
    TABLE_Y = 162;
    /*
     * Everything is placed against the width the screen actually gave, not against a design the
     * phone does not have: the window over the middle of the sill, the glass under it a little
     * left of centre, and the watering can beside it with room to spare on either side.
     */
    const W = STAGE_W;
    const mid = Math.round(W / 2);
    const domeW = 56;
    const canW = 34;
    const gap = 4;
    // The glass and the can stand together in the middle of the sill, not one in each corner.
    const domeX = Math.max(2, Math.round((W - (domeW + gap + canW)) / 2));
    DOME_RECT = { x: domeX, y: 92, w: domeW, h: 70 };
    FLOWER_RECT = { x: domeX + 6, y: 100, w: domeW - 12, h: 44 };
    PLANT_X = domeX + Math.round(domeW / 2);
    SOIL_Y = 141;
    CAN_RECT = { x: domeX + domeW - 12, y: 128, w: canW, h: 34 };
    WINDOW = { x: mid - 31, y: 12, w: 62, h: 64 };
    HEART_AT = { x: W - 24, y: 30 };
    PLATE_RECT = { x: PLANT_X - 26, y: 168, w: 52, h: 9 };
  } else {
    STAGE_W = 160;
    STAGE_H = 100;
    TABLE_Y = 79;
    DOME_RECT = { x: 58, y: 12, w: 45, h: 68 };
    FLOWER_RECT = { x: 66, y: 32, w: 28, h: 34 };
    CAN_RECT = { x: 92, y: 45, w: 36, h: 34 };
    PLANT_X = 80;
    SOIL_Y = 66;
    WINDOW = { x: 8, y: 6, w: 50, h: 58 };
    HEART_AT = { x: 120, y: 16 };
    PLATE_RECT = { x: 57, y: 84, w: 46, h: 9 };
  }
}

/** How long the watering and the growing take, in ms. */
export const WATER_MS = 1300;
export const GROW_MS = 800;

export interface FlowerArt {
  readonly cracks: number;
  readonly shatterAt: number | undefined;
  readonly waterAt: number | undefined;
  /** True once it has bloomed: a soft glow and stars around it, for good. */
  readonly bloomed?: boolean;
  /** Where to twinkle a hint, if anywhere. */
  readonly hint?: 'dome' | 'can';
  /** When the crawlers set out for the bloom, once nothing keeps them out any more. */
  readonly pestsAt?: number;
  readonly motion: boolean;
  /** The whole canvas in the room's coordinates, when a computer's frame shows more of the room. */
  readonly view?: View;
}

const BLOOM = bloomRows();
/** The eaten bloom in a few steps, made once. */
const CHEWED = Array.from({ length: 9 }, (_, i) => chewedRows(i / 8));

function chewOf(t: number, s: FlowerArt): number {
  if (s.pestsAt === undefined) return 0;
  return s.motion ? chewAt(t - s.pestsAt) : 1;
}

function noise(n: number): number {
  const s = Math.sin(n * 91.7) * 43758.5453;
  return s - Math.floor(s);
}

export function paintFlower(g: G, t: number, s: FlowerArt): void {
  const chew = chewOf(t, s);
  paintRoom(g, s.view ?? { x: 0, y: 0, w: STAGE_W, h: STAGE_H });
  if (s.bloomed && chew < 0.5) paintGlow(g, t, s.motion, 1 - chew * 2);
  paintPot(g);
  paintPlant(g, t, s, chew);
  if (s.shatterAt === undefined) paintDome(g, s.cracks);
  else paintShards(g, t - s.shatterAt, s.motion);
  paintCan(g, t, s);
  if (s.bloomed && s.motion && s.pestsAt === undefined) paintStars(g, t);
  if (s.pestsAt !== undefined) {
    paintFallingPetals(g, s.motion ? t - s.pestsAt : 99999);
    paintPests(g, t, s.motion ? t - s.pestsAt : 99999);
  }
  if (s.hint && s.motion) twinkle(g, s.hint === 'dome' ? 92 : 124, s.hint === 'dome' ? 24 : 60, t);
}

/** A soft pink glow behind the bloomed flower. */
function paintGlow(g: G, t: number, motion: boolean, strength = 1): void {
  const pulse = motion ? 0.06 * Math.sin(t / 500) : 0;
  for (let r = 22; r > 4; r -= 3) {
    g.globalAlpha = (0.05 + pulse * 0.3 + (22 - r) * 0.008) * strength;
    for (let y = -r; y <= r; y++) {
      const half = Math.round(Math.sqrt(r * r - y * y));
      px(g, '#ffd1e6', PLANT_X - half, 44 + y, half * 2, 1);
    }
  }
  g.globalAlpha = 1;
}

/** Little four-pointed stars drifting around the flower, for as long as it lives. */
function paintStars(g: G, t: number): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + t / 2400;
    const r = 16 + 4 * Math.sin(t / 700 + i);
    const x = Math.round(PLANT_X + Math.cos(a) * r);
    const y = Math.round(44 + Math.sin(a) * r * 0.75);
    const size = (Math.floor(t / 260) + i) % 3;
    const c = i % 3 === 0 ? '#ffd75e' : i % 3 === 1 ? '#ffffff' : '#ff9cc8';
    px(g, c, x, y - size, 1, size * 2 + 1);
    px(g, c, x - size, y, size * 2 + 1, 1);
  }
}

function twinkle(g: G, x: number, y: number, t: number): void {
  const cycle = t % 1400;
  if (cycle > 800) return;
  const size = cycle < 400 ? Math.round((cycle / 400) * 4) : Math.round(((800 - cycle) / 400) * 4);
  if (size <= 0) return;
  px(g, '#fff6c8', x, y - size, 1, size * 2 + 1);
  px(g, '#fff6c8', x - size, y, size * 2 + 1, 1);
  px(g, '#ffffff', x, y, 1, 1);
}

function paintRoom(g: G, v: View): void {
  const right = v.x + v.w;
  px(g, '#f3e3f0', v.x, v.y, v.w, TABLE_Y - v.y);
  for (let y = 4 + 8 * Math.floor((v.y - 4) / 8); y < TABLE_Y; y += 8) {
    for (let x = 8 * Math.floor(v.x / 8) + ((((y - 4) / 8) % 2) + 2) % 2 * 4; x < right; x += 8) px(g, '#ead3e6', x, y, 1, 1);
  }
  if (v.w > STAGE_W) paintMore(g, v);
  // The window with a bit of sky.
  const w = WINDOW;
  const half = Math.round(w.h / 2);
  px(g, '#ffffff', w.x, w.y, w.w, w.h);
  px(g, '#bfe6ff', w.x + 3, w.y + 3, w.w - 6, half - 5);
  px(g, '#e2f4ff', w.x + 3, w.y + half + 1, w.w - 6, half - 5);
  px(g, '#ffffff', w.x + Math.round(w.w / 2) - 1, w.y + 3, 2, w.h - 6);
  px(g, '#ffffff', w.x + 3, w.y + half - 1, w.w - 6, 2);
  px(g, '#ffffff', w.x + 8, w.y + 9, 9, 2);
  px(g, '#ffffff', w.x + 10, w.y + 7, 4, 2);
  // Curtains.
  px(g, '#f5a9c8', w.x - 4, w.y - 2, 6, w.h + 6);
  px(g, '#e58db2', w.x, w.y - 2, 2, w.h + 6);
  px(g, '#f5a9c8', w.x + w.w - 2, w.y - 2, 6, w.h + 6);
  px(g, '#e58db2', w.x + w.w - 2, w.y - 2, 2, w.h + 6);
  px(g, '#d98b40', w.x - 6, w.y - 3, w.w + 12, 2);
  // A little framed heart on the wall.
  const hx = HEART_AT.x;
  const hy = HEART_AT.y;
  px(g, '#d98b40', hx, hy, 20, 16);
  px(g, '#fff5fa', hx + 2, hy + 2, 16, 12);
  px(g, '#ff8fb8', hx + 6, hy + 5, 3, 2);
  px(g, '#ff8fb8', hx + 11, hy + 5, 3, 2);
  px(g, '#ff8fb8', hx + 5, hy + 6, 10, 2);
  px(g, '#ff8fb8', hx + 6, hy + 8, 8, 1);
  px(g, '#ff8fb8', hx + 7, hy + 9, 6, 1);
  px(g, '#ff8fb8', hx + 8, hy + 10, 4, 1);
  px(g, '#ff8fb8', hx + 9, hy + 11, 2, 1);
  px(g, '#8a5a3b', hx + 9, hy - 4, 2, 4);
  // The windowsill.
  px(g, '#c98f5e', v.x, TABLE_Y, v.w, 3);
  px(g, '#a8744d', v.x, TABLE_Y + 3, v.w, 1);
  px(g, '#b37a4c', v.x, TABLE_Y + 4, v.w, v.y + v.h - TABLE_Y - 4);
  if (v.y + v.h > STAGE_H + 6) {
    // The cupboard under the sill: doors with knobs.
    const top = TABLE_Y + 12;
    for (let x = 4 + 40 * Math.floor((v.x - 4) / 40); x < right; x += 40) {
      px(g, '#a8744d', x, top, 34, v.y + v.h - top);
      px(g, '#bd8656', x + 1, top + 1, 32, v.y + v.h - top - 1);
      px(g, '#8a5a3b', x + 29, top + 10, 2, 2);
    }
  }
  paintSill(g, v);
  paintPlate(g);
}

/**
 * The rest of the room, where a computer's frame shows it: a clock on the wall to the left, a
 * shelf with books to the right, and a few small pots along the sill on either side.
 */
function paintMore(g: G, v: View): void {
  const right = v.x + v.w;
  // A round clock, left of the window.
  const cx = WINDOW.x - 26;
  const cy = Math.max(v.y + 14, WINDOW.y + 12);
  if (cx - 8 > v.x) {
    for (let y = -7; y <= 7; y++) {
      const half = Math.round(Math.sqrt(49 - y * y));
      px(g, '#d98b40', cx - half, cy + y, half * 2 + 1, 1);
      if (Math.abs(y) < 6) {
        const inner = Math.round(Math.sqrt(36 - y * y));
        px(g, '#fff5fa', cx - inner + 1, cy + y, inner * 2 - 1, 1);
      }
    }
    px(g, '#5a3d2c', cx, cy - 4, 1, 5);
    px(g, '#5a3d2c', cx, cy, 3, 1);
  }
  // A shelf with books, right of the heart.
  const sx = HEART_AT.x + 30;
  const sy = HEART_AT.y + 26;
  if (sx < right) {
    px(g, '#a8744d', sx, sy, 36, 3);
    px(g, '#8a5a3b', sx + 3, sy + 3, 2, 4);
    px(g, '#8a5a3b', sx + 31, sy + 3, 2, 4);
    const books = ['#ff8fb8', '#7ec8f0', '#ffd75e', '#9fd49a', '#c9a0e8', '#ff8fb8'];
    books.forEach((colour, i) => {
      const tall = 9 + ((i * 5) % 4);
      px(g, colour, sx + 3 + i * 4, sy - tall, 3, tall);
      px(g, '#ffffff', sx + 3 + i * 4, sy - tall + 2, 3, 1);
    });
    // A little round pot at the end of the shelf.
    px(g, '#e58db2', sx + 28, sy - 6, 6, 6);
    px(g, '#6bbf6b', sx + 29, sy - 10, 2, 4);
    px(g, '#6bbf6b', sx + 31, sy - 9, 2, 3);
  }
}

/** Small pots along the sill, out beyond the room the scene was drawn in. */
function paintSill(g: G, v: View): void {
  const right = v.x + v.w;
  const pots = [
    [-20, '#e58db2', 'cactus'],
    [-40, '#7ec8f0', 'leaves'],
    [STAGE_W + 12, '#ffd75e', 'leaves'],
    [STAGE_W + 34, '#c9a0e8', 'cactus'],
  ] as const;
  for (const [x, colour, kind] of pots) {
    if (x < v.x + 2 || x + 10 > right - 2) continue;
    px(g, colour, x, TABLE_Y - 7, 10, 7);
    px(g, '#ffffff', x + 1, TABLE_Y - 6, 1, 4);
    px(g, '#5a3d2c', x + 1, TABLE_Y - 8, 8, 1);
    if (kind === 'cactus') {
      px(g, '#4fa36b', x + 3, TABLE_Y - 18, 4, 10);
      px(g, '#4fa36b', x + 1, TABLE_Y - 15, 2, 4);
      px(g, '#4fa36b', x + 7, TABLE_Y - 14, 2, 3);
      px(g, '#ff8fb8', x + 4, TABLE_Y - 19, 2, 1);
    } else {
      px(g, '#6bbf6b', x + 2, TABLE_Y - 13, 3, 5);
      px(g, '#6bbf6b', x + 5, TABLE_Y - 16, 3, 8);
      px(g, '#8ad48a', x + 4, TABLE_Y - 11, 4, 3);
    }
  }
}

/** The little brass plate on the sill in front of the glass; its words are laid over it as text. */
export let PLATE_RECT: Rect = { x: 57, y: 84, w: 46, h: 9 };

function paintPlate(g: G): void {
  const { x, y, w, h } = PLATE_RECT;
  px(g, '#8a5a2e', x + 1, y + h, w, 1);
  px(g, '#b8893a', x, y, w, h);
  px(g, '#f2d488', x + 1, y + 1, w - 2, h - 2);
  px(g, '#e8c26a', x + 1, y + h - 3, w - 2, 2);
  px(g, '#fff3c4', x + 1, y + 1, w - 2, 1);
  for (const sx of [x + 2, x + w - 3]) {
    px(g, '#a37632', sx, y + Math.floor(h / 2), 1, 1);
  }
}

function paintPot(g: G): void {
  // A terracotta pot drawn like the can: one dark pixel of outline all the way
  // round, an overhanging lip, a foot ring, and the clay shaded left to right.
  const rim = SOIL_Y - 1;
  const bottom = TABLE_Y - 2;
  const lipHalf = Math.round(DOME_RECT.w * 0.28);
  const lipH = Math.max(3, Math.min(5, Math.floor((bottom - rim + 1) / 4)));
  const bodyTop = lipHalf - 2;
  const bodyBot = lipHalf - 6;
  const taperTo = bottom - 3;
  const halfAt = (y: number): number => {
    if (y < rim + lipH) return lipHalf;
    if (y === bottom) return bodyBot;
    if (y > taperTo) return bodyBot + 1;
    const span = Math.max(1, taperTo - (rim + lipH));
    return Math.round(bodyTop + (bodyBot - bodyTop) * ((y - (rim + lipH)) / span));
  };
  const inside = (x: number, y: number): boolean => y >= rim && y <= bottom && Math.abs(x) <= halfAt(y);
  const OUT = '#79381f';
  for (let y = rim; y <= bottom; y++) {
    const h = halfAt(y);
    const lip = y < rim + lipH;
    const foot = y > taperTo;
    for (let x = -h; x <= h; x++) {
      if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) {
        px(g, OUT, PLANT_X + x, y, 1, 1);
        continue;
      }
      const t = (x + h) / (2 * h);
      let col = '#cd6a3f';
      if (lip || foot) col = '#e9956c';
      // The underside of the lip and the top of the foot read as a step.
      if (lip && y === rim + lipH - 1) col = '#a85335';
      else if (foot && y === taperTo + 1) col = '#a85335';
      if (t > 0.80) col = lip || foot ? '#a85335' : '#94462a';
      else if (t > 0.62) col = lip || foot ? '#c66d49' : '#b25733';
      else if (t < 0.12) col = lip || foot ? '#ffc9a6' : '#f3a87e';
      else if (t < 0.22) col = lip || foot ? '#f7ad88' : '#e08b60';
      px(g, col, PLANT_X + x, y, 1, 1);
    }
  }
  // Soil showing in the mouth of the pot: one row, just inside the lip.
  const sh = lipHalf - 1;
  px(g, '#5a3a2a', PLANT_X - sh, SOIL_Y, sh * 2 + 1, 1);
  px(g, '#6e4a33', PLANT_X - sh + 2, SOIL_Y, 4, 1);
  px(g, '#6e4a33', PLANT_X + 3, SOIL_Y, 5, 1);
}

function paintPlant(g: G, t: number, s: FlowerArt, chew: number): void {
  const grow = s.waterAt === undefined ? 0 : s.motion ? progress(t, s.waterAt + WATER_MS - 300, s.waterAt + WATER_MS - 300 + GROW_MS) : 1;
  if (grow <= 0) {
    paintGrid(g, DRIED_ROWS, FLOWER_PALETTE, PLANT_X - 9, SOIL_Y - DRIED_ROWS.length + 1);
    return;
  }
  // The bloom rises out of the soil, bottom row first.
  const top = SOIL_Y - BLOOM.length + 1;
  const shown = Math.ceil(BLOOM.length * grow);
  const source = chew > 0 ? (CHEWED[Math.min(CHEWED.length - 1, Math.round(chew * 8))] ?? BLOOM) : BLOOM;
  const rows = source.slice(source.length - shown);
  // Once they are on it, it does not sway any more: it twitches.
  const sway = !s.motion || grow < 1 ? 0 : chew > 0 ? (Math.floor(t / 90) % 7 === 0 ? 1 : 0) : Math.round(Math.sin(t / 900) * 0.6);
  paintGrid(g, rows, FLOWER_PALETTE, PLANT_X - (BLOOM_SIZE - 1) / 2 + sway, top + BLOOM.length - shown);
  if (grow >= 1 && s.waterAt !== undefined && s.motion) paintSparkles(g, t - (s.waterAt + WATER_MS + GROW_MS - 300));
}

/** The crawlers: small dark bodies with legs that tick, walking in and then nibbling. */
function paintPests(g: G, t: number, since: number): void {
  for (let i = 0; i < PEST_COUNT; i++) {
    const p = pestPose(i, since);
    // Snapped up: a quick white chomp where it sat, then nothing.
    const gone = since - eatenAt(i);
    if (!p.visible && gone >= 0 && gone < 180) {
      const [cx, cy] = settleSpot(i);
      px(g, '#ffffff', cx - 2, cy, 5, 1);
      px(g, '#ffffff', cx, cy - 2, 1, 5);
      px(g, '#e56fa3', cx - 1, cy - 1, 3, 3);
    }
    if (!p.visible) continue;
    const step = Math.floor(t / 110 + i) % 2;
    const nib = p.settled ? Math.round(Math.sin(t / 140 + i * 2) * 0.7) : 0;
    const x = Math.round(p.x) + nib;
    const y = Math.round(p.y);
    // A round back, a head, and legs that tick under it.
    px(g, '#3d3045', x - 1, y, 3, 1);
    px(g, '#5a4766', x, y - 1, 1, 1);
    px(g, '#3d3045', x + (step ? 1 : -1), y + 1, 1, 1);
    px(g, '#3d3045', x + 2, y - 1, 1, 1);
    if (p.settled && step) px(g, '#6b5a73', x + 1, y - 2, 1, 1);
  }
}

/** Bits of petal letting go and drifting down onto the sill while they eat. */
function paintFallingPetals(g: G, since: number): void {
  for (let i = 0; i < 3; i++) {
    const start = 2600 + i * 520;
    const age = since - start;
    if (age < 0) continue;
    // They drift off to either side of the pot, so they land on the sill and not on the pot.
    const x0 = PLANT_X + (i % 2 ? 1 : -1) * (12 + noise(i + 300) * 10);
    const drop = TABLE_Y - 1 - 40;
    const flight = Math.min(age, drop / 0.012);
    const fall = flight * 0.012;
    const x = x0 + Math.sin(flight / 260 + i) * 3 - (i % 2 ? 0 : 2);
    // From the bloom outwards as they fall.
    const out = (Math.min(1, fall / 12) - 1) * (x0 - PLANT_X);
    px(g, i % 3 ? '#ff9ec7' : '#e56fa3', x + out, 40 + fall, 2, 1);
  }
}

function paintSparkles(g: G, since: number): void {
  if (since < 0 || since > 1400) return;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + since / 700;
    const r = 13 + since / 120;
    const x = PLANT_X + Math.cos(a) * r;
    const y = 44 + Math.sin(a) * r * 0.8;
    const c = i % 2 ? '#ffd75e' : '#ffffff';
    px(g, c, x, y - 1, 1, 3);
    px(g, c, x - 1, y, 3, 1);
  }
}

/** The bell jar: a pale glass column with a rounded top, a knob and highlights. */
function paintDome(g: G, cracks: number): void {
  const left = DOME_RECT.x + 2;
  const right = DOME_RECT.x + DOME_RECT.w - 2;
  const cx = (left + right) / 2;
  const rx = (right - left) / 2;
  const topY = DOME_RECT.y + 8;
  const shoulder = topY + 12;
  g.globalAlpha = 0.3;
  for (let y = topY; y < TABLE_Y; y++) {
    const half = y >= shoulder ? rx : rx * Math.sqrt(1 - ((shoulder - y) / 12) ** 2);
    px(g, '#cfeeff', cx - half, y, half * 2, 1);
  }
  g.globalAlpha = 1;
  for (let y = topY; y < TABLE_Y; y++) {
    const half = y >= shoulder ? rx : rx * Math.sqrt(1 - ((shoulder - y) / 12) ** 2);
    px(g, '#8fcbe6', cx - half, y, 1, 1);
    px(g, '#8fcbe6', cx + half - 1, y, 1, 1);
  }
  px(g, '#8fcbe6', cx - 3, topY, 6, 1);
  px(g, '#8fcbe6', cx - 2, topY - 4, 4, 4);
  px(g, '#cfeeff', cx - 1, topY - 3, 1, 2);
  px(g, '#a9d6e8', left - 1, TABLE_Y - 2, right - left + 2, 2);
  g.globalAlpha = 0.75;
  px(g, '#ffffff', left + 4, shoulder - 4, 1, 34);
  px(g, '#ffffff', left + 6, shoulder + 2, 1, 10);
  px(g, '#ffffff', right - 6, shoulder + 6, 1, 6);
  g.globalAlpha = 1;
  paintCracks(g, cracks);
}

/** Crack lines, one more with every knock. */
const CRACKS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[86, 40], [89, 44], [88, 48], [92, 52], [91, 55]],
  [[86, 40], [82, 38], [78, 41], [74, 39], [70, 43]],
  [[86, 40], [84, 46], [80, 50], [81, 56], [76, 60], [73, 66]],
];

function paintCracks(g: G, count: number): void {
  for (let i = 0; i < Math.min(count, CRACKS.length); i++) {
    const path = CRACKS[i] ?? [];
    for (let j = 1; j < path.length; j++) {
      const [x0, y0] = path[j - 1] ?? [0, 0];
      const [x1, y1] = path[j] ?? [0, 0];
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= steps; k++) {
        const u = steps ? k / steps : 0;
        px(g, k % 2 ? '#6fb3d2' : '#ffffff', x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, 1, 1);
      }
    }
  }
  if (count > 0) px(g, '#ffffff', 85, 39, 3, 3);
}

/** The glass bursting: a flash, then shards falling onto the sill. */
function paintShards(g: G, since: number, motion: boolean): void {
  if (motion && since < 120) {
    g.globalAlpha = 0.6 * (1 - since / 120);
    px(g, '#ffffff', 56, 10, 50, 70);
    g.globalAlpha = 1;
  }
  const time = motion ? since : 5000;
  for (let i = 0; i < 160; i++) {
    const x0 = 60 + noise(i) * 40;
    const y0 = 22 + noise(i + 50) * 50;
    const vx = (noise(i + 100) - 0.5) * (i % 5 === 0 ? 0.16 : 0.09);
    const vy = -0.02 - noise(i + 150) * 0.04;
    const gravity = 0.00035;
    let x = x0 + vx * time;
    let y = y0 + vy * time + 0.5 * gravity * time * time;
    // Shards that reach the sill stop there, spread out along it.
    if (y >= TABLE_Y - 1) {
      const land = (-vy + Math.sqrt(vy * vy + 2 * gravity * (TABLE_Y - 1 - y0))) / gravity;
      x = x0 + vx * land;
      y = TABLE_Y - 1;
    }
    const size = 1 + (i % 4 === 0 ? 2 : i % 3 === 0 ? 1 : 0);
    const colour = i % 3 ? '#cfeeff' : i % 7 === 0 ? '#9fd8f0' : '#ffffff';
    if (size >= 3 && i % 2 === 0) {
      // a little triangle of glass
      px(g, colour, x, y, 3, 1);
      px(g, colour, x, y - 1, 2, 1);
      px(g, colour, x, y - 2, 1, 1);
    } else {
      px(g, colour, x, y, size, i % 2 ? 1 : size);
    }
  }
}

/** The watering can, a pixel to a character: 1 is its outline, 5 the light on its shoulder. */
const CAN_ROWS: readonly string[] = [
  '......111....................................',
  '....116551...................................',
  '...16615551..................................',
  '..161555153..................................',
  '.1665515553............111111111111..........',
  '.1555551531..........1144444444444441........',
  '15155555531.........141122222222221141.......',
  '15515553311........14511122222222211431111...',
  '115553331331......1344666666666666653315661..',
  '.13333313345511...13345444444443333332133451.',
  '..11111334446551..143354444444433333231114451',
  '.......13344466511144444444444433333331..1431',
  '........1334446665144664444444433333441..1431',
  '.........133444466534664444444444333441..1431',
  '..........13344444534664444444444333441..1431',
  '...........1334444434664444444444333441..1431',
  '............133444434664444444444333441..1431',
  '.............13344434664444444444333441..1431',
  '..............1333434664444444444333441..1431',
  '...............133334664444444444333441..1431',
  '...............133334664444444444333441.14431',
  '................1334466444444444433344144331.',
  '.................11446644444444443334413331..',
  '..................144664444444444333221111...',
  '..................144444444444444333221......',
  '..................133444444444444333221......',
  '...................1333333333332222221.......',
  '....................1111111111111111.........',
];
const CAN_PALETTE: Readonly<Record<string, string>> = {
  '1': '#0b4974',
  '2': '#1d6391',
  '3': '#3c92c5',
  '4': '#6dc1ec',
  '5': '#afdef6',
  '6': '#e4f7fc',
};
/** The same can tipped over, for while it pours: the spout swings down to the soil. */
/**
 * Pouring tips the can over its spout; it does not turn it upside down. The grid
 * is rotated about its middle by nearest neighbour, which keeps the one-pixel
 * outline intact because every source pixel lands on exactly one target pixel.
 */
function rotateGrid(rows: readonly string[], deg: number): string[] {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const corners: ReadonlyArray<readonly [number, number]> = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
  const xs = corners.map(([x, y]) => (x - cx) * cos - (y - cy) * sin);
  const ys = corners.map(([x, y]) => (x - cx) * sin + (y - cy) * cos);
  const minX = Math.floor(Math.min(...xs));
  const minY = Math.floor(Math.min(...ys));
  const nw = Math.ceil(Math.max(...xs)) - minX + 1;
  const nh = Math.ceil(Math.max(...ys)) - minY + 1;
  const out: string[] = [];
  for (let y = 0; y < nh; y++) {
    let line = '';
    for (let x = 0; x < nw; x++) {
      const dx = x + minX;
      const dy = y + minY;
      const sx = Math.round(dx * cos + dy * sin + cx);
      const sy = Math.round(-dx * sin + dy * cos + cy);
      line += rows[sy]?.[sx] ?? '.';
    }
    out.push(line);
  }
  return out;
}

const CAN_TILT = -46;
const CAN_TIPPED: readonly string[] = rotateGrid(CAN_ROWS, CAN_TILT);

/** The mouth of the rose in the tipped grid: leftmost column, lowest row of it. */
const SPOUT = ((): { x: number; y: number } => {
  let x = Number.POSITIVE_INFINITY;
  for (const row of CAN_TIPPED) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '.') {
        if (i < x) x = i;
        break;
      }
    }
  }
  let y = 0;
  CAN_TIPPED.forEach((row, i) => {
    if (row[x] !== undefined && row[x] !== '.') y = i;
  });
  return { x, y };
})();

function paintCan(g: G, t: number, s: FlowerArt): void {
  const pouring = s.waterAt !== undefined && s.motion && t >= s.waterAt && t < s.waterAt + WATER_MS;
  // Tipped over its spout, the can is placed by the mouth of the rose, not by its corner.
  const ox = pouring ? PLANT_X - 2 - SPOUT.x : CAN_RECT.x - 8;
  // It stands out on the front of the sill, its foot on the plate rather than at the back edge.
  const oy = pouring ? SOIL_Y - 20 - SPOUT.y : PLATE_RECT.y + 6 - CAN_ROWS.length;
  paintGrid(g, pouring ? CAN_TIPPED : CAN_ROWS, CAN_PALETTE, ox, oy);

  if (!pouring) return;
  // Water drops falling from the rose onto the soil.
  const dropX = ox + SPOUT.x + 1;
  const dropY = oy + SPOUT.y + 1;
  const since = t - (s.waterAt ?? 0);
  for (let i = 0; i < 7; i++) {
    const fall = (since / 6 + i * 4) % Math.max(8, SOIL_Y - dropY);
    px(g, '#5ab4ec', dropX + (i % 3), dropY + fall, 1, 2);
  }
}
