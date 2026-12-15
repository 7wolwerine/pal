import type { ShelterPath } from '../../content/shelter.ts';
import type { View } from '../../pixel/frame.ts';
import { px, type Rect } from '../../pixel/stage.ts';
import { mix, type ShelterModel } from './model.ts';
import type { Tall } from './layout.ts';

type G = CanvasRenderingContext2D;

export const STAGE_W = 160;
export const STAGE_H = 100;
export const GROUND_Y = 84;

export const HUT_RECT: Rect = { x: 4, y: 28, w: 62, h: 58 };
export const CAVE_RECT: Rect = { x: 98, y: 34, w: 62, h: 52 };
/** Where the assistant stands: in the middle, at the hut's door, or in the cave. */
export const SPOT = { start: 76, hut: 56, cave: 104 } as const;

const COLD = { sky: '#141c33', skyLow: '#2a3557', snow: '#d9e2ee', snowShade: '#b8c4d6', rock: '#4a5266', rockHi: '#5f6880' };
const WARM = { sky: '#2a2148', skyLow: '#5a3d6b', snow: '#f1e6e8', snowShade: '#d8c8d0', rock: '#5f5468', rockHi: '#7a6a80' };

/** Enough flakes for the widest picture; a smaller one shows as many as fill it as thickly. */
const SNOW = Array.from({ length: 360 }, (_, i) => ({ x: (i * 37) % 397, y: (i * 53) % 251, v: 0.02 + ((i * 7) % 10) / 450 }));

export const DRAWN: View = { x: 0, y: 0, w: STAGE_W, h: STAGE_H };

export interface ShelterLook {
  readonly model?: ShelterModel;
  /** Shown warmth, eased towards the model's. */
  readonly warmth: number;
  readonly done: boolean;
  readonly motion: boolean;
  readonly view?: View;
  /** Upright on a phone: laid out tall (see layout.ts). */
  readonly tall?: Tall;
}

export function paintShelter(g: G, t: number, s: ShelterLook): void {
  if (s.tall) {
    paintShelterTall(g, t, s, s.tall);
    return;
  }
  const w = s.warmth;
  const c = (k: keyof typeof COLD): string => mix(COLD[k], WARM[k], w * 0.6);
  const time = s.motion ? t : 0;
  const path: ShelterPath | undefined = s.model?.path;
  const doneOf = (id: string): number => {
    if (!s.model) return 0;
    const j = s.model.jobs.find((x) => x.id === id);
    return j ? j.done / j.knocks : 0;
  };

  const v = s.view ?? DRAWN;
  const right = v.x + v.w;
  const bottom = v.y + v.h;
  /** How many times the drawn picture's area the canvas is: stars and flakes keep their density. */
  const room = (v.w * v.h) / (STAGE_W * STAGE_H);

  // Sky and stars.
  px(g, c('sky'), v.x, v.y, v.w, 60 - v.y);
  px(g, c('skyLow'), v.x, 46, v.w, 38);
  const stars = Math.round(18 * room);
  for (let i = 0; i < stars; i++) {
    if ((i * 13 + Math.floor(time / 900)) % 7 === 0) continue;
    px(g, '#e8ecf6', v.x + ((i * 41) % v.w), v.y + ((i * 17) % (40 - v.y)), 1, 1);
  }
  paintCrescent(g, 82, 12, c('sky'));

  // Snowy ground.
  px(g, c('snow'), v.x, GROUND_Y - 4, v.w, bottom - GROUND_Y + 4);
  px(g, c('snowShade'), v.x, GROUND_Y - 4, v.w, 1);
  const drifts = Math.round((10 * v.w * (bottom - GROUND_Y)) / (STAGE_W * (STAGE_H - GROUND_Y)));
  for (let i = 0; i < drifts; i++) px(g, c('snowShade'), v.x + ((i * 53) % v.w), 88 + ((i * 7) % (bottom - 89)), 6, 1);

  // Snowy pines out to the left, past the hut, when the picture reaches that far.
  for (let x = -14; x > v.x - 10; x -= 23) paintPine(g, x, GROUND_Y - 2 + ((x * 7) % 3), 18 + ((-x * 5) % 9), c('snow'));

  paintHut(g, time, s, path === 'hut', doneOf);
  paintCave(g, time, s, path === 'cave', doneOf, right);

  // Snow, thinning out as it warms up.
  const flakes = Math.min(SNOW.length, Math.round(90 * room * Math.max(0.15, 1 - w)));
  for (let i = 0; i < flakes; i++) {
    const f = SNOW[i];
    if (!f) continue;
    px(g, '#ffffff', v.x + ((f.x + time * f.v * 1.5) % v.w), v.y + ((f.y + time * f.v * 2.4) % v.h), 1, 1);
  }
}

