import { audio } from '../audio/engine.ts';
import { DESK } from '../content/intro.ts';
import type { WallpaperHit } from '../pixel/wallpaper.ts';

/** A place for a thought, in the picture's own pixels. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

/** What the desktop needs from the picture it is shown in: the desk scene, or the computer behind PAL's window. */
interface Host {
  isNight(): boolean;
  /** Heights a thought sits at so that it does not hide what it is about. */
  heights(): { readonly top: number; readonly tree: number; readonly taskbar: number };
  think(text: string, at: Spot): void;
  /** One of the old programs complains in a little window of its own. */
  complain(text: string): void;
  /** `setTimeout`, or the host's own that is cleared with the scene. */
  later(run: () => void, ms: number): void;
}

/** Counts by name, and lines that take turns: the first call gets the first line, the next the second. */
export function takeTurns(): { count(key: string): number; next(key: string, lines: readonly string[]): string } {
  const seen = new Map<string, number>();
  const count = (key: string): number => {
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return n;
  };
  return { count, next: (key, lines) => lines[count(key) % lines.length] ?? '' };
}

/** The sound for whatever was hit on the desktop, and now and then a thought about it. */
export function desktopAnswers(host: Host): (hit: WallpaperHit, wasNight: boolean, at: Spot) => void {
  const turns = takeTurns();
  const lines = DESK.thoughts.desktop;
  const { later } = host;

  return (hit, wasNight, at) => {
    if (!hit) return;
    const heights = host.heights();
    const over = (y: number): Spot => ({ x: at.x, y, w: 0 });
    /** The first click on a thing gets a thought, and then every fourth; the picture answers every time. */
    const muse = (key: string, pool: readonly string[], where = at): void => {
      const n = turns.count(key);
      if (n % 4 === 0) host.think(pool[(n / 4) % pool.length] ?? '', where);
    };
    switch (hit) {
      case 'sun':
      case 'moon':
        audio.click(84, 0.3);
        later(() => audio.click(88, 0.3), 110);
        // Over the top of the screen, so the thought does not hide the smile.
        return muse(hit, lines[hit], over(heights.top));
      case 'water':
        audio.click(62, 0.25);
        return later(() => audio.click(69, 0.15), 70);
      case 'fish':
        audio.boing(0.3);
        return host.think(turns.next('fish', lines.fish), at);
      case 'sky':
        audio.click(wasNight ? 96 : 76, 0.25);
        return wasNight ? muse('star', lines.star) : muse('sky', lines.sky);
      case 'mountain':
        audio.click(57, 0.35);
        later(() => audio.click(57, 0.18), 260);
        later(() => audio.click(57, 0.08), 520);
        return muse('mountain', lines.mountain);
      case 'tree':
        audio.click(50, 0.25);
        return wasNight ? muse('owl', lines.owl, over(heights.tree)) : muse('tree', lines.tree, over(heights.tree));
      case 'meadow':
        audio.click(88, 0.22);
        return muse('meadow', lines.meadow);
      case 'folder':
        audio.click(72, 0.35);
        return muse('folder', lines.folder);
      case 'bin':
        audio.crunch();
        return muse('bin', lines.bin);
      case 'drive':
        audio.click(91, 0.3);
        return muse('drive', lines.drive);
      case 'pal':
        audio.click(84, 0.3);
        return muse('pal', lines.pal);
      case 'switch': {
        const night = host.isNight();
        audio.click(night ? 67 : 79, 0.35);
        return host.think(DESK.thoughts.night[night ? 0 : 1], at);
      }
      case 'start':
        audio.click(64, 0.35);
        return muse('start', lines.start, over(heights.taskbar));
      case 'clock':
        audio.click(96, 0.2);
        return muse('clock', lines.clock, over(heights.taskbar));
      default:
        audio.click(40, 0.5);
        later(() => audio.click(38, 0.4), 120);
        return host.complain(DESK.retro[hit]);
    }
  };
}
