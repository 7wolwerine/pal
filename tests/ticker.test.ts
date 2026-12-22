import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ticker } from '../src/pixel/ticker.ts';

/** A screen that draws a frame every `step` ms, on fake time (whole milliseconds, as fake timers count). */
function screen(step: number): { asked: () => number } {
  let asked = 0;
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => {
    asked++;
    const at = (Math.floor(performance.now() / step) + 1) * step;
    return setTimeout(() => run(at), at - performance.now());
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  return { asked: () => asked };
}

describe('ticker', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  for (const step of [16, 8]) {
    it(`paints about thirty times a second on a ${1000 / step} Hz screen, and sleeps through the frames between`, () => {
      const { asked } = screen(step);
      let painted = 0;
      const clock = ticker(32, () => painted++);
      clock.start();
      vi.advanceTimersByTime(2000);
      clock.stop();
      expect(painted).toBeGreaterThan(54);
      expect(painted).toBeLessThan(74);
      expect(asked()).toBeLessThan((2000 / step) * 0.6);
      const then = painted;
      vi.advanceTimersByTime(500);
      expect(painted).toBe(then);
    });
  }

  it('can be stopped from inside its own paint, and takes a gap that changes', () => {
    screen(16);
    let gap = 80;
    let painted = 0;
    const clock = ticker(() => gap, () => {
      painted++;
      if (painted === 5) gap = 0;
      if (painted === 40) clock.stop();
    });
    clock.start();
    vi.advanceTimersByTime(400);
    expect(painted).toBeLessThan(8);
    vi.advanceTimersByTime(3000);
    expect(painted).toBe(40);
  });
});