/**
 * The shelter upright: a tall night sky with far mountains, the rock with the cave high on the
 * right, the hut low on the left, and a trodden path forking up to each through deep snow.
 */
function paintShelterTall(g: G, t: number, s: ShelterLook, L: Tall): void {
  const w = s.warmth;
  const c = (k: keyof typeof COLD): string => mix(COLD[k], WARM[k], w * 0.6);
  const time = s.motion ? t : 0;
  const path: ShelterPath | undefined = s.model?.path;
  const doneOf = (id: string): number => {
    if (!s.model) return 0;
    const j = s.model.jobs.find((x) => x.id === id);
    return j ? j.done / j.knocks : 0;
  };
  const snow = L.snowY;

  // Sky, stars, the moon, and a range of far mountains along the bottom of the sky.
  px(g, c('sky'), 0, 0, L.w, snow);
  px(g, c('skyLow'), 0, snow - 40, L.w, 40);
  for (let i = 0; i < 40; i++) {
    if ((i * 13 + Math.floor(time / 900)) % 7 === 0) continue;
    px(g, '#e8ecf6', (i * 41) % L.w, (i * 17) % Math.max(1, snow - 44), 1, 1);
  }
  paintCrescent(g, L.moon.x, L.moon.y, c('sky'));
  const far = mix(c('skyLow'), c('sky'), 0.45);
  for (let x = 0; x < L.w; x++) {
    const peak = snow - 30 + Math.round(6 * Math.sin(x / 13) + 4 * Math.sin(x / 5.3 + 1) + 2 * Math.sin(x / 2.7));
    px(g, far, x, peak, 1, snow - peak);
    if (peak < snow - 32) px(g, '#c9d3e4', x, peak, 1, 2);
  }

  // Deep snow, with drifts.
  px(g, c('snow'), 0, snow, L.w, L.h - snow);
  px(g, c('snowShade'), 0, snow, L.w, 1);
  for (let i = 0; i < 16; i++) px(g, c('snowShade'), (i * 53) % L.w, snow + 6 + ((i * 29) % (L.h - snow - 8)), 6, 1);
  paintPine(g, 8, snow + 8, 26, c('snow'));
  paintPine(g, L.w - 7, L.h - 4, 34, c('snow'));

  // The trodden path: up from where the assistant stands, forking to the hut door and the cave.
  const from = { x: L.start.x + 12, y: L.start.ground };
  const fork = { x: from.x, y: from.y - 12 };
  const toHut = { x: L.hut.x + 44, y: L.spots.hut.ground };
  const toCave = { x: L.cave.x + 131, y: L.spots.cave.ground };
  for (const [a, b] of [[from, fork], [fork, toHut], [fork, toCave]] as const) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
      const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
      px(g, c('snowShade'), x - 3, y - 1, 7, 2);
      if (i % 2 === 0) px(g, '#9eabc0', x - 1 + (i % 4 === 0 ? -2 : 2), y - 1, 2, 1);
    }
  }

  // The rock and cave first, then the hut in front of its foot. Upright the rock stands alone, so
  // its left side slopes down to the snow instead of ending in a straight cut.
  const rock = mix(COLD.rock, WARM.rock, w * 0.6);
  const foot = L.cave.y + GROUND_Y;
  const edge = L.cave.x + 98;
  for (let i = 0; i < 16; i++) {
    const tall = Math.round(i * 2.4);
    px(g, rock, edge - 16 + i, foot - tall, 1, tall);
    if (i % 3 === 0) px(g, '#e3eaf3', edge - 16 + i, foot - tall - 1, 3, 1);
  }
  g.save();
  g.translate(L.cave.x, L.cave.y);
  paintCave(g, time, s, path === 'cave', doneOf, L.w - L.cave.x);
  g.restore();
  g.save();
  g.translate(L.hut.x, L.hut.y);
  paintHut(g, time, s, path === 'hut', doneOf);
  g.restore();

  // Snow falling, thinning out as it warms up.
  const flakes = Math.min(SNOW.length, Math.round(140 * Math.max(0.15, 1 - w)));
  for (let i = 0; i < flakes; i++) {
    const f = SNOW[i];
    if (!f) continue;
    px(g, '#ffffff', (f.x + time * f.v * 1.5) % L.w, (f.y + time * f.v * 2.4) % L.h, 1, 1);
  }
}

