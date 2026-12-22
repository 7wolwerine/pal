import { prefersReducedMotion } from './dom.ts';

/**
 * PAL's own face, drawn at 16x16 so there is room to make it cute: a round head,
 * big sparkly eyes and a soft smile. A separate, higher-resolution renderer
 * from the 12x12 cast sprites. It blinks on its own and can switch between a
 * neutral mood, a happy one, and the true face kept for the end.
 *
 * The true face is an angler fish in PAL's skin: the same round head, pink gone
 * dead, a maw full of teeth wall to wall, two small red eyes, and on a stalk
 * from its crown the bait it has dangled all game, a little beating heart. It
 * never holds still: the bait bobs, and now and then the maw snaps to the old
 * sweet smile, the eyes go out, or the picture tears.
 */
/** 'dark' is the true face, from the crash on: the one dark PAL in the game. */
export type PalMood = 'neutral' | 'happy' | 'sad' | 'dark';

const SIZE = 16;

interface Palette {
  readonly body: string;
  readonly hi: string;
  readonly rim: string;
  readonly eye: string;
  readonly glint: string;
  readonly mouth: string;
  readonly blush: string | null;
}

const SWEET: Palette = {
  body: '#f4a6c6',
  hi: '#ffd4e6',
  rim: '#d77ba2',
  eye: '#53304a',
  glint: '#ffffff',
  mouth: '#c05a86',
  blush: '#ff9ab5',
};

/** The sweet face as the true one wears it: every colour a little dead. */
const MASK: Palette = {
  body: '#b99ac0',
  hi: '#d8c2dc',
  rim: '#2b2052',
  eye: '#140c24',
  glint: '#ece6b4',
  mouth: '#140c24',
  blush: '#8c1838',
};

/** What the true face is doing this instant, besides dangling its bait. */
type Quirk = 'none' | 'shut' | 'dim' | 'mask';

/** The angler's colours: PAL's pink, dead; a black maw and yellowed teeth; the bait's red. */
const ANGLER = {
  body: '#b99ac0',
  hi: '#d8c2dc',
  rim: '#2b2052',
  blush: '#8c1838',
  maw: '#000000',
  tooth: '#f2ead0',
  eye: '#d0142c',
  stalk: '#7a5a86',
  heart: '#ff4d7a',
  heartHi: '#ff8fa3',
  glow: 'rgba(255, 120, 150, 0.45)',
} as const;

/**
 * The true face at time `t` (ms): the head low on the canvas so the stalk has room, the maw,
 * the eyes, and the bait bobbing on its line, its heart beating once a second.
 */
function paintTrueFace(g: CanvasRenderingContext2D, quirk: Quirk, t: number): void {
  g.clearRect(0, 0, SIZE, SIZE);
  const a = ANGLER;
  const cx = 8;
  const cy = 10.4;
  const r = 6.6;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r - 1.1) dot(g, x - cx + (y - cy) < -4.5 ? a.hi : a.body, x, y);
      else if (d <= r) dot(g, a.rim, x, y);
    }
  }
  if (quirk === 'shut') {
    // For an instant the maw closes into the old smile.
    for (const [x, y] of [[5, 12], [6, 13], [7, 13], [8, 13], [9, 13], [10, 12]] as const) dot(g, a.maw, x, y);
  } else {
    g.fillStyle = a.maw;
    g.fillRect(3, 11, 10, 3);
    for (let x = 3; x <= 12; x += 2) dot(g, a.tooth, x, 11);
    for (let x = 4; x <= 12; x += 2) dot(g, a.tooth, x, 13);
  }
  dot(g, a.blush, 3, 10);
  dot(g, a.blush, 12, 10);
  if (quirk !== 'dim') {
    dot(g, a.eye, 5, 8);
    dot(g, a.eye, 11, 8);
  }
  // The stalk from the crown, over to the left and down to the bait.
  const bob = Math.round((Math.sin(t / 420) + 1) / 2);
  const ly = 2 + bob;
  for (const [x, y] of [[8, 4], [8, 3], [8, 2], [7, 1], [6, 1], [5, 1], [4, 1], [3, 1]] as const) dot(g, a.stalk, x, y);
  for (let y = 2; y < ly; y++) dot(g, a.stalk, 3, y);
  const beat = t % 1000 < 140;
  for (const [x, y] of [[2, ly], [4, ly], [2, ly + 1], [3, ly + 1], [4, ly + 1], [3, ly + 2]] as const) dot(g, a.heart, x, y);
  dot(g, a.heartHi, 3, ly + 1);
  if (beat) for (const [x, y] of [[1, ly], [5, ly], [3, ly + 3]] as const) dot(g, a.glow, x, y);
}

const TEAR_INKS = ['#3dff8b', '#ff2a4d', '#ece6b4', '#140c24'] as const;

/** Tears a couple of pixel rows sideways and drops a few wrong pixels in. */
function tear(g: CanvasRenderingContext2D): void {
  const pick = (n: number): number => Math.floor(Math.random() * n);
  for (let i = 1 + pick(2); i > 0; i--) {
    const y = 2 + pick(12);
    const rows = 1 + pick(2);
    const dx = (pick(2) ? 1 : -1) * (1 + pick(2));
    const strip = g.getImageData(0, y, SIZE, rows);
    g.clearRect(0, y, SIZE, rows);
    g.putImageData(strip, dx, y);
  }
  for (let i = 2 + pick(3); i > 0; i--) dot(g, TEAR_INKS[pick(TEAR_INKS.length)] ?? '#140c24', 2 + pick(12), 2 + pick(12));
}

/** A 3-wide, 4-tall rounded eye with a highlight, its top-left at (x, y). */
const EYE_PIXELS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [1, 3],
] as const;

