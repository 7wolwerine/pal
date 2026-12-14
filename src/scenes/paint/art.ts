import type { View } from '../../pixel/frame.ts';
import { px, type Rect } from '../../pixel/stage.ts';
import { HOLE, PAINTING_H, PAINTING_W, type Painting } from './model.ts';

type G = CanvasRenderingContext2D;

/** A little taller than the other scenes: the easel stands in the room, with floor under it. */
export const STAGE_W = 176;
export const STAGE_H = 112;
/** The painting is shown close up, every painted pixel two pixels wide. */
export const ZOOM = 2;
const FLOOR_Y = 98;
/** How long the picture comes apart for, in milliseconds. */
export const GLITCH_MS = 330;

/** Where the painting sits on the stage. */
export const PAINTING_RECT: Rect = { x: 18, y: 8, w: PAINTING_W * ZOOM, h: PAINTING_H * ZOOM };
/** The paint tin on the floor, with the brush standing in it. */
export const BUCKET_RECT: Rect = { x: 136, y: 66, w: 32, h: 44 };
/** The inkwell with its quill, on the floor by the easel's leg. */
export const QUILL_RECT: Rect = { x: 0, y: 72, w: 22, h: 38 };
/** The frame, once it is on: the painting and a bit round it. */
export const FRAME_RECT: Rect = { x: PAINTING_RECT.x - 6, y: PAINTING_RECT.y - 6, w: PAINTING_RECT.w + 12, h: PAINTING_RECT.h + 12 };
/** The undo arrow on the wall, before it comes off. */
export const UNDO_RECT: Rect = { x: 6, y: 6, w: 20, h: 18 };
/** How long it takes to fall, in milliseconds. */
export const UNDO_FALL_MS = 620;
/** Where the brush rests in the tin, in stage pixels (its bristles' tip). */
export const BRUSH_HOME: readonly [number, number] = [BUCKET_RECT.x + 17, BUCKET_RECT.y + 12];

/** The painting's colours, one per palette character. */
const PAINT_COLOURS: Readonly<Record<string, string>> = {
  s: '#7ec8f0',
  S: '#a6dbf5',
  y: '#ffd75e',
  w: '#f3f7fa',
  o: '#e8dcc6',
  h: '#9fd49a',
  g: '#6cbf5f',
  t: '#8a5a3b',
  T: '#3f9a4f',
  b: '#f2d3a6',
  r: '#d9624f',
  d: '#8a5a3b',
  n: '#7ec8f0',
  x: '#79c2ea',
};

export type Held = 'brush' | 'quill' | null;

export interface PaintLook {
  readonly painting: Painting;
  readonly held: Held;
  /** 0 = no frame yet, 1 = frame on. */
  readonly framed: number;
  /** How crooked the frame still hangs, in radians (0 = straight). */
  readonly tilt: number;
  /** Stage time of the subtle glitch, if it has happened. */
  readonly glitchAt?: number;
  /** Where to twinkle a hint, if anywhere. */
  readonly hint?: { x: number; y: number };
  /** The brush on its way (on a touch screen it flies to the tap and back); its bristles' tip. */
  readonly brushAt?: readonly [number, number];
  /** The tin is gone from the floor once the player has picked it up. */
  readonly bucketTaken?: boolean;
  /** Stage time the undo arrow came off the wall, if it has. */
  readonly undoFellAt?: number;
  readonly motion: boolean;
  /** The whole canvas in the room's coordinates, when a computer's frame shows more of the room. */
  readonly view?: View;
}

export function paintScene(g: G, t: number, s: PaintLook): void {
  paintRoom(g, s.view ?? { x: 0, y: 0, w: STAGE_W, h: STAGE_H });
  paintEasel(g);
  paintPainting(g, t, s);
  if (s.framed > 0) paintFrame(g, s);
  paintInkwell(g, s.held !== 'quill');
  if (!s.bucketTaken) paintBucket(g, s.held === 'brush' || s.brushAt !== undefined);
  if (s.brushAt) paintBrush(g, s.brushAt[0], s.brushAt[1]);
  paintUndo(g, t, s);
  if (s.hint && s.motion) twinkle(g, s.hint.x, s.hint.y, t);
}

