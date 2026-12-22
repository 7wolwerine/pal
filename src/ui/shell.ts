import { guardOff } from '../core/guard.ts';
import type { GameContext } from '../game.ts';
import { trustBadges } from './trust-badges.ts';

/**
 * Remembers PAL's window as it was built and returns what puts it back. The crash and the reveal
 * take the window over for good (its content, title, badges and a dark theme), and a game played
 * through never needs it again; playing a broken scene once more, or jumping about while testing, does.
 */
export function rememberShell(ctx: GameContext): () => void {
  const { window: win, witness, setTheme } = ctx;
  const body = [...win.body.childNodes];
  const title = win.el.querySelector('.win__title')?.textContent ?? '';
  return () => {
    if (body.length !== win.body.childNodes.length || body.some((node) => node.parentNode !== win.body)) win.body.replaceChildren(...body);
    win.setBadges(trustBadges(guardOff(witness.events)));
    win.setTitle(title);
    win.el.classList.remove('win--crash', 'win--nope');
    win.el.hidden = false;
    // A minimised window would hide every scene that plays in it.
    if (win.el.classList.contains('win--min')) document.querySelector<HTMLElement>('.pc__tab')?.click();
    if (document.documentElement.dataset.theme === 'revealed') setTheme('harmless');
  };
}
