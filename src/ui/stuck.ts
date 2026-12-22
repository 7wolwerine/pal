import { STUCK } from '../content/stuck.ts';
import { h } from './dom.ts';

interface Ways {
  /** Plays the current scene again from its beginning. */
  retry(): void;
  /** Goes on to the next scene; undefined in the last one. */
  skip(): (() => void) | undefined;
  /** Throws the game away and starts over. */
  restart(): void;
}

/**
 * A way out when a scene breaks. Scenes run on promises and timers, so an exception in one stops
 * it quietly and leaves the player in front of a picture with nothing to press. This listens for
 * such errors and offers to play the scene again; when it breaks a second time, to go on without it.
 *
 * It is a bar at the bottom of the page and never acts by itself: if the error was harmless, the
 * game goes on underneath and the bar leaves with the next scene.
 */
export function watchForErrors(ways: Ways): { report(error: unknown): void; sceneChanged(id: string): void } {
  let bar: HTMLElement | undefined;
  let scene = '';
  /** How many times the current scene has been played again because it broke. */
  let retries = 0;

  const close = (): void => {
    bar?.remove();
    bar = undefined;
  };
  const choice = (text: string, run: () => void, quiet = false): HTMLButtonElement =>
    h('button', { class: quiet ? 'btn btn--quiet' : 'btn', text, attrs: { type: 'button' }, on: { click: () => (close(), run()) } });

  const report = (error: unknown): void => {
    console.error(error);
    if (bar) return;
    const again = choice(STUCK.again, () => {
      retries++;
      ways.retry();
    });
    const skip = ways.skip();
    const onward = retries === 0 ? undefined : skip ? choice(STUCK.skip, skip) : choice(STUCK.restart, ways.restart);
    bar = h(
      'div',
      { class: 'stuck', attrs: { role: 'alert' } },
      h('p', { text: STUCK.scene }),
      h('div', { class: 'row' }, again, onward, choice(STUCK.dismiss, () => undefined, true)),
    );
    document.body.append(bar);
  };

  window.addEventListener('error', (event) => {
    if (isOurs(event.error)) report(event.error);
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (isOurs(event.reason)) report(event.reason);
  });

  return {
    report,
    sceneChanged(id) {
      if (id !== scene) retries = 0;
      scene = id;
      close();
    },
  };
}

/**
 * The game's own failure, not a browser extension's, and not the browser declining something the
 * game can do without (sound, sharing, the clipboard), which comes as a DOMException.
 */
export function isOurs(error: unknown): error is Error {
  return error instanceof Error && !(error instanceof DOMException) && !/extension:\/\//.test(error.stack ?? '');
}

/** The game did not start at all: say so in plain words and offer the one thing that can help. */
export function cannotStart(error: unknown): void {
  console.error(error);
  const reload = h('button', { class: 'btn', text: STUCK.reload, attrs: { type: 'button' }, on: { click: () => location.reload() } });
  document.body.append(h('div', { class: 'stuck', attrs: { role: 'alert' } }, h('p', { text: STUCK.boot }), h('div', { class: 'row' }, reload)));
}