/** A dark pine standing on the snow at (x, foot), `tall` pixels high, its branches snowy. */
function paintPine(g: G, x: number, foot: number, tall: number, snow: string): void {
  px(g, '#3b2a20', x - 1, foot - 3, 3, 3);
  for (let row = 0; row < tall - 3; row++) {
    const half = Math.round(1 + ((row % 6) + row / 3) * 0.55);
    const y = foot - tall + row;
    px(g, '#1f3a34', x - half, y, half * 2 + 1, 1);
    if (row % 6 === 0) px(g, snow, x - half, y, half * 2 + 1, 1);
  }
}

function paintHut(g: G, t: number, s: ShelterLook, chosen: boolean, doneOf: (id: string) => number): void {
  const wood = '#6b4a36';
  const woodHi = '#86603f';
  const woodLo = '#4f3426';
  // walls of planks
  px(g, woodLo, 11, 50, 50, 35);
  for (let y = 51; y < 85; y += 4) {
    px(g, wood, 12, y, 48, 3);
    px(g, woodHi, 12, y, 48, 1);
  }
  // roof, with snow on top
  for (let row = 0; row < 22; row++) {
    const half = 6 + row * 1.45;
    px(g, row % 3 === 0 ? woodLo : '#5a3d2c', 36 - half, 29 + row, half * 2, 1);
  }
  for (let row = 0; row < 4; row++) px(g, s.done && chosen ? '#f1e6e8' : '#e3eaf3', 34 - row * 2, 28 + row, 4 + row * 4, 1);
  // chimney
  px(g, woodLo, 46, 30, 6, 10);
  // the roof hole closes plank by plank
  const roof = doneOf('roof');
  const planks = Math.round(roof * 3);
  for (let i = 0; i < 3; i++) {
    const x = 26 + i * 5;
    if (i >= planks) px(g, '#0b0f1c', x, 38, 5, 8);
    else {
      px(g, '#a0703f', x, 38, 5, 8);
      px(g, '#c58c52', x, 38, 5, 1);
    }
  }
  // window: shards, then glass that glows once it is warm inside
  const win = doneOf('window');
  px(g, woodLo, 14, 56, 15, 13);
  if (win >= 1) {
    const glow = chosen && s.done;
    px(g, glow ? '#ffd98a' : '#a6dcef', 15, 57, 13, 11);
    px(g, woodLo, 21, 57, 1, 11);
    px(g, woodLo, 15, 62, 13, 1);
  } else {
    px(g, '#11141f', 15, 57, 13, 11);
    px(g, '#8a93a8', 15, 57, 3, 2);
    px(g, '#8a93a8', 24, 64, 4, 4);
    if (win > 0) px(g, '#a6dcef', 15, 57, Math.round(13 * win), 11);
  }
  // door: hanging off, lifted step by step, then shut
  const door = doneOf('door');
  px(g, '#0b0f1c', 37, 63, 14, 22);
  const lean = Math.round((1 - door) * 6);
  for (let row = 0; row < 21; row++) {
    const shift = Math.round((row / 21) * lean);
    px(g, door >= 1 ? '#8a5a3c' : '#5a4030', 38 + shift, 64 + row, 12, 1);
  }
  if (door >= 1) px(g, '#ffd23f', 47, 74, 2, 2);
  // smoke from the chimney, and warm light, once it is all fixed
  if (chosen && s.done) {
    for (let i = 0; i < 4; i++) {
      const age = (t / 30 + i * 9) % 36;
      g.globalAlpha = Math.max(0, 0.7 - age / 40);
      px(g, '#f4f4f4', 48 + Math.round(Math.sin((age + i) / 5) * 2), 28 - age, 3, 3);
      g.globalAlpha = 1;
    }
  }
}

