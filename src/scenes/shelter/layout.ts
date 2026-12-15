import type { ShelterPath, TaskId } from '../../content/shelter.ts';
import type { Rect } from '../../pixel/stage.ts';

/** How far a thing drawn for the wide picture is moved to its place in the tall one. */
export interface Shift {
  readonly x: number;
  readonly y: number;
}

/** Where the assistant stands: its left edge, and the line its feet are on. */
export interface Spot {
  readonly x: number;
  readonly ground: number;
}

/**
 * The shelter on a phone held upright. Not the wide picture with sky stacked on top: laid out
 * again for a tall screen, like the garden in the first scene. Outside, the rock with the cave
 * stands high on the right, the hut low on the left, and a trodden path forks up to each from
 * where the assistant stands in the snow. Inside, the room has a back wall with things against
 * it and a floor in front with more things on it, so it can be as narrow as a phone.
 *
 * The hut, the cave and every job are still drawn by the wide picture's painters; each is only
 * moved (`Shift`) to its place here, so the two pictures cannot drift apart.
 */
export interface Tall {
  readonly w: number;
  readonly h: number;
  /** Outside: where the hut and the cave are moved to, and what of them can be pressed. */
  readonly hut: Shift;
  readonly cave: Shift;
  readonly hutRect: Rect;
  readonly caveRect: Rect;
  /** Where the snow starts; above it is the sky with far mountains. */
  readonly snowY: number;
  readonly start: Spot;
  readonly spots: Record<ShelterPath, Spot>;
  readonly moon: { readonly x: number; readonly y: number };
  /** Inside: where the back wall meets the floor. */
  readonly back: number;
  /** Where each job (and the hut's window) is moved to inside. */
  readonly shift: Record<TaskId | 'window', Shift>;
  readonly inside: Record<ShelterPath, Spot>;
}

/** The tall picture is designed this size; a phone of another shape adds wall and sky round it. */
const DESIGN_W = 112;
const DESIGN_H = 204;

/** The wide picture's own places (see art.ts and inside.ts), which the shifts are taken from. */
const WIDE_HUT: Rect = { x: 4, y: 28, w: 62, h: 58 };
const WIDE_CAVE: Rect = { x: 98, y: 34, w: 62, h: 52 };

export function tallLayout(ratio: number): Tall {
  const w = Math.max(DESIGN_W, Math.round(DESIGN_H * ratio));
  const h = Math.max(DESIGN_H, Math.round(w / ratio));
  // Extra width splits evenly to both sides; extra height is sky (outside) and wall (inside).
  const ox = Math.round((w - DESIGN_W) / 2);
  const oy = h - DESIGN_H;
  const shift = (x: number, y: number): Shift => ({ x: x + ox, y: y + oy });
  const spot = (x: number, ground: number): Spot => ({ x: x + ox, ground: ground + oy });
  const hut = shift(-6, 91);
  const cave = shift(-51, 36);
  return {
    w,
    h,
    hut,
    cave,
    hutRect: { x: Math.max(0, WIDE_HUT.x + hut.x), y: WIDE_HUT.y + hut.y, w: 58, h: WIDE_HUT.h },
    caveRect: { x: WIDE_CAVE.x + cave.x, y: WIDE_CAVE.y + cave.y, w: WIDE_CAVE.w, h: WIDE_CAVE.h },
    snowY: 104 + oy,
    // Right of the middle: its words hang over the open snow, not over the hut.
    start: spot(70, 192),
    spots: { hut: spot(22, 177), cave: spot(68, 121) },
    moon: { x: Math.round(w * 0.74), y: 20 + Math.round(oy / 2) },
    back: 118 + oy,
    shift: {
      stove: shift(-34, 36),
      window: shift(32, 34),
      door: shift(-46, 36),
      chest: shift(6, 102),
      entrance: shift(-54, 36),
      fur: shift(0, 36),
      fire: shift(-34, 102),
    },
    inside: { hut: spot(36, 184), cave: spot(48, 184) },
  };
}