function paintRoom(g: G, v: View): void {
  const right = v.x + v.w;
  const bottom = v.y + v.h;
  px(g, '#f6e7d8', v.x, v.y, v.w, FLOOR_Y - v.y);
  for (let x = 2 + 10 * Math.floor((v.x - 2) / 10); x < right; x += 10) px(g, '#f1dfcd', x, v.y, 3, FLOOR_Y - v.y);
  // a patch of sunlight from a window off to the side
  px(g, '#fbf1e6', 152, v.y, 24, 46 - v.y);
  if (right > STAGE_W) paintMoreRoom(g, v);
  // the skirting board and the wooden floor
  px(g, '#d8b48c', v.x, FLOOR_Y - 3, v.w, 3);
  px(g, '#c89a6a', v.x, FLOOR_Y, v.w, bottom - FLOOR_Y);
  for (let y = FLOOR_Y + 4; y < bottom; y += 5) px(g, '#b5875a', v.x, y, v.w, 1);
  for (let y = FLOOR_Y, i = 0; y < bottom; y += 5, i++) {
    for (let x = 34 * Math.floor(v.x / 34) + (i % 2) * 17; x < right; x += 34) px(g, '#b5875a', x, y, 1, 5);
  }
  if (v.x < -12) paintPlant(g, Math.max(v.x + 3, -26));
}

/**
 * The rest of the studio, where a computer's frame shows it: the window the sunlight comes in by
 * on the right, and on the left two little finished paintings on the wall.
 */
function paintMoreRoom(g: G, v: View): void {
  const right = v.x + v.w;
  // The window, right of its patch of light.
  const wx = 180;
  if (wx + 20 <= right) {
    const wy = Math.max(v.y + 6, 4);
    px(g, '#d8b48c', wx - 2, wy - 2, 22, 42);
    px(g, '#bfe6ff', wx, wy, 18, 38);
    px(g, '#e2f4ff', wx, wy + 20, 18, 18);
    px(g, '#ffffff', wx + 3, wy + 5, 6, 2);
    px(g, '#d8b48c', wx + 8, wy, 2, 38);
    px(g, '#d8b48c', wx, wy + 18, 18, 2);
    px(g, '#c89a6a', wx - 3, wy + 38, 24, 2);
  }
  // Two small paintings already done, hung on the left.
  if (v.x < -14) {
    const frames = [
      [-24, 14, 16, 12, '#7ec8f0', '#9fd49a'],
      [-22, 34, 12, 14, '#ffd75e', '#d9624f'],
    ] as const;
    for (const [fx, fy, fw, fh, top, low] of frames) {
      if (fx < v.x + 1) continue;
      px(g, '#a8743f', fx - 1, fy - 1, fw + 2, fh + 2);
      px(g, top, fx, fy, fw, fh);
      px(g, low, fx, fy + Math.round(fh * 0.6), fw, fh - Math.round(fh * 0.6));
      px(g, '#ffffff', fx + 2, fy + 2, 2, 1);
    }
  }
}

/** A potted plant standing on the floor at x. */
function paintPlant(g: G, x: number): void {
  px(g, '#d9624f', x, FLOOR_Y - 8, 12, 10);
  px(g, '#b5503f', x, FLOOR_Y - 8, 12, 2);
  for (let i = 0; i < 5; i++) {
    const tall = 10 + ((i * 7) % 9);
    px(g, i % 2 ? '#3f9a4f' : '#6cbf5f', x + 1 + i * 2, FLOOR_Y - 8 - tall, 2, tall);
  }
  px(g, '#6cbf5f', x - 2, FLOOR_Y - 18, 4, 2);
  px(g, '#3f9a4f', x + 10, FLOOR_Y - 22, 4, 2);
}

function paintEasel(g: G): void {
  const wood = '#a8743f';
  const dark = '#7a5230';
  // the back leg and the top peg
  px(g, dark, 81, 2, 4, 6);
  for (let i = 0; i < 16; i++) px(g, dark, 82, 88 + i, 3, 1);
  // front legs, splayed onto the floor
  for (let i = 0; i < 18; i++) {
    px(g, wood, 30 - Math.round(i * 0.7), 88 + i, 3, 1);
    px(g, wood, 134 + Math.round(i * 0.7), 88 + i, 3, 1);
  }
  // the ledge the painting rests on
  px(g, dark, 14, 88, 138, 5);
  px(g, wood, 14, 88, 138, 3);
  px(g, '#c48f58', 14, 88, 138, 1);
}

