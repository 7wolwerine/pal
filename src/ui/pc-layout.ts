/**
 * Where everything on the computer's desk goes, for a given size of the page.
 *
 * The PC frame is the desk scene again, drawn in the same picture pixels: the
 * striped wall, the monitor on its stand, the beige case with the hamster's
 * cage on top, keyboard, mouse, fan and mug. Only the monitor's glass is
 * bigger, because PAL's window has to fit in it. All sizes are in picture
 * pixels; `s` is how many CSS pixels one of them takes.
 *
 * The glass has a size of its own that depends on the page only, never on
 * what the window shows, so the window never makes the computer grow.
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Spot {
  readonly x: number;
  readonly y: number;
}

export interface PcLayout {
  /**
   * 'full': the whole desk; 'compact': a phone, only the monitor on the desk's edge;
   * 'short': a low page (a phone on its side), only the glass in a thin bezel, as big as it gets.
   */
  readonly mode: 'full' | 'compact' | 'short';
  /** CSS pixels per picture pixel. */
  readonly s: number;
  /** The whole picture. */
  readonly w: number;
  readonly h: number;
  readonly bezel: Box;
  readonly glass: Box;
  /** Where the desk's top edge is. */
  readonly deskTop: number;
  /** Where the desk's back edge is: behind the monitor, level with the middle of the taskbar. */
  readonly deskBack: number;
  /** One "desktop pixel" of the wallpaper (its icons are drawn in multiples of it), in picture pixels. */
  readonly u: number;
  /** Height of the wallpaper's taskbar, in picture pixels. */
  readonly bar: number;
  /** Width of the wallpaper's start button, with its one-pixel margin, in picture pixels. */
  readonly start: number;
  /**
   * The wallpaper is painted this size and blown up `zoom` times onto the glass:
   * about as many pixels as the desk scene's own screen, so the sun, the tree and
   * the hills come out exactly as there.
   */
  readonly paper: { readonly w: number; readonly h: number; readonly bar: number; readonly zoom: number };
  readonly note: Spot;
  readonly lamp: Spot;
  /** Things on the desk; left out on a phone. */
  readonly tower?: Spot;
  readonly cage?: Spot;
  readonly keyboard?: Spot;
  readonly mouse?: Spot;
  readonly mug?: Spot;
  readonly fan?: Spot;
  /** Where PAL's window stands in the glass, in CSS pixels from the glass's edges. */
  /**
   * Where PAL's window stands in the glass, in CSS pixels. `height` is fixed for the whole game,
   * so the window never grows or shrinks with what it shows; it may reach over the taskbar.
   */
  readonly win: { readonly left: number; readonly top: number; readonly bottom: number; readonly height: number; readonly width: number; readonly zoom: number };
}

/** Room kept free round the picture: the page's gutter, the path of hearts at the top. */
export const GUTTER = 16;
const TOP_ROOM = 56;
const BOTTOM_ROOM = 16;
/** PAL's window is this wide at most. */
/**
 * The window is the same box as a pixel scene (`.scenery` is capped at 760px wide), so moving
 * between the two surfaces is not a change of size: the player looks at one rectangle all game.
 */
export const WIN_W = 760;

/**
 * The case, its cage and the mug are drawn a third over size on the computer's desk
 * and hang half off the picture: near enough to touch, too close to take in at once.
 */
export const PC_BIG = 4 / 3;
const big = (n: number): number => Math.round(n * PC_BIG);

/** Sizes of the things, as in the desk scene, the case and its cage over size. */
const CASE_W = big(30);
const CASE_H = big(64);
const CAGE_H = big(18);
const MUG_W = big(16);
const DESK_FULL = 18;
const DESK_COMPACT = 8;
/** Above the glass: the note sticks out over the bezel. */
const ABOVE_GLASS = 11;
/** Under the glass: the bezel's chin, the stand, then the desk. */
const BELOW_GLASS = 6 + 8;

/** Every picture pixel the full desk adds round the glass. */
// mug and fan on the left (14), the bezel (4 + 4), a gap with the drive in it (11), the case, a margin (7)
const FULL_EXTRA_W = 14 + 8 + 11 + CASE_W + 7;
const FULL_EXTRA_H = ABOVE_GLASS + BELOW_GLASS + DESK_FULL;
const COMPACT_EXTRA_W = 16;
const COMPACT_EXTRA_H = ABOVE_GLASS + BELOW_GLASS + DESK_COMPACT;

/** The glass never gets larger than this (CSS pixels), however big the page. */
const GLASS_MAX_W = 1216;
const GLASS_MAX_H = 640;
/** Wider than this (picture pixels) and the desktop would draw its icons three pixels to one. */
const GW_MAX = 304;
/** The glass the window would like to have (CSS pixels). */
/* What the glass asks for before the desk is allowed to take room. It is not the window's full
   width: on a narrow page the window gives way instead of the desk disappearing altogether. */
const GLASS_WANT_W = 560;
const GLASS_WANT_H = 600;