function paintCave(g: G, t: number, s: ShelterLook, chosen: boolean, doneOf: (id: string) => number, right = STAGE_W): void {
  const rock = mix(COLD.rock, WARM.rock, s.warmth * 0.6);
  const rockHi = mix(COLD.rockHi, WARM.rockHi, s.warmth * 0.6);
  // the rock: a lumpy mound, which goes on rising past the cave as far as the picture reaches
  const top = (x: number): number => {
    const u = x - 98;
    const climb = x > 160 ? Math.round((x - 160) * 0.35) : 0;
    return Math.max(4, 38 + Math.round(6 * Math.sin(u / 9) + 4 * Math.sin(u / 4)) - climb);
  };
  for (let x = 98; x < right; x++) {
    px(g, rock, x, top(x), 1, GROUND_Y - top(x));
    px(g, rockHi, x, top(x), 1, 2);
  }
  // snow on top
  for (let x = 104; x < right - 4; x += 3) px(g, '#e3eaf3', x, top(x) - 1, 3, 2);
  // the dark mouth of the cave
  for (let row = 0; row < 30; row++) {
    const half = Math.round(18 * Math.sqrt(1 - ((29 - row) / 30) ** 2));
    px(g, '#0a0c14', 131 - half, 55 + row, half * 2, 1);
  }
  const fire = doneOf('fire');
  const hearth = doneOf('hearth');
  const wood = doneOf('wood');
  // warm light filling the cave once the fire burns
  if (chosen && fire >= 1) {
    const flick = s.motion ? 0.08 * Math.sin(t / 90) + 0.05 * Math.sin(t / 37) : 0;
    g.globalAlpha = 0.55 + flick;
    for (let row = 0; row < 30; row++) {
      const half = Math.round(18 * Math.sqrt(1 - ((29 - row) / 30) ** 2));
      px(g, '#ff9a3c', 131 - half, 55 + row, half * 2, 1);
    }
    g.globalAlpha = 1;
  }
  // hearth stones: scattered, then in a ring
  const ring = [[122, 81], [126, 79], [131, 78], [136, 79], [140, 81]] as const;
  const scattered = [[114, 82], [124, 83], [146, 80], [119, 79], [143, 83]] as const;
  ring.forEach(([rx, ry], i) => {
    const [sx, sy] = scattered[i] ?? [rx, ry];
    const placed = i < Math.round(hearth * ring.length);
    const x = placed ? rx : sx;
    const y = placed ? ry : sy;
    px(g, '#8a93a8', x, y, 4, 3);
    px(g, '#aab3c4', x, y, 4, 1);
  });
  // a heap of branches: wet ones at the entrance, dry ones at the back
  px(g, '#3a2a20', 142, 76, 10, 2);
  px(g, '#4a3428', 144, 73, 8, 2);
  px(g, '#5a4030', 146, 70, 6, 2);
  // wood laid in the hearth
  if (wood > 0) {
    const logs = Math.round(wood * 3);
    for (let i = 0; i < logs; i++) px(g, '#8a5a3c', 126 + i * 3, 77 - (i % 2), 6, 2);
  }
  // sparks while striking, then flames
  if (fire > 0 && fire < 1 && s.motion && Math.floor(t / 120) % 2 === 0) {
    px(g, '#ffd23f', 130, 73, 1, 1);
    px(g, '#ffef9a', 133, 72, 1, 1);
  }
  if (fire >= 1) {
    const f = s.motion ? Math.floor(t / 110) % 3 : 0;
    px(g, '#e24b2a', 127, 70 - f, 10, 7 + f);
    px(g, '#ff8a2a', 129, 68 - f, 6, 8 + f);
    px(g, '#ffd23f', 131, 71 - (f % 2), 2, 5);
  }
}

/** A crescent moon: a round moon with the sky's colour taking a bite out of its side. */
function paintCrescent(g: G, cx: number, cy: number, sky: string): void {
  for (let y = -5; y <= 5; y++) {
    for (let x = -5; x <= 5; x++) {
      if (x * x + y * y > 25) continue;
      // The bite: a second disc, shifted up and to the right.
      const inBite = (x - 2.6) ** 2 + (y + 1.2) ** 2 <= 19;
      px(g, inBite ? sky : '#f3f0dc', cx + x, cy + y, 1, 1);
    }
  }
  px(g, '#ffffff', cx - 4, cy - 1, 1, 2);
}

/** A four-pointed twinkle that says "here". */
export function paintTwinkle(g: G, x: number, y: number, t: number): void {
  const cycle = t % 1400;
  if (cycle > 800) return;
  const size = cycle < 400 ? Math.round((cycle / 400) * 4) : Math.round(((800 - cycle) / 400) * 4);
  if (size <= 0) return;
  px(g, '#fff6c8', x, y - size, 1, size * 2 + 1);
  px(g, '#fff6c8', x - size, y, size * 2 + 1, 1);
  px(g, '#ffffff', x, y, 1, 1);
}
