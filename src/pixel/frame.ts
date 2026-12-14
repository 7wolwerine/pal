import { pcFrame } from '../ui/pc.ts';
import { isUpright } from '../ui/upright.ts';

/**
 * How big a picture scene is on a computer.
 *
 * It takes the same frame as the computer itself, so stepping between the two is not a change of
 * size. It is not the old picture blown up to fill it: every picture scene is drawn at one pixel
 * size (`k` page pixels to a picture pixel), so the boy, the kitten and BUG are the same size in
 * every scene, and the scene is drawn wider and taller (`w` × `h` picture pixels) to reach the
 * frame's edges — more sky, more wall, more floor around what it was drawn with.
 *
 * Undefined on a phone held upright, where each scene has its own tall layout.
 */
export interface SceneBox {
  /** Picture pixels across and down. */
  readonly w: number;
  readonly h: number;
  /** Page pixels to one picture pixel. */
  readonly k: number;
}

/** About this many picture pixels down the frame: a little bigger than the 100 they were drawn for. */
const ROWS = 118;
/** The widest base any scene is drawn at (the easel), which every box must hold. */
const BASE_W = 176;
const BASE_H = 112;
/** Never taller than this against the width: a scene grows sideways far better than upwards. */
const MAX_TALL = 1 / 1.45;

export function sceneBox(): SceneBox | undefined {
  if (isUpright()) return undefined;
  const f = pcFrame();
  if (!f || f.w < BASE_W * 2 || f.h < BASE_H * 2) return undefined;
  const k = Math.max(2, Math.min(Math.floor(f.h / ROWS), Math.floor(f.w / BASE_W), Math.floor(f.h / BASE_H)));
  // The picture's border (3 page pixels a side) fits inside the frame too.
  const w = Math.floor((f.w - 6) / k);
  const h = Math.min(Math.floor((f.h - 6) / k), Math.round(w * MAX_TALL));
  return { w, h, k };
}

/**
 * Where a picture drawn for `bw` × `bh` sits in a box of `w` × `h`: in the middle across, and down
 * by `down` of the extra height (the rest goes above it).
 */
export function inBox(box: { w: number; h: number }, bw: number, bh: number, down = 0.5): { x: number; y: number } {
  return { x: Math.floor((box.w - bw) / 2), y: Math.floor((box.h - bh) * (1 - down)) };
}

/**
 * A scene drawn for `bw` × `bh` and set in the computer's frame: the canvas size, the pixel size,
 * where the scene's own drawing starts (`origin`, for PixelStage), and the whole canvas in the
 * scene's own coordinates (`view`), for painting the extra room round it. Without a frame it is
 * the scene as drawn.
 */
/** A rectangle of the canvas in a scene's own coordinates. */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Framed {
  readonly w: number;
  readonly h: number;
  readonly k?: number;
  readonly origin: { readonly x: number; readonly y: number };
  readonly view: View;
}

export function framed(bw: number, bh: number, down = 0.5): Framed {
  const box = sceneBox();
  if (!box || box.w < bw || box.h < bh) return { w: bw, h: bh, origin: { x: 0, y: 0 }, view: { x: 0, y: 0, w: bw, h: bh } };
  const at = inBox(box, bw, bh, down);
  return { w: box.w, h: box.h, k: box.k, origin: at, view: { x: -at.x, y: -at.y, w: box.w, h: box.h } };
}