function paintPainting(g: G, t: number, s: PaintLook): void {
  const { x, y } = PAINTING_RECT;
  // canvas edge and a soft shadow
  px(g, '#d9cbb5', x - 1, y - 1, PAINTING_W * ZOOM + 2, PAINTING_H * ZOOM + 2);
  // The glitch: for a third of a second the picture comes apart. Bands slip in both directions,
  // pixels flash the wrong colour, and a scanline runs down it. Short, but not to be missed.
  const since = s.glitchAt === undefined ? -1 : t - s.glitchAt;
  // Nothing flashes or jumps for a player who asked for less motion; the dead pixel still shows.
  const glitch = s.motion && since >= 0 && since < GLITCH_MS;
  const beat = glitch ? Math.floor(since / 48) : 0;
  const line = glitch ? Math.floor((since / GLITCH_MS) * s.painting.height * 1.3) : -1;
  for (let py = 0; py < s.painting.height; py++) {
    const band = (py + beat * 5) % 13;
    const slip = glitch ? (band < 3 ? 3 - beat % 3 : band > 10 ? -2 : 0) : 0;
    for (let pxl = 0; pxl < s.painting.width; pxl++) {
      const c = s.painting.at(pxl, py) ?? 's';
      let colour = PAINT_COLOURS[c] ?? '#ff00ff';
      if (glitch) {
        if (c === 'x') colour = '#ff2bd6';
        else if ((pxl * 13 + py * 7 + beat * 31) % 47 === 0) colour = beat % 2 ? '#ff2bd6' : '#2bf0ff';
        if (py === line || py === line - 1) colour = '#ffffff';
      }
      px(g, colour, x + (pxl + slip) * ZOOM, y + py * ZOOM, ZOOM, ZOOM);
    }
  }
  // The raw canvas shows through the hole: a little weave, and a torn edge all round it,
  // so it reads as a hole and not as a cloud someone painted white.
  for (let py = 0; py < s.painting.height; py++) {
    for (let pxl = 0; pxl < s.painting.width; pxl++) {
      if (s.painting.at(pxl, py) !== HOLE) continue;
      const at = x + pxl * ZOOM;
      const top = y + py * ZOOM;
      if ((pxl + py) % 2 === 0) px(g, '#f6f1e6', at, top, 1, 1);
      if ((pxl * 7 + py * 3) % 11 === 0) px(g, '#d8cab0', at + 1, top + 1, 1, 1);
      // Wherever the paint stops, the canvas frays.
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        if (s.painting.at(pxl + dx, py + dy) === HOLE) continue;
        px(g, '#bda47d', at + (dx > 0 ? ZOOM - 1 : 0), top + (dy > 0 ? ZOOM - 1 : 0), dx === 0 ? ZOOM : 1, dy === 0 ? ZOOM : 1);
      }
    }
  }
}

/** A gilded frame around the painting. It lands crooked; clicks straighten it, like a picture on a wall. */
function paintFrame(g: G, s: PaintLook): void {
  const { x, y, w, h } = PAINTING_RECT;
  const k = 5;
  const gold = '#d9a43a';
  const hi = '#f2cf6a';
  const lo = '#a6741c';
  g.save();
  g.globalAlpha = Math.min(1, s.framed);
  // It drops into place from a little above.
  const drop = (1 - Math.min(1, s.framed)) * -10;
  g.translate(x + w / 2, y + h / 2 + drop);
  g.rotate(s.tilt);
  const L = -w / 2 - k;
  const T = -h / 2 - k;
  const W = w + k * 2;
  const H = h + k * 2;
  const side = (sx: number, sy: number, sw: number, sh: number): void => {
    g.fillStyle = lo;
    g.fillRect(sx, sy, sw, sh);
    g.fillStyle = gold;
    g.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
  };
  side(L, T, W, k);
  side(L, -T - k, W, k);
  side(L, T, k, H);
  side(-L - k, T, k, H);
  g.fillStyle = hi;
  g.fillRect(L + 1, T + 1, W - 2, 1);
  g.fillRect(L + 1, T + 1, 1, H - 2);
  // little ornaments in the corners
  g.fillStyle = hi;
  for (const [cx, cy] of [[L + 2, T + 2], [-L - 4, T + 2], [L + 2, -T - 4], [-L - 4, -T - 4]] as const) g.fillRect(cx, cy, 2, 2);
  g.restore();
}