/**
 * The box every window scene was drawn and written for. A bigger window shows the same scene
 * larger rather than the same drawing stranded in white space.
 */
const ART_W = 480;
const ART_H = 474;

/**
 * How much larger to show it. Not the width's ratio: the window grew much more across than down,
 * and a scene scaled by its width alone would not fit any more — and no window may scroll. So the
 * smaller of the two ratios wins, which is what makes the picture as large as it can be and still
 * whole. Below the drawn size nothing shrinks (the scenes have their own rules for small screens),
 * and twice over is as far as it goes, where the art stops being art and becomes a poster.
 */
function artZoom(w: number, h: number): number {
  return Math.round(clamp(Math.min(w / ART_W, h / ART_H), 1, 2) * 100) / 100;
}

const quarter = (n: number): number => Math.floor(n * 4) / 4;
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/** A page lower than this and wider than tall gets only the glass: every pixel of height goes to the window. */
export const SHORT_H = 560;
/** On a low page the picture sits at the bottom: above it only the path of hearts, under it the gutter. */
const SHORT_TOP = 40;
const SHORT_BOTTOM = 16;
/** The glass of a low page may be wider than the desk's, for the window to put PAL beside the scene. */
const SHORT_GW_MAX = 360;

export function layoutPc(viewW: number, viewH: number): PcLayout {
  // The card's border (3px each side) and its shadow under it are outside the picture.
  if (viewH < SHORT_H && viewW > viewH) return short(Math.max(200, viewW - GUTTER * 2 - 6), Math.max(120, viewH - SHORT_TOP - SHORT_BOTTOM - 10));
  const availW = Math.max(200, viewW - GUTTER * 2 - 6);
  const availH = Math.max(240, viewH - TOP_ROOM - BOTTOM_ROOM - 12);

  // As big as the desk scene, but the glass comes first: the pixels shrink before it does.
  let s = clamp((availH - GLASS_WANT_H) / FULL_EXTRA_H, 3, 4);
  s = Math.min(s, (availW - GLASS_WANT_W) / FULL_EXTRA_W);
  if (s >= 2.5) return full(quarter(s), availW, availH);
  return compact(availW, availH);
}

function full(s: number, availW: number, availH: number): PcLayout {
  const gw = even(Math.min(Math.floor(availW / s) - FULL_EXTRA_W, Math.floor(GLASS_MAX_W / s), GW_MAX));
  const gh = even(Math.min(Math.floor(availH / s) - FULL_EXTRA_H, Math.floor(GLASS_MAX_H / s)));
  const bezel = { x: 14, y: ABOVE_GLASS - 4, w: gw + 8, h: gh + 10 };
  const glass = { x: bezel.x + 4, y: ABOVE_GLASS, w: gw, h: gh };
  const deskTop = bezel.y + bezel.h + 8;
  const right = bezel.x + bezel.w;
  const cx = Math.round(bezel.x + bezel.w / 2);
  const w = gw + FULL_EXTRA_W;
  // Half of it off the right edge; the power button stays on the half that is in.
  const tower = { x: w - Math.round(CASE_W / 2), y: deskTop + 3 - CASE_H };
  const paper = desktop(gw, gh, s);
  // The desk's back edge runs behind the monitor, level with the middle of the taskbar.
  const deskBack = Math.min(deskTop, glass.y + gh - Math.round(paper.bar / 2));
  return {
    mode: 'full',
    s,
    w,
    h: gh + FULL_EXTRA_H,
    bezel,
    glass,
    deskTop,
    deskBack,
    ...paper,
    note: { x: right - 12, y: 1 },
    lamp: { x: right - 6, y: bezel.y + bezel.h - 4 },
    tower,
    cage: { x: tower.x, y: tower.y - CAGE_H },
    // At the very front: only the keyboard's two back rows are in the picture.
    keyboard: { x: cx - 31, y: deskTop + DESK_FULL - 10 },
    mouse: { x: cx + 35, y: deskTop + 7 },
    mug: { x: -Math.round(MUG_W / 2), y: deskTop + 2 },
    // Mostly off the left edge, so only a piece of it peeks in.
    fan: { x: -10, y: deskTop - 12 },
    win: windowPlace(gw, gh, s, paper, true),
  };
}

function compact(availW: number, availH: number): PcLayout {
  const s = quarter(clamp(availW / 200, 2, 4));
  const gw = even(Math.min(Math.floor(availW / s) - COMPACT_EXTRA_W, Math.floor(GLASS_MAX_W / s), GW_MAX));
  const gh = even(Math.max(60, Math.min(Math.floor(availH / s) - COMPACT_EXTRA_H, Math.floor(820 / s))));
  const bezel = { x: 4, y: ABOVE_GLASS - 4, w: gw + 8, h: gh + 10 };
  const glass = { x: bezel.x + 4, y: ABOVE_GLASS, w: gw, h: gh };
  const right = bezel.x + bezel.w;
  const paper = desktop(gw, gh, s);
  return {
    mode: 'compact',
    s,
    w: gw + COMPACT_EXTRA_W,
    h: gh + COMPACT_EXTRA_H,
    bezel,
    glass,
    deskTop: bezel.y + bezel.h + 8,
    deskBack: bezel.y + bezel.h + 8,
    ...paper,
    note: { x: right - 12, y: 1 },
    lamp: { x: right - 6, y: bezel.y + bezel.h - 4 },
    win: windowPlace(gw, gh, s, paper, false),
  };
}

