import { toPlayer } from '../core/player.ts';
import { h, prefersReducedMotion, sleep } from './dom.ts';

export type Speaker = 'hero' | 'pal' | 'bug';

export interface SayOptions {
  /** Who is talking; sets the bubble's look. */
  readonly who?: Speaker;
  /** Wait for a click on the bubble (or the picture) before resolving. */
  readonly tap?: boolean;
  /** Keep the bubble up after resolving; otherwise it stays until the next line anyway. */
  readonly ms?: number;
  /** Hang the bubble under the speaker instead of over it. */
  readonly below?: boolean;
  /**
   * Beside the speaker rather than over it, tail to the left: for PAL, who is not in the picture
   * and speaks from its portrait in the corner, as it does from the head of its window.
   */
  readonly side?: boolean;
  /** BUG's angry scribble instead of words. */
  readonly scribble?: boolean;
}

/** Where a speaker's head is, in picture pixels; may move every frame. */
export type Anchor = () => { x: number; y: number };

/** Room kept between a bubble and the edge of its part of the picture, in page pixels. */
const MARGIN = 6;
/** The narrowest a bubble is squeezed to, in page pixels: narrower, a line is a column of words. */
const MIN_ROOM = 180;
/** A long line takes at most about this many rows: past it, its bubble is given more room. */
const MAX_ROWS = 4;

/**
 * How long an ordinary reader needs for a line from its first letter: a moment to look, then
 * about fifteen characters a second. A scene that replaces a line by its own clock waits at
 * least this long; a line left alone stays up longer still (see `say`).
 */
export function readMs(text: string): number {
  return 600 + text.length * 65;
}

/** A part of the picture, in picture pixels. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Speech bubbles that hang over the speaker inside a pixel picture, instead of
 * a caption line under it. Text types out; a click finishes the line, and a
 * second click moves on when the line waits for one.
 */
export class Speech {
  readonly #host: HTMLElement;
  readonly #w: number;
  readonly #h: number;
  readonly #bubble: HTMLElement;
  readonly #text: HTMLElement;
  readonly #sizer: HTMLElement;
  #area: Area;
  readonly #ox: number;
  readonly #oy: number;

  /** An area in the scene's coordinates, in the canvas's; the whole canvas without one. */
  #shift(area?: Area): Area {
    return area ? { ...area, x: area.x + this.#ox, y: area.y + this.#oy } : { x: 0, y: 0, w: this.#w, h: this.#h };
  }
  #anchor: Anchor | undefined;
  /** The room the current line needs to stay within MAX_ROWS rows, in page pixels. */
  #want = 0;
  #below = false;
  #side = false;
  #line = 0;
  #skip = false;
  #tap: (() => void) | undefined;
  #frame = 0;

