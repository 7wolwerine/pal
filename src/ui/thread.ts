import { THREAD } from '../content/thread.ts';
import { h, prefersReducedMotion, sleep } from './dom.ts';
import { isUpright } from './upright.ts';

/**
 * The conversation, on a phone held upright. PAL writes in it, the player
 * answers in it, and scenes arrive in it as attachments: a square card with a
 * still of the picture on it. Tapping the card opens the scene over the whole
 * screen; when it is over it folds back into the thread as a record.
 *
 * The scene itself never moves and is never torn down. It lives in the layer
 * the whole time, which is `display: contents` on a wide screen — there the
 * thread does not exist at all and everything works as it did before.
 */
export interface Thread {
  /** The list of messages. */
  readonly feed: HTMLElement;
  /** Holds the scene. Hidden until the player opens the attachment. */
  readonly layer: HTMLElement;
  /** True while a scene is open over the whole screen. */
  readonly open: boolean;
  /** Puts the scene away before anyone sees it, so it can be sent rather than simply appear. */
  park(): void;
  /** Shows the scene without any of the ceremony: for the scenes before PAL exists. */
  unpark(): void;
  /** PAL sends the scene and the player opens it. Resolves once it is open. */
  offer(sceneId: string, again: number): Promise<void>;
  /** Folds the open scene back into the thread as a record of what happened. */
  finish(sceneId: string): void;
  /** Closes the scene without finishing it, as the back button does. */
  shut(): void;
  /** What to do when the player backs out of an open scene. */
  onBackedOut?: (sceneId: string) => void;
  say(who: 'pal' | 'you', text: string): HTMLElement;
  /** PAL speaking in the thread instead of from its bubble: a conversation scene's voice. */
  speaker(): Speaker;
  /** The place a conversation scene puts its buttons and fields: the end of the thread. */
  takeStage(stage: HTMLElement): void;
  /** Gives the stage back to PAL's window. */
  dropStage(stage: HTMLElement): void;
  stop(): void;
}

/** The one name the card and the open scene share while one grows into the other. */
const SHARED = 'pal-scene';

/** Somewhere PAL's lines can go other than its own bubble. */
export interface Speaker {
  say(text: string): Promise<void>;
  tap(): Promise<void>;
}

/** A square still of the top of the scene, for the attachment card. */
function still(source: HTMLCanvasElement | null): string | undefined {
  if (!source || source.width === 0) return undefined;
  const side = Math.min(source.width, source.height);
  const shot = document.createElement('canvas');
  shot.width = side;
  shot.height = side;
  const g = shot.getContext('2d');
  if (!g) return undefined;
  g.imageSmoothingEnabled = false;
  // The top of the picture: in a tall scene that is the part that does the asking.
  g.drawImage(source, 0, 0, side, side, 0, 0, side, side);
  try {
    return shot.toDataURL('image/png');
  } catch {
    return undefined;
  }
}