function dot(g: CanvasRenderingContext2D, colour: string, x: number, y: number): void {
  g.fillStyle = colour;
  g.fillRect(x, y, 1, 1);
}

function paintEye(g: CanvasRenderingContext2D, p: Palette, x: number, y: number): void {
  for (const [dx, dy] of EYE_PIXELS) dot(g, p.eye, x + dx, y + dy);
  dot(g, p.glint, x, y + 1);
}

function paint(g: CanvasRenderingContext2D, mood: PalMood, blink: boolean, quirk: Quirk = 'none', t = 0): void {
  // For one frame the old sweet smile is back, in the wrong colours: the mask, held up again.
  if (mood === 'dark' && quirk === 'mask') return paintFace(g, 'happy', false, MASK);
  if (mood === 'dark') return paintTrueFace(g, quirk, t);
  paintFace(g, mood, blink, SWEET);
}

function paintFace(g: CanvasRenderingContext2D, mood: PalMood, blink: boolean, p: Palette): void {
  g.clearRect(0, 0, SIZE, SIZE);

  // Round head: a filled pixel circle with a soft rim and a top-left highlight.
  const cx = 7.5;
  const cy = 8;
  const r = 7.3;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r - 1.1) dot(g, x - cx + (y - cy) < -4.5 ? p.hi : p.body, x, y);
      else if (d <= r) dot(g, p.rim, x, y);
    }
  }

  // Eyes, or a gentle closed line while blinking.
  if (blink) {
    for (const x of [4, 9]) {
      dot(g, p.eye, x, 8);
      dot(g, p.eye, x + 1, 8);
      dot(g, p.eye, x + 2, 8);
    }
  } else {
    paintEye(g, p, 4, 6);
    paintEye(g, p, 9, 6);
  }

  if (p.blush) {
    g.fillStyle = p.blush;
    g.fillRect(3, 10, 2, 1);
    g.fillRect(11, 10, 2, 1);
  }

  // Mouth.
  g.fillStyle = p.mouth;
  if (mood === 'sad') {
    // A wobbly frown and a fat tear.
    for (const [x, y] of [
      [6, 12],
      [7, 11],
      [8, 11],
      [9, 12],
    ] as const) {
      g.fillRect(x, y, 1, 1);
    }
    g.fillStyle = '#7fb2e5';
    g.fillRect(4, 10, 1, 2);
    g.fillRect(4, 12, 2, 1);
  } else if (mood === 'happy') {
    // An open, curved smile with a hint of tongue.
    for (const [x, y] of [
      [5, 11],
      [6, 12],
      [7, 12],
      [8, 12],
      [9, 12],
      [10, 11],
    ] as const) {
      g.fillRect(x, y, 1, 1);
    }
    dot(g, p.blush ?? p.mouth, 8, 13);
  } else {
    // A small, content curve.
    for (const [x, y] of [
      [6, 11],
      [7, 12],
      [8, 12],
      [9, 11],
    ] as const) {
      g.fillRect(x, y, 1, 1);
    }
  }
}

export interface PalFace {
  readonly el: HTMLCanvasElement;
  setMood(mood: PalMood): void;
  /** Stops the blink loop; call before discarding the face. */
  stop(): void;
}

export function createPalFace(initial: PalMood = 'neutral'): PalFace {
  const el = document.createElement('canvas');
  el.width = SIZE;
  el.height = SIZE;
  el.className = 'sprite';
  el.setAttribute('aria-hidden', 'true');
  const g = el.getContext('2d');
  if (g) g.imageSmoothingEnabled = false;

  let mood = initial;
  let blinkTimer = 0;
  let openTimer = 0;
  let twitchTimer = 0;

  const draw = (blink: boolean): void => {
    if (g) paint(g, mood, blink);
  };

  const scheduleBlink = (): void => {
    blinkTimer = window.setTimeout(() => {
      // The true face never blinks; it twitches instead.
      if (mood === 'dark') return scheduleBlink();
      draw(true);
      openTimer = window.setTimeout(() => {
        draw(false);
        scheduleBlink();
      }, 130);
    }, 1800 + Math.random() * 2800);
  };

  /** The true face cannot hold still: the bait bobs and beats, and now and then a tic or a tear. */
  const twitch = (): void => {
    window.clearTimeout(twitchTimer);
    if (mood !== 'dark' || !motion) return;
    const roll = Math.random();
    const quirk: Quirk = roll < 0.04 ? 'shut' : roll < 0.08 ? 'dim' : roll < 0.1 ? 'mask' : 'none';
    if (g) {
      paint(g, 'dark', false, quirk, performance.now());
      if (Math.random() < 0.05) tear(g);
    }
    twitchTimer = window.setTimeout(twitch, quirk === 'none' ? 90 : 110 + Math.random() * 90);
  };

  const motion = !prefersReducedMotion();
  draw(false);
  if (motion) {
    scheduleBlink();
    twitch();
  }

  return {
    el,
    setMood(next) {
      mood = next;
      draw(false);
      twitch();
    },
    stop() {
      window.clearTimeout(blinkTimer);
      window.clearTimeout(openTimer);
      window.clearTimeout(twitchTimer);
    },
  };
}

const stills = new Map<string, HTMLCanvasElement>();

/** A static (non-blinking) 16x16 face, cached per mood, for drawing into scenes. */
export function palFaceImage(mood: PalMood): HTMLCanvasElement {
  const cached = stills.get(mood);
  if (cached) return cached;
  const el = document.createElement('canvas');
  el.width = SIZE;
  el.height = SIZE;
  const g = el.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = false;
    paint(g, mood, false);
  }
  stills.set(mood, el);
  return el;
}
