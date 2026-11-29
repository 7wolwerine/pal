import { WINDOW_REACTIONS } from '../content/window.ts';
import { h } from './dom.ts';

/**
 * The window really closing, once PAL has run out of things to say about it.
 *
 * This is the opposite of minimising on purpose. Minimising hides the window
 * and then calls the player back with a face and a nagging notification.
 * Closing leaves: the window goes, the desktop is bare and quiet, and the only
 * way back is a plain button in the taskbar that does nothing to draw the eye.
 *
 * Nothing brings the player back but the player. That is the whole point: the
 * window did not have to stay open, it only had to be worth coming back to.
 */
export function leaveWindow(win: HTMLElement, screen: HTMLElement, onBack: (awayMs: number) => void): void {
  if (win.classList.contains('win--gone')) return;
  // A leftover shake would fight the way out.
  win.classList.remove('win--nope', 'win--boot', 'win--min');
  win.classList.add('win--gone');

  const leftAt = Date.now();
  const taskbar = screen.querySelector('.pc__taskbar');
  const tab = h('button', {
    class: 'pc__tab pc__tab--quiet',
    text: WINDOW_REACTIONS.backLabel,
    attrs: { type: 'button', 'aria-label': WINDOW_REACTIONS.backTitle },
  });
  taskbar?.querySelector('.pc__start')?.after(tab);

  tab.addEventListener('click', () => {
    tab.remove();
    win.classList.remove('win--gone');
    onBack(Date.now() - leftAt);
  });
}