  /**
   * `host` is the picture's positioned wrapper; `w`/`h` its size in picture pixels. `area` is the
   * part of the picture the bubble may cover — the whole of it unless something there is played
   * with, which the words must never hide. `through`: a bubble that is not waiting for a click
   * lets clicks fall through to the picture, for a scene where it cannot keep clear of every
   * thing to press.
   */
  constructor(
    host: HTMLElement,
    width: number,
    height: number,
    opts: { area?: Area; through?: boolean; origin?: { x: number; y: number } } = {},
  ) {
    this.#host = host;
    this.#w = width;
    this.#h = height;
    // Anchors and areas come in the scene's own coordinates; see PixelStage.origin.
    this.#ox = opts.origin?.x ?? 0;
    this.#oy = opts.origin?.y ?? 0;
    this.#area = this.#shift(opts.area);
    this.#text = h('span');
    /* The box takes its size from the whole line before a letter of it is typed: otherwise it
       reflows under the writing, widening and then jumping to a second row, which with the
       character walking underneath reads as the bubble coming apart. */
    this.#sizer = h('span', { class: 'say__sizer', attrs: { 'aria-hidden': 'true' } });
    this.#bubble = h('div', { class: 'say', attrs: { role: 'status', 'aria-live': 'polite' } }, this.#sizer, this.#text);
    this.#bubble.hidden = true;
    if (opts.through) this.#bubble.dataset.through = '';
    this.#bubble.addEventListener('click', (event) => {
      event.stopPropagation();
      this.advance();
    });
    // While a line waits on the bubble it is a button: Enter or Space goes on, like a click.
    this.#bubble.addEventListener('keydown', (event) => {
      if (!this.#tap || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      event.stopPropagation();
      this.advance();
    });
    host.append(this.#bubble);
    window.addEventListener('resize', this.#onResize);
  }

  /**
   * Keeps the bubble over its speaker while one is shown. It used to run for the whole life of the
   * scene, measuring the host and the bubble on every frame even with nothing to say; now it runs
   * only while a bubble is up, works from sizes measured when they can have changed, and touches
   * the page only when the bubble has actually moved.
   */
  #follow = (): void => {
    if (this.#bubble.hidden) {
      this.#frame = 0;
      return;
    }
    this.#place(false);
    this.#frame = requestAnimationFrame(this.#follow);
  };

  #track(): void {
    if (!this.#frame && !this.#bubble.hidden) this.#frame = requestAnimationFrame(this.#follow);
  }

  #onResize = (): void => this.#place();

  /** Moves the part of the picture the bubble may cover; the whole picture without one. */
  setArea(area?: Area): void {
    this.#area = this.#shift(area);
    this.#place();
  }

  /** Finishes typing, or answers a waiting tap; a finished line nobody has to click away is put away by a click. */
  advance(): void {
    if (this.#tap) {
      const tap = this.#tap;
      this.#tap = undefined;
      tap();
    } else if (this.#typing) {
      this.#skip = true;
    } else {
      this.#bubble.hidden = true;
    }
  }

  /**
   * Time to read a finished line before the next one comes, which a click cuts short: the
   * bubble shows it is waiting, so there is never a moment where a click does nothing.
   */
  rest(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const bubble = this.#bubble;
      bubble.classList.add('say--more');
      const done = (): void => {
        window.clearTimeout(timer);
        if (this.#tap === done) this.#tap = undefined;
        bubble.classList.remove('say--more');
        resolve();
      };
      const timer = window.setTimeout(done, ms);
      this.#tap = done;
    });
  }

  /** True while a line is being typed out. */
  #typing = false;

  /** True while a line waits for a click. */
  get waiting(): boolean {
    return this.#tap !== undefined;
  }

  async say(raw: string, anchor: Anchor, opts: SayOptions = {}): Promise<void> {
    const text = toPlayer(raw);
    const line = ++this.#line;
    this.#cancelTap();
    this.#skip = false;
    this.#typing = false;
    this.#anchor = anchor;
    this.#below = opts.below ?? false;
    this.#side = opts.side ?? false;
    const who = opts.who ?? 'hero';
    this.#bubble.className = `say say--${who}${opts.scribble ? ' say--scribble' : ''}${this.#side ? ' say--side' : ''}`;
    this.#bubble.hidden = false;
    this.#bubble.setAttribute('aria-label', text);
    this.#want = opts.scribble ? 0 : roomFor(text, this.#bubble);
    this.#place();
    this.#track();
    if (opts.scribble) {
      this.#sizer.textContent = '';
      this.#sizer.textContent = text;
      this.#text.textContent = '';
      this.#text.append(scribble());
    } else if (prefersReducedMotion()) {
      this.#sizer.textContent = text;
      this.#text.textContent = text;
    } else {
      this.#sizer.textContent = text;
      this.#text.textContent = '';
      this.#typing = true;
      for (const char of text) {
        if (line !== this.#line) return;
        if (this.#skip) break;
        this.#text.textContent += char;
        this.#place();
        await sleep(char === ' ' ? 12 : 26);
      }
      if (line !== this.#line) return;
      this.#typing = false;
      this.#sizer.textContent = text;
      this.#text.textContent = text;
    }
    this.#place();
    if (opts.tap) {
      const bubble = this.#bubble;
      bubble.classList.add('say--tap');
      bubble.setAttribute('role', 'button');
      bubble.tabIndex = 0;
      await new Promise<void>((resolve) => {
        this.#tap = resolve;
        bubble.focus({ preventScroll: true });
      });
      bubble.setAttribute('role', 'status');
      bubble.removeAttribute('tabindex');
      if (line === this.#line) bubble.classList.remove('say--tap');
    } else if (opts.ms) {
      await sleep(opts.ms);
    } else {
      // A line nobody has to click away fades by itself, unless a newer one took its place.
      window.setTimeout(() => {
        if (line === this.#line && !this.#tap) this.#bubble.hidden = true;
      }, 2200 + text.length * 55);
    }
  }

  /** Hides the bubble (only if no newer line has started). */
  hide(): void {
    ++this.#line;
    this.#cancelTap();
    this.#bubble.hidden = true;
  }

  stop(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    window.removeEventListener('resize', this.#onResize);
    this.hide();
    this.#bubble.remove();
  }

  #cancelTap(): void {
    const tap = this.#tap;
    this.#tap = undefined;
    tap?.();
  }

  /** The last sizes measured, and where the bubble was last put. */
  #size = { hostW: 0, hostH: 0, bw: 0, bh: 0 };
  #at = { left: 0, top: 0, tail: 0, above: true };

  /**
   * Where the bubble may go across, in host pixels. An area too narrow for a readable line (a
   * small picture on a phone) widens evenly to the least that is, never past the picture's edge.
   */
  #across(hostW: number): [number, number] {
    let minX = (this.#area.x / this.#w) * hostW + MARGIN;
    let maxX = ((this.#area.x + this.#area.w) / this.#w) * hostW - MARGIN;
    const short = Math.min(Math.max(MIN_ROOM, this.#want), hostW - MARGIN * 2) - (maxX - minX);
    if (short > 0) {
      minX -= short / 2;
      maxX += short / 2;
      if (minX < MARGIN) [minX, maxX] = [MARGIN, maxX + MARGIN - minX];
      if (maxX > hostW - MARGIN) [minX, maxX] = [minX - (maxX - hostW + MARGIN), hostW - MARGIN];
    }
    return [minX, maxX];
  }

  /**
   * Keeps the bubble over its speaker and inside the picture. `measure` reads the sizes again:
   * the caller does that when the text or the page can have changed, never once a frame.
   */
  #place(measure = true): void {
    if (this.#bubble.hidden || !this.#anchor) return;
    if (measure) {
      const hostW = this.#host.clientWidth;
      const hostH = this.#host.clientHeight;
      const [minX, maxX] = this.#across(hostW);
      // Never wider than its part of the picture: a line that would be breaks onto more rows.
      this.#bubble.style.maxWidth = '';
      // A long line may outgrow the usual width, up to what keeps it within MAX_ROWS rows.
      const room = Math.min(maxX - minX, Math.max(this.#bubble.offsetWidth, this.#want));
      if (this.#bubble.offsetWidth !== room) this.#bubble.style.maxWidth = `${Math.floor(room)}px`;
      this.#size = { hostW, hostH, bw: this.#bubble.offsetWidth, bh: this.#bubble.offsetHeight };
    }
    const { hostW, hostH, bw, bh } = this.#size;
    const { x, y } = this.#anchor();
    if (!hostW || !hostH) return;
    const ax = ((x + this.#ox) / this.#w) * hostW;
    const ay = ((y + this.#oy) / this.#h) * hostH;
    const [minX, maxX] = this.#across(hostW);
    const minY = (this.#area.y / this.#h) * hostH + MARGIN;
    const maxY = ((this.#area.y + this.#area.h) / this.#h) * hostH - MARGIN;
    if (this.#side) {
      // Right of the portrait, the tail at the height of its face.
      const left = Math.min(maxX - bw, ax + 12);
      const top = Math.max(minY, Math.min(maxY - bh, ay - 20));
      this.#put({ left: Math.round(left), top: Math.round(top), tail: Math.round(Math.max(12, Math.min(bh - 12, ay - top))), above: true });
      return;
    }
    let left = ax - bw / 2;
    left = Math.max(minX, Math.min(maxX - bw, left));
    // Above the head when there is room, otherwise below it.
    const above = !this.#below && ay - bh - 12 >= minY;
    const top = above ? ay - bh - 12 : Math.max(minY, Math.min(maxY - bh, ay + 12));
    this.#put({ left: Math.round(left), top: Math.round(top), tail: Math.round(Math.max(14, Math.min(bw - 14, ax - left))), above });
  }

  #put(at: { left: number; top: number; tail: number; above: boolean }): void {
    const was = this.#at;
    if (at.left === was.left && at.top === was.top && at.tail === was.tail && at.above === was.above) return;
    this.#at = at;
    this.#bubble.style.left = `${at.left}px`;
    this.#bubble.style.top = `${at.top}px`;
    this.#bubble.style.setProperty('--tail', `${at.tail}px`);
    this.#bubble.classList.toggle('say--below', !at.above);
  }
}

/**
 * How wide a bubble must be for `text` to take no more than MAX_ROWS rows, from its letter size
 * (an average letter of this heavy face, Czech accents and all, is about 0.62 em) and its own padding.
 */
function roomFor(text: string, bubble: HTMLElement): number {
  const style = getComputedStyle(bubble);
  const size = parseFloat(style.fontSize) || 15;
  const edge = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 2 * (parseFloat(style.borderLeftWidth) || 0);
  return Math.ceil(text.length / MAX_ROWS) * size * 0.62 + edge;
}

/** BUG's angry scribble: a tangle of strokes in a speech bubble. */
export function scribble(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 60 22');
  svg.setAttribute('class', 'say__scribble');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  let d = 'M4 11';
  for (let i = 0; i < 14; i++) {
    const x = 6 + i * 3.6 + Math.random() * 3;
    const y = 3 + Math.random() * 16;
    d += ` Q ${(x - 4).toFixed(1)} ${(22 - y).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  path.setAttribute('d', d);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.2');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}
