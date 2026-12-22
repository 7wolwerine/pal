/** Wake up this much before the frame that is due, so a timer running late does not miss it. */
const EARLY_MS = 4;

export interface Ticker {
  start(): void;
  stop(): void;
}

/**
 * Calls `paint` about every `ms` milliseconds, right before the browser draws a frame.
 *
 * It sleeps in between instead of asking for every frame and letting most of them go: a page that
 * keeps asking makes the browser prepare sixty frames a second, and with them restyle everything
 * that is animated in CSS at the time, whether the picture is repainted or not.
 */
export function ticker(ms: number | (() => number), paint: (now: number) => void): Ticker {
  const gap = typeof ms === 'number' ? () => ms : ms;
  let timer = 0;
  let frame = 0;
  let last = -Infinity;
  const ask = (): void => {
    frame = requestAnimationFrame(run);
  };
  const run = (): void => {
    // The real time, not the frame's: a browser that was asleep answers at once with a frame it
    // stamps as already past, and going by that stamp would mean asking for one more.
    const now = performance.now();
    if (now - last < gap() - EARLY_MS * 2) return ask();
    last = now;
    timer = window.setTimeout(ask, Math.max(0, gap() - EARLY_MS));
    paint(now);
  };
  const stop = (): void => {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
  return {
    start() {
      stop();
      last = -Infinity;
      ask();
    },
    stop,
  };
}
