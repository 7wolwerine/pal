/**
 * How tall the page really is to look at.
 *
 * `100svh` is supposed to be the viewport with the browser's bars showing, but on a phone it can
 * come back as the full height anyway, and then a picture sized to it runs on under the bar at
 * the bottom — which is where the things worth pressing in a tall scene tend to be. The browser
 * knows the true number and will say it: `visualViewport.height`. This publishes it as
 * `--view-h`, and the scenes are sized from that.
 *
 * While someone is typing, the on-screen keyboard takes most of the viewport. The picture must
 * not shrink to a stamp for as long as the keyboard is up, so the number is left alone until the
 * field is let go.
 */
export function watchViewport(): void {
  const root = document.documentElement;
  const typing = (): boolean => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  };
  const set = (): void => {
    if (typing()) return;
    const height = window.visualViewport?.height ?? window.innerHeight;
    if (height > 0) root.style.setProperty('--view-h', `${Math.round(height)}px`);
  };
  set();
  window.visualViewport?.addEventListener('resize', set);
  window.addEventListener('resize', set);
  window.addEventListener('orientationchange', () => window.setTimeout(set, 120));
  // The keyboard going away restores the real height.
  document.addEventListener('focusout', () => window.setTimeout(set, 120));
}