/** An inkwell on the floor with a white quill standing in it. */
function paintInkwell(g: G, withQuill: boolean): void {
  const { x, y } = QUILL_RECT;
  const base = y + 36;
  // the well: a squat dark glass pot with a shine
  px(g, '#2b2b3a', x + 4, base - 8, 12, 8);
  px(g, '#3f3f55', x + 5, base - 8, 10, 7);
  px(g, '#2b2b3a', x + 6, base - 10, 8, 2);
  px(g, '#6b6b85', x + 6, base - 7, 2, 4);
  px(g, '#1b1b26', x + 7, base - 10, 6, 1);
  if (!withQuill) return;
  // the quill: shaft from the ink up and to the right, a white feather along it
  for (let i = 0; i < 26; i++) {
    const qx = x + 10 + Math.round(i * 0.35);
    const qy = base - 10 - i;
    px(g, i < 3 ? '#2b2b3a' : '#d8cfc2', qx, qy, 1, 1);
    if (i > 6) {
      const vane = Math.round(Math.sin(((i - 6) / 20) * Math.PI) * 4);
      px(g, '#fffdf8', qx - vane, qy, vane, 1);
      px(g, '#ece4d8', qx + 1, qy, Math.max(1, vane - 1), 1);
    }
  }
}

/** The paint tin: a round can with a rim, a bail handle, blue paint over its lip, and the brush. */
/**
 * The undo arrow, hanging on the wall like the one in every drawing program. It is the only
 * promise this scene makes, and it is a lie: a click pulls it off its nail and it falls to the
 * floor, where it stays. The player finds out there is no way back by reaching for one.
 */
function paintUndo(g: G, t: number, s: PaintLook): void {
  const { x, y, w } = UNDO_RECT;
  const falling = s.undoFellAt !== undefined;
  const since = falling ? t - (s.undoFellAt ?? 0) : 0;
  const land = FLOOR_Y + 2;
  let at = y;
  let lean = 0;
  if (falling) {
    const k = Math.min(1, since / UNDO_FALL_MS);
    at = Math.round(y + (land - y) * k * k);
    // It drifts away from the easel's leg as it goes, so it lands clear of the inkwell.
    lean = Math.round(k * 14);
    // One small bounce as it hits the boards.
    if (since > UNDO_FALL_MS && since < UNDO_FALL_MS + 160) at -= Math.round(Math.sin(((since - UNDO_FALL_MS) / 160) * Math.PI) * 3);
  }
  const lying = falling && since > UNDO_FALL_MS + 160;
  // the nail it hung on, still in the wall
  px(g, '#b09a7c', x + w / 2 - 1, y - 3, 2, 2);
  if (lying) {
    // on its face on the floorboards, with its own little shadow
    px(g, 'rgba(90, 60, 30, 0.25)', x + 1, land + 9, w + 3, 2);
    px(g, '#5b6b7a', x + lean, land + 3, w + 2, 7);
    px(g, '#9fb0c0', x + lean + 1, land + 4, w, 5);
    px(g, '#7d8c9c', x + lean + 3, land + 6, 6, 2);
    return;
  }
  px(g, '#5b6b7a', x + lean, at, w, 18);
  px(g, '#9fb0c0', x + lean + 1, at + 1, w - 2, 16);
  px(g, '#c3d0dc', x + lean + 1, at + 1, w - 2, 1);
  // the arrow itself: pointing back the way the player came, then curling away
  drawUndoArrow(g, x + lean + 4, at + 4);
}

/** The ↶ of every drawing program, eleven pixels across. */
const UNDO_ARROW: readonly string[] = [
  '..#........',
  '.##........',
  '###########',
  '.##.......#',
  '..#.......#',
  '..........#',
  '......#####',
];

function drawUndoArrow(g: G, x: number, y: number): void {
  UNDO_ARROW.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') px(g, '#3b4552', x + rx, y + ry, 1, 1);
  });
}

/**
 * The tin of blue, open, with the brush standing in it. The paint has to be the first thing the
 * eye finds: the whole top of the tin is blue, it has run down the outside, and there is a smear
 * of it on the floor. A grey tin with a thin blue line read as a tin of nothing.
 */