export function createThread(): Thread {
  const feed = h('div', { class: 'thread', attrs: { role: 'log', 'aria-label': THREAD.label } });
  const layer = h('div', { class: 'thread__layer' });
  let openSceneId: string | undefined;
  let lastCard: HTMLElement | undefined;
  /** Set while we are the ones calling history.back(), so the handler stays out of it. */
  let ourPop = false;

  /**
   * Follows the conversation down, but only for a reader who was already at the bottom of it.
   * Someone scrolled up reading what happened earlier is not dragged back down by a new message.
   */
  const scrollDown = (): void => {
    const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 120;
    if (atBottom) feed.scrollTop = feed.scrollHeight;
  };

  /** Everything joins the end of the conversation, and the scene's own controls stay below it. */
  const place = (el: HTMLElement): void => {
    const stage = feed.querySelector('.thread__stage');
    if (stage) feed.insertBefore(el, stage);
    else feed.append(el);
    scrollDown();
  };

  const say = (who: 'pal' | 'you', text: string): HTMLElement => {
    const msg = h('p', { class: `thread__msg thread__msg--${who}`, text });
    place(msg);
    return msg;
  };

  /**
   * What the player presses in the thread is their own word, and the thread keeps it. Caught on
   * the way down, because the scene takes its own buttons away the moment they are pressed.
   */
  const answered = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('button');
    if (!button || button.dataset.quiet !== undefined) return;
    // What the player wrote is their answer; the button is only how they sent it.
    const form = button.closest('.thread__stage');
    const field = form?.querySelector('input[type="text"]');
    const typed = field instanceof HTMLInputElement ? field.value.trim() : '';
    const text = typed || button.textContent?.trim();
    if (text) say('you', text);
  };

  const showLayer = (sceneId: string, from?: HTMLElement): void => {
    const open = (): void => {
      openSceneId = sceneId;
      layer.hidden = false;
      feed.inert = true;
      document.body.classList.add('on-thread-scene');
      layer.focus();
    };
    ourPop = false;
    history.pushState({ ...history.state, pal: 'scene' }, '');
    // The card and the scene are the same picture, so the browser can simply grow the one into
    // the other. Where it cannot, or where the player asked for less motion, it just opens.
    const start = document.startViewTransition?.bind(document);
    if (!start || !from || prefersReducedMotion()) {
      open();
      return;
    }
    from.style.viewTransitionName = SHARED;
    const shown = start(() => {
      from.style.viewTransitionName = '';
      layer.style.viewTransitionName = SHARED;
      open();
    });
    void shown.finished.catch(() => {}).finally(() => {
      layer.style.viewTransitionName = '';
      from.style.viewTransitionName = '';
    });
  };

  const hideLayer = (): void => {
    openSceneId = undefined;
    layer.style.viewTransitionName = '';
    layer.hidden = true;
    feed.inert = false;
    document.body.classList.remove('on-thread-scene');
  };

  const onPop = (): void => {
    if (ourPop) {
      ourPop = false;
      return;
    }
    if (!openSceneId) return;
    const left = openSceneId;
    hideLayer();
    lastCard?.focus();
    thread.onBackedOut?.(left);
  };
  window.addEventListener('popstate', onPop);

  const thread: Thread = {
    feed,
    layer,
    get open() {
      return openSceneId !== undefined;
    },
    say,
    unpark() {
      layer.hidden = false;
    },
    speaker() {
      return {
        async say(text) {
          const msg = h('p', { class: 'thread__msg thread__msg--pal' });
          place(msg);
          if (prefersReducedMotion()) {
            msg.textContent = text;
            scrollDown();
            return;
          }
          // Typed out, as it is in the bubble: PAL is never in a hurry with the player.
          for (const char of text) {
            msg.textContent += char;
            await sleep(char === ' ' ? 13 : 26);
          }
          scrollDown();
        },
        tap() {
          return new Promise<void>((resolve) => {
            const go = h('button', { class: 'thread__go', text: THREAD.go, attrs: { type: 'button' } });
            go.addEventListener('click', () => {
              go.remove();
              resolve();
            });
            place(go);
            go.focus();
          });
        },
      };
    },
    takeStage(stage) {
      stage.classList.add('thread__stage');
      feed.append(stage);
      scrollDown();
      stage.addEventListener('click', answered, true);
    },
    dropStage(stage) {
      stage.removeEventListener('click', answered, true);
      stage.classList.remove('thread__stage');
      stage.remove();
    },
    park: hideLayer,
    offer(sceneId, again) {
      say('pal', again > 0 ? THREAD.again[Math.min(again, THREAD.again.length) - 1] ?? '' : THREAD.sent[sceneId] ?? THREAD.sentDefault);
      const picture = still(layer.querySelector('canvas'));
      return new Promise((resolve) => {
        const art = picture
          ? h('img', { class: 'thread__shot', attrs: { src: picture, alt: '', 'aria-hidden': 'true' } })
          : h('span', { class: 'thread__shot thread__shot--blank', attrs: { 'aria-hidden': 'true' } });
        const card = h(
          'button',
          {
            class: 'thread__card',
            attrs: { type: 'button' },
            on: {
              click: () => {
                // An attachment opens once. Left in the thread, an old card would open whatever
                // scene runs now without waking it: a picture that does not move.
                card.inert = true;
                showLayer(sceneId, card);
                resolve();
              },
            },
          },
          art,
          h('span', { class: 'thread__open', text: THREAD.open }),
        );
        card.setAttribute('aria-label', `${THREAD.attachment}: ${THREAD.open}`);
        lastCard = card;
        place(card);
        card.focus();
      });
    },
    finish(sceneId) {
      if (!openSceneId) return;
      hideLayer();
      place(h('p', { class: 'thread__record', text: THREAD.record[sceneId] ?? THREAD.recordDefault }));
      // The entry we pushed when it opened goes with it, so back does not reopen nothing.
      ourPop = true;
      history.back();
    },
    shut() {
      if (!openSceneId) return;
      hideLayer();
      ourPop = true;
      history.back();
    },
    stop() {
      window.removeEventListener('popstate', onPop);
    },
  };
  // The layer is not hidden to begin with: on a wide screen it is `display: contents` and the
  // scene sits in the page as it always did. Only a thread that takes a scene puts it away.
  layer.tabIndex = -1;
  return thread;
}

/** True when scenes should arrive as attachments in a thread rather than simply appear. */
export function threaded(): boolean {
  return isUpright();
}
