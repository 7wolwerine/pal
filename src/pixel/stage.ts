import { isUpright } from '../ui/upright.ts';
import { h } from '../ui/dom.ts';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type Draw = (g: CanvasRenderingContext2D, t: number) => void;

/** How often a pixel scene is repainted, in milliseconds: about thirty times a second. */
const FRAME_MS = 32;

/**
 * Whether scenes are standing still. On a phone a scene waits in the thread until the player
 * opens the attachment, and while it waits nothing in it moves: the water does not go on rising
 * behind a card nobody has tapped yet. Time stops too, so the scene picks up exactly where it was.
 */
let asleep = false;

export function sleepScenes(on: boolean): void {
  asleep = on;
}

/**
 * A small low-resolution canvas scaled up without smoothing. Scenes paint it
 * every frame. Everything the player can act on is a real button laid over
 * the picture, so the scenes work with a keyboard and a screen reader too.
 */
export class PixelStage {
  readonly el: HTMLElement;
  readonly width: number;
  readonly height: number;
  /**
   * Where the scene's own drawing starts on the canvas, when the picture is wider and taller
   * than the scene was drawn for (src/pixel/frame.ts). Scenes keep drawing in their own
   * coordinates; buttons and drawing are both moved by this much, and the scene paints the
   * extra room around itself at negative coordinates and past its own edge.
   */
  readonly origin: { readonly x: number; readonly y: number };
  readonly #g: CanvasRenderingContext2D;
  #frame = 0;
  #startedAt: number | undefined;

  /**
   * `k`: page pixels to one picture pixel, when the picture takes the computer's frame
   * (src/pixel/frame.ts). Without it the picture takes whatever width the page gives it.
   * `origin`: see above; nothing moves without it.
   */
  constructor(width: number, height: number, label: string, k?: number, origin = { x: 0, y: 0 }) {
    this.width = width;
    this.height = height;
    this.origin = origin;
    const canvas = h('canvas', { class: 'scene__canvas', attrs: { role: 'img', 'aria-label': label } });
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Canvas 2D is not available.');
    g.imageSmoothingEnabled = false;
    this.#g = g;
    this.el = h('div', { class: 'scene' }, canvas);
    this.el.style.aspectRatio = `${width} / ${height}`;
    // The page sizes the picture by its height too (a phone on its side): it needs the shape.
    this.el.style.setProperty('--scene-ar', String(width / height));
    if (k) {
      // Whole page pixels to each picture pixel, and the border round it.
      this.el.dataset.framed = '';
      this.el.style.width = `${width * k + 6}px`;
    }
  }

