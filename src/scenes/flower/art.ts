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
    FLOWER_RECT = { x: domeX + 8, y: 106, w: domeW - 16, h: 44 };
    PLANT_X = domeX + Math.round(domeW / 2);
    SOIL_Y = 148;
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
  paintRoom(g);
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

function paintRoom(g: G): void {
  px(g, '#f3e3f0', 0, 0, STAGE_W, TABLE_Y);
  for (let y = 4; y < TABLE_Y; y += 8) {
    for (let x = (y / 8) % 2 ? 4 : 0; x < STAGE_W; x += 8) px(g, '#ead3e6', x, y, 1, 1);
  }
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
  px(g, '#c98f5e', 0, TABLE_Y, STAGE_W, 3);
  px(g, '#a8744d', 0, TABLE_Y + 3, STAGE_W, 1);
  px(g, '#b37a4c', 0, TABLE_Y + 4, STAGE_W, STAGE_H - TABLE_Y - 4);
  paintPlate(g);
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
  const rim = SOIL_Y + 1;
  for (let y = rim; y < TABLE_Y; y++) {
    const half = 10 - Math.floor((y - rim) / 4);
    px(g, '#d9764f', PLANT_X - half, y, half * 2, 1);
    px(g, '#b85f3c', PLANT_X + half - 3, y, 3, 1);
  }
  px(g, '#5a3a2a', PLANT_X - 10, SOIL_Y, 20, 1);
  px(g, '#e88b62', PLANT_X - 12, rim, 24, 3);
  px(g, '#cf6c47', PLANT_X - 12, rim + 2, 24, 1);
}

function paintPlant(g: G, t: number, s: FlowerArt, chew: number): void {
  const grow = s.waterAt === undefined ? 0 : s.motion ? progress(t, s.waterAt + WATER_MS - 300, s.waterAt + WATER_MS - 300 + GROW_MS) : 1;
  if (grow <= 0) {
    paintGrid(g, DRIED_ROWS, FLOWER_PALETTE, PLANT_X - 5, SOIL_Y - DRIED_ROWS.length + 1);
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

/** The watering can's colours, by the letter that stands for each one in its grid. */
const CAN_COLOURS: Readonly<Record<string, string>> = {
  O: '#2d6a8c', // the outline all round
  M: '#27566f', // the dark of the open mouth
  D: '#4a90b8',
  B: '#7cc4e8',
  L: '#a6dbf5',
  W: '#d9f2ff',
};
const CAN_W = 40;
const CAN_H = 34;
/** The two cans, standing and pouring, each built once and kept. */
const canSprites = new Map<boolean, readonly string[]>();

/**
 * Builds the watering can. Every part is laid into one grid of letters first and the outline is
 * then wrapped around the whole of it, rather than each part carrying its own border: that is what
 * keeps the spout reading as one tube instead of a staircase of boxes.
 */
function buildCan(pouring: boolean): readonly string[] {
  const grid: string[][] = Array.from({ length: CAN_H }, () => Array<string>(CAN_W).fill(' '));
  const set = (c: string, x: number, y: number, w: number, h: number): void => {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const row = grid[y + j];
        if (row && x + i >= 0 && x + i < CAN_W) row[x + i] = c;
      }
    }
  };
  /** Recolours what is already there, so shading never adds to the shape. */
  const shade = (c: string, x: number, y: number, w: number, h: number): void => {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const row = grid[y + j];
        if (row && row[x + i] && row[x + i] !== ' ') row[x + i] = c;
      }
    }
  };
  const step = pouring ? 1 : -1;
  const roseY = pouring ? 18 : 4;

  // The spout, a tube running out of the body's flank; the rose flares wider at its tip.
  for (let i = 0; i <= 11; i++) set('B', 16 - i, 18 + i * step, 1, 7);
  set('B', 2, roseY, 5, 12);
  // The body, its base and the ring of the handle; the handle's hole is left empty.
  set('B', 16, 6, 18, 24);
  set('B', 15, 29, 20, 3);
  set('B', 33, 11, 6, 3);
  set('B', 33, 19, 6, 3);
  set('B', 37, 14, 2, 5);

  shade('M', 16, 6, 18, 3); // the mouth, open along the top
  shade('W', 16, 9, 16, 2); // the lit near rim
  shade('L', 16, 11, 18, 1);
  shade('D', 26, 12, 8, 17); // the shaded side
  shade('D', 15, 29, 20, 3);
  shade('D', 16, 28, 18, 1);
  shade('L', 18, 13, 2, 10); // a shine down the belly
  for (let i = 0; i <= 11; i++) {
    shade('L', 16 - i, 18 + i * step, 1, 1);
    shade('D', 16 - i, 18 + i * step + 5, 1, 2);
  }
  shade('W', 3, roseY + 1, 3, 3);
  shade('D', 2, roseY + 8, 5, 4);
  shade('M', 2, roseY + 2, 1, 8);

  // The outline: every empty pixel that touches the shape.
  const filled = (x: number, y: number): boolean => {
    const row = grid[y];
    return !!row && !!row[x] && row[x] !== ' ';
  };
  const out = grid.map((row) => row.slice());
  for (let y = 0; y < CAN_H; y++) {
    for (let x = 0; x < CAN_W; x++) {
      if (filled(x, y)) continue;
      if (filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1)) out[y]![x] = 'O';
    }
  }
  return out.map((row) => row.join(''));
}

function paintCan(g: G, t: number, s: FlowerArt): void {
  const pouring = s.waterAt !== undefined && s.motion && t >= s.waterAt && t < s.waterAt + WATER_MS;
  let sprite = canSprites.get(pouring);
  if (!sprite) {
    sprite = buildCan(pouring);
    canSprites.set(pouring, sprite);
  }
  // The can stands with its base on the sill; pouring, it leans over the soil.
  const ox = pouring ? PLANT_X - 6 : CAN_RECT.x - 5;
  const oy = pouring ? SOIL_Y - 32 : CAN_RECT.y + CAN_RECT.h - 32;
  paintGrid(g, sprite, CAN_COLOURS, ox, oy);

  if (!pouring) return;
  // Water drops falling from the rose onto the soil.
  const since = t - (s.waterAt ?? 0);
  const dropX = ox + 4;
  const dropY = oy + 30;
  for (let i = 0; i < 7; i++) {
    const fall = (since / 6 + i * 4) % Math.max(8, SOIL_Y - dropY);
    px(g, '#5ab4ec', dropX + (i % 3) - 1, dropY + fall, 1, 2);
  }
}