/**
 * A low page: no desk, no stand to speak of, the note on the bezel's corner. Two CSS pixels to a
 * picture pixel keep the bezel thin; the window takes the whole glass, wider than anywhere else.
 */
function short(availW: number, availH: number): PcLayout {
  const s = 2;
  const gw = even(Math.min(Math.floor(availW / s) - 12, Math.floor(GLASS_MAX_W / s), SHORT_GW_MAX));
  const gh = even(Math.max(60, Math.min(Math.floor(availH / s) - 12, Math.floor(GLASS_MAX_H / s))));
  const bezel = { x: 2, y: 2, w: gw + 8, h: gh + 8 };
  const glass = { x: 6, y: 6, w: gw, h: gh };
  const right = bezel.x + bezel.w;
  const paper = desktop(gw, gh, s);
  return {
    mode: 'short',
    s,
    w: gw + 12,
    h: gh + 12,
    bezel,
    glass,
    // The wall goes all the way down; only a stub of the stand shows under the bezel.
    deskTop: gh + 12,
    deskBack: gh + 12,
    ...paper,
    note: { x: right - 12, y: 0 },
    lamp: { x: right - 6, y: bezel.y + bezel.h - 3 },
    win: (() => {
      const w = Math.max(200, gw * s - 16);
      const h = gh * s - 16;
      return { left: 8, top: 8, bottom: 8, height: h, width: w, zoom: artZoom(w, h) };
    })(),
  };
}

const even = (n: number): number => n - (n % 2);

/** The desk scene's screen is this many pixels wide; the wallpaper is drawn for about that. */
const PAPER_W = 90;

type Desktop = Pick<PcLayout, 'u' | 'bar' | 'start' | 'paper'>;

/** The wallpaper's own measures for a glass this size (they follow `wallpaper.ts`). */
function desktop(gw: number, gh: number, s: number): Desktop {
  // A big glass gets the wallpaper painted at half size and doubled, so it keeps the desk's chunky pixels.
  const zoom = gw >= PAPER_W * 1.75 ? 2 : 1;
  const w = gw / zoom;
  const h = gh / zoom;
  const u = Math.max(1, Math.round(w / PAPER_W));
  // A taskbar about as tall as in the desk scene, whatever the pixel size.
  const bar = Math.max(9, Math.round(30 / (s * zoom)));
  const start = Math.max(9, Math.round(w * 0.12)) + 1;
  return { u: u * zoom, bar: bar * zoom, start: start * zoom, paper: { w, h, bar, zoom } };
}

/**
 * Where the window stands in the glass: at the top, so that it only ever grows
 * downwards, clear of the taskbar, and if there is room clear of the desktop
 * icons on the left (two columns of them) so they can still be clicked.
 */
/** The tallest PAL's window gets on a big screen; more would only be empty space. */
/**
 * The tallest the window gets, band included. Set so that on a full-size screen the window ends
 * up the same height it has always been and the room left over is shared more evenly above and
 * below it, rather than piling up under the band.
 */
const WIN_MAX_H = 640;

/**
 * The band kept free above the window for PAL's floating bubble. It is kept in every scene, not
 * only the ones that use it, so that the window is the same box throughout the game and nothing
 * jumps under the player's hand when a scene hands over to the next.
 */
const FLOAT_BAND = 58;

function windowPlace(gw: number, gh: number, s: number, desk: Desktop, roomy: boolean): PcLayout['win'] {
  const glassW = gw * s;
  const glassH = gh * s;
  const winW = Math.min(WIN_W, glassW - 16);
  const height = Math.round(roomy ? Math.min(WIN_MAX_H, glassH - 16) - FLOAT_BAND : glassH - 16);
  /*
   * In the middle of the screen, across and down. The band for PAL's floating bubbles is taken
   * off the window's height, not off the room above it: the window is then really in the middle,
   * and what is left over is the same above and below.
   */
  // Centred, but never so high that PAL's floating bubble has nowhere to be: the band above the
  // window is what that bubble stands in, and without it the bubble lay over the title bar.
  const band = roomy ? FLOAT_BAND + 8 : 8;
  return {
    width: Math.round(winW),
    zoom: artZoom(winW, height),
    left: Math.round(Math.max(8, (glassW - winW) / 2)),
    // It sits down to the middle of the taskbar, not centred: the room left over is above it.
    top: Math.round(Math.max(band, glassH - (desk.bar * s) / 2 - height)),
    // The window may stand over the taskbar: that is room it needs more than the taskbar does.
    bottom: 8,
    height,
  };
}