  /**
   * Starts painting. `t` is milliseconds since the first frame, taken from the real clock, so what
   * a scene draws does not depend on how often it is drawn. The picture is repainted about thirty
   * times a second: these are chunky pixels that move in steps, and asking a slow phone for sixty
   * only costs it the frames it needs for everything else.
   */
  run(draw: Draw): void {
    this.stop();
    let painted = -Infinity;
    let told = false;
    let last = 0;
    /** Milliseconds this scene has spent standing still; they never reach `draw`. */
    let stood = 0;
    const tick = (now: number): void => {
      this.#frame = requestAnimationFrame(tick);
      this.#startedAt ??= now;
      if (asleep) {
        if (last) stood += now - last;
        last = now;
        return;
      }
      last = now;
      if (now - painted < FRAME_MS) return;
      painted = now;
      this.#g.setTransform(1, 0, 0, 1, this.origin.x, this.origin.y);
      draw(this.#g, now - this.#startedAt - stood);
      this.#g.setTransform(1, 0, 0, 1, 0, 0);
      if (!told) {
        told = true;
        this.#tellTheirColour();
      }
    };
    this.#frame = requestAnimationFrame(tick);
  }

  /**
   * Tells the page the colour along the picture's top edge and along its bottom one. A phone's
   * screen is never exactly the shape of a picture, so there is room left over above and below
   * it; painted in the picture's own colours, the sky goes on being sky and the ground ground,
   * and there is nothing to see there.
   */
  #tellTheirColour(): void {
    const root = document.documentElement.style;
    const edge = (y: number): string | undefined => {
      let pixel: Uint8ClampedArray;
      try {
        pixel = this.#g.getImageData(0, y, 1, 1).data;
      } catch {
        return undefined; // A canvas the browser will not read back from.
      }
      const [r, g, b, a] = pixel;
      return a ? `rgb(${r} ${g} ${b})` : undefined;
    };
    const top = edge(0);
    const bottom = edge(this.height - 1);
    if (top) root.setProperty('--scene-bg-top', top);
    if (bottom) root.setProperty('--scene-bg-bottom', bottom);

    /*
     * The same for the sides, which a flat colour cannot do: the left edge of a garden runs
     * sky, hills, grass from top to bottom. Each side is read at a dozen heights and handed to
     * the page as a gradient, so the bands beside the picture carry its own horizon on and
     * there is no line where it stops.
     */
    const pc = (y: number): string => `${Math.round((y / this.height) * 10000) / 100}%`;
    const column = (x: number): string | undefined => {
      let data: Uint8ClampedArray;
      try {
        data = this.#g.getImageData(x, 0, 1, this.height).data;
      } catch {
        return undefined;
      }
      /*
       * One flat band per row of the picture, with hard edges, rather than a dozen samples blended
       * into one another. A blend smooths across rows the picture draws sharply, and where that
       * smoothing meets the picture's own edge it shows as a line down the side of the scene. Rows
       * of one colour are merged, so a sky comes out as two or three stops rather than two hundred.
       */
      const stops: string[] = [];
      let from = 0;
      let last = '';
      for (let y = 0; y < this.height; y++) {
        if (!data[y * 4 + 3]) return undefined;
        const colour = `rgb(${data[y * 4]} ${data[y * 4 + 1]} ${data[y * 4 + 2]})`;
        if (colour === last) continue;
        if (last) stops.push(`${last} ${pc(from)} ${pc(y)}`);
        last = colour;
        from = y;
      }
      if (!last) return undefined;
      stops.push(`${last} ${pc(from)} 100%`);
      return `linear-gradient(to bottom, ${stops.join(', ')})`;
    };
    const left = column(0);
    const right = column(this.width - 1);
    if (left) root.setProperty('--scene-edge-left', left);
    if (right) root.setProperty('--scene-edge-right', right);
  }

  stop(): void {
    cancelAnimationFrame(this.#frame);
  }

  /** A button over part of the picture, positioned in picture pixels. */
  hotspot(rect: Rect, label: string, onClick: (event: MouseEvent) => void): HTMLButtonElement {
    const button = h('button', {
      class: 'scene__hotspot',
      attrs: { type: 'button', 'aria-label': label },
      on: { click: onClick },
    });
    this.#place(button, rect);
    // On a touch screen every hotspot reaches past its edges (app.css); where two reach over each
    // other the smaller one should win, so it goes in after every bigger one and is drawn above.
    const area = rect.w * rect.h;
    button.dataset.area = String(area);
    const smaller = [...this.el.querySelectorAll<HTMLElement>(':scope > .scene__hotspot')].find((other) => Number(other.dataset.area) < area);
    if (smaller) smaller.before(button);
    else this.el.append(button);
    return button;
  }

  /** A container over part of the picture for ordinary page content. */
  overlay(rect: Rect, className: string): HTMLElement {
    const box = h('div', { class: className });
    this.#place(box, rect);
    this.el.append(box);
    return box;
  }

  /**
   * Answers to choose from. Over the picture at `rect` on a wide screen; on a phone held upright,
   * where the picture is small, under it instead, as buttons a thumb can hit.
   */
  choices(rect: Rect, className: string): HTMLElement {
    if (!isUpright() || !this.el.parentElement) return this.overlay(rect, className);
    const box = h('div', { class: `${className} scene__choices` });
    this.el.after(box);
    return box;
  }

  #place(el: HTMLElement, rect: Rect): void {
    el.style.left = `${((rect.x + this.origin.x) / this.width) * 100}%`;
    el.style.top = `${((rect.y + this.origin.y) / this.height) * 100}%`;
    el.style.width = `${(rect.w / this.width) * 100}%`;
    el.style.height = `${(rect.h / this.height) * 100}%`;
  }
}

/** Fills a rectangle of whole pixels. */
export function px(g: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = colour;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Paints a character grid, one palette colour per character, optionally enlarged. */
export function paintGrid(
  g: CanvasRenderingContext2D,
  rows: readonly string[],
  palette: Readonly<Record<string, string>>,
  x: number,
  y: number,
  scale = 1,
): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const colour = palette[row[rx] ?? ''];
      if (colour) px(g, colour, x + rx * scale, y + ry * scale, scale, scale);
    }
  });
}

/** 0 at `from`, 1 at `to`, clamped. */
export function progress(t: number, from: number, to: number): number {
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
}
