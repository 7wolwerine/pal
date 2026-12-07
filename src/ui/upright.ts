/** A phone held upright: wide pictures come out small, so some scenes lay themselves out differently. */
export const UPRIGHT_QUERY = '(orientation: portrait) and (max-width: 600px)';

export function isUpright(): boolean {
  return window.matchMedia(UPRIGHT_QUERY).matches;
}

/**
 * How wide the picture has to be, against its height, to fill a phone's screen with no bands
 * beside it. `--view-h` is what the player can really see (src/ui/viewport.ts); without it the
 * window's own height will do. Clamped, because a scene drawn for one shape cannot stretch to
 * every shape and still look like itself.
 */
export function uprightRatio(min = 0.44, max = 0.68): number {
  const styled = getComputedStyle(document.documentElement).getPropertyValue('--view-h');
  const viewH = parseFloat(styled) || window.innerHeight;
  if (!viewH) return min;
  return Math.max(min, Math.min(max, window.innerWidth / viewH));
}