function paintBucket(g: G, brushTaken: boolean): void {
  const { x, y, w } = BUCKET_RECT;
  const top = y + 16;
  const bottom = y + 42;
  const blue = '#4f9fd8';
  const blueHi = '#7ec8f0';
  const blueLo = '#2f7fd6';
  // a smear of blue on the floor, as if the tin had been put down in a hurry
  px(g, blueLo, x - 5, bottom + 1, 11, 2);
  px(g, blue, x - 4, bottom, 9, 2);
  px(g, blueHi, x - 2, bottom, 3, 1);
  // shadow under the tin
  px(g, 'rgba(90, 60, 30, 0.25)', x + 2, bottom - 1, w - 4, 2);
  // the tin: a straight metal body, lighter down its left side
  px(g, '#5b6b7a', x + 1, top + 2, w - 2, bottom - top - 2);
  px(g, '#9fb0c0', x + 2, top + 2, w - 4, bottom - top - 3);
  px(g, '#c3d0dc', x + 4, top + 3, 3, bottom - top - 7);
  px(g, '#7d8c9c', x + w - 7, top + 3, 3, bottom - top - 7);
  // the paint has run over the lip and down the side
  px(g, blue, x + w - 10, top + 2, 3, 11);
  px(g, blueHi, x + w - 10, top + 2, 1, 9);
  px(g, blue, x + w - 11, top + 12, 4, 3);
  // a label, low enough that the paint above it stays the loudest thing
  px(g, '#f7b6c6', x + 2, top + 15, w - 4, 7);
  px(g, '#ed93b1', x + 2, top + 21, w - 4, 1);
  px(g, '#ffffff', x + 8, top + 17, 10, 1);
  px(g, '#ffffff', x + 9, top + 19, 8, 1);
  // the open top: the whole mouth of the tin is paint
  px(g, '#3b4552', x, top - 3, w, 6);
  px(g, '#d5dee8', x + 1, top - 3, w - 2, 1);
  px(g, blueLo, x + 2, top - 2, w - 4, 5);
  px(g, blue, x + 3, top - 2, w - 6, 4);
  px(g, blueHi, x + 5, top - 2, 7, 1);
  px(g, blueHi, x + w - 13, top, 4, 1);
  px(g, blueHi, x + 6, top + 1, 3, 1);
  // the brush standing in the paint, handle up
  if (!brushTaken) paintBrush(g, BRUSH_HOME[0], BRUSH_HOME[1], true);
  // the bail handle, an arc over the top
  for (let i = 0; i <= w - 4; i++) {
    const hx = x + 2 + i;
    const hy = top - 3 - Math.round(Math.sin((i / (w - 4)) * Math.PI) * 8);
    px(g, '#3b4552', hx, hy, 1, 1);
  }
}

function paintBrush(g: G, tx: number, ty: number, upright = false): void {
  const tipX = Math.round(tx);
  const tipY = Math.round(ty);
  if (upright) {
    // bristles in the paint, then a metal ferrule, then a long wooden handle
    px(g, '#2f7fd6', tipX - 2, tipY - 3, 5, 4);
    px(g, '#7ec8f0', tipX - 1, tipY - 3, 2, 3);
    px(g, '#9aa0ad', tipX - 2, tipY - 8, 5, 5);
    px(g, '#d5dae2', tipX - 2, tipY - 8, 5, 1);
    px(g, '#c9c9d1', tipX - 1, tipY - 7, 1, 3);
    px(g, '#8a5a3b', tipX - 1, tipY - 26, 3, 18);
    px(g, '#b07a48', tipX - 1, tipY - 26, 1, 18);
    px(g, '#5a3a22', tipX - 1, tipY - 26, 3, 1);
    return;
  }
  // held: tilted, bristles down-left, handle up-right
  px(g, '#4f9fd8', tipX, tipY, 2, 2);
  px(g, '#7ec8f0', tipX + 1, tipY - 2, 3, 3);
  px(g, '#c9c9d1', tipX + 3, tipY - 5, 3, 3);
  for (let i = 0; i < 12; i++) px(g, i % 4 === 0 ? '#b07a48' : '#8a5a3b', tipX + 5 + Math.round(i * 0.6), tipY - 6 - i, 2, 1);
}

/** A four-pointed twinkle that grows and fades, saying "here". */
function twinkle(g: G, x: number, y: number, t: number): void {
  const cycle = t % 1400;
  if (cycle > 800) return;
  const size = cycle < 400 ? Math.round((cycle / 400) * 4) : Math.round(((800 - cycle) / 400) * 4);
  if (size <= 0) return;
  px(g, '#fff6c8', x, y - size, 1, size * 2 + 1);
  px(g, '#fff6c8', x - size, y, size * 2 + 1, 1);
  px(g, '#ffd23f', x, y - 1, 1, 3);
  px(g, '#ffd23f', x - 1, y, 3, 1);
  px(g, '#ffffff', x, y, 1, 1);
}
