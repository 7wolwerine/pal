import { bubbleMax, chunks } from './chunks.ts';
import { h, prefersReducedMotion, sleep } from './dom.ts';
import { createPalFace, type PalFace, type PalMood } from './pal-face.ts';
import { livingSprite, setSpriteMood, type SpriteId, type SpriteMood } from './sprites.ts';

/*
 * Whether the player is working the keyboard rather than the mouse. The bubble takes the focus
 * only then: it is how a keyboard reaches the line that waits for a tap, and for everyone else
 * the browser would only draw a second ring round a bubble that already has an outline.
 */
let keyboardInUse = false;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ') {
        keyboardInUse = true;
        for (const el of document.querySelectorAll('.pal__bubble--quiet')) el.classList.remove('pal__bubble--quiet');
      }
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      keyboardInUse = false;
    },
    true,
  );
}

const GLITCH_CHARS = '▓▒░█#@%&?!';
/** What a screen reader calls a bubble the story waits on. */
const CONTINUE = 'Pokračovat';

/**
 * PAL's avatar and speech bubble. Text is typed out letter by letter; a click
 * or tap on the bubble finishes the current line at once.
 */
export class Dialogue {
  readonly el: HTMLElement;
  /**
   * Where PAL's words go. By default its own bubble; in a conversation on a phone, the thread,
   * which writes them as messages the player can scroll back through.
   */
  speaker: { say(text: string): Promise<void>; tap(): Promise<void> } | undefined;
  readonly #avatar: HTMLElement;
  readonly #name: HTMLElement;
  readonly #bubble: HTMLElement;
  readonly #typed: HTMLElement;
  readonly #spoken: HTMLElement;
  #skip = false;
  #line = 0;
  /** PAL's own 16x16 face while it is still PAL; null once it becomes the assistant. */
  #face: PalFace | null;

  constructor() {
    this.#face = createPalFace('neutral');
    this.#avatar = h('div', { class: 'pal__avatar' }, this.#face.el);
    this.#name = h('div', { class: 'pal__name' });
    this.#name.hidden = true;
    // Screen readers get the whole line at once instead of one letter at a time.
    this.#typed = h('span', { attrs: { 'aria-hidden': 'true' } });
    this.#spoken = h('span', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    this.#bubble = h(
      'div',
      {
        class: 'pal__bubble',
        on: {
          click: () => {
            // Between two bubbles of a long line a click moves on; while typing it finishes the line;
            // a finished line floating over the window, that nothing waits on, is put away.
            if (this.#next) this.#next();
            else if (this.#typing) this.#skip = true;
            else if (!this.#cancelTap && this.el.classList.contains('pal--float')) {
              window.clearTimeout(this.#liveTimer);
              this.#bubble.classList.remove('pal__bubble--live');
            }
          },
        },
      },
      this.#typed,
      this.#spoken,
    );
    // While the story waits on the bubble it is a button: Enter or Space goes on, like a click.
    this.#bubble.addEventListener('keydown', (event) => {
      if (!this.#cancelTap || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      this.#bubble.click();
    });
    this.el = h('div', { class: 'pal' }, h('div', { class: 'pal__who' }, this.#avatar, this.#name), this.#bubble);
  }

  /** Switch the avatar to one of the cast sprites (the freed assistant). */
  setAvatar(id: SpriteId): void {
    this.#face?.stop();
    this.#face = null;
    this.#look = { id, canvas: livingSprite(id) };
    this.#avatar.replaceChildren(this.#look.canvas);
  }

  #look: { id: SpriteId; canvas: HTMLCanvasElement } | undefined;

  /** The freed assistant looks happy or sad (PAL's own face uses setMood). */
  setLookMood(mood: SpriteMood): void {
    if (this.#look) setSpriteMood(this.#look.canvas, this.#look.id, mood);
    else this.setMood(mood === 'sad' ? 'sad' : 'happy');
  }

  /** Shows a name tag under the avatar. An empty name hides it. */
  setName(name: string): void {
    this.#name.textContent = name;
    this.#name.hidden = !name;
  }

  /** PAL's own expression: before it notices you, once it does, or its true face. */
  setMood(mood: PalMood): void {
    if (!this.#face) {
      this.#face = createPalFace(mood);
      this.#avatar.replaceChildren(this.#face.el);
    } else {
      this.#face.setMood(mood);
    }
  }

  /** A one-shot four-pointed-star sparkle over the avatar, for when PAL spots you. */
  noticeYou(): void {
    if (prefersReducedMotion()) return;
    const star = h('span', { class: 'sparkle', attrs: { 'aria-hidden': 'true' } });
    star.addEventListener('animationend', () => star.remove());
    this.#avatar.append(star);
  }

  /** A "!" pops up over the avatar: PAL did not see that coming. */
  exclaim(): void {
    const bang = h('span', { class: 'pal__bang', text: '!', attrs: { 'aria-hidden': 'true' } });
    bang.addEventListener('animationend', () => bang.remove());
    (this.#avatar.parentElement ?? this.#avatar).append(bang);
    if (prefersReducedMotion()) window.setTimeout(() => bang.remove(), 900);
  }

  /** Blinks a cursor a few times, then types the line. For the very first greeting. */
  async blinkThenSay(text: string, blinks = 2): Promise<void> {
    if (this.speaker) return this.speaker.say(text);
    const line = ++this.#line;
    this.#supersede();
    this.#skip = false;
    this.#spoken.textContent = text;
    if (prefersReducedMotion()) {
      this.#typed.textContent = text;
      return;
    }
    for (let i = 0; i < blinks * 2; i++) {
      if (line !== this.#line) return;
      this.#typed.textContent = i % 2 === 0 ? '_' : ' ';
      await sleep(210);
    }
    // 23 ms a letter: a touch quicker than an ordinary line, the greeting sounds eager.
    await this.#type(text, line, 23);
  }

  /**
   * Resolves on the next tap of the bubble; shows a little "tap to go on" hint.
   * A bubble the story waits on stays lit until it is tapped, even where only a
   * speaking bubble shows: it dims like any finished line only after the tap.
   * While it waits it is a focused button, so a keyboard can go on too, and
   * focusing it brings it into view if the window had scrolled away from it.
   */
  tapToContinue(): Promise<void> {
    if (this.speaker) return this.speaker.tap();
    const line = this.#line;
    const bubble = this.#bubble;
    this.#cancelTap?.();
    this.#light();
    bubble.classList.add('pal__bubble--tap');
    bubble.tabIndex = 0;
    bubble.setAttribute('role', 'button');
    bubble.setAttribute('aria-label', CONTINUE);
    return new Promise((resolve) => {
      const onTap = (): void => {
        bubble.removeEventListener('click', onTap);
        document.removeEventListener('click', anywhere, true);
        bubble.classList.remove('pal__bubble--tap');
        bubble.removeAttribute('tabindex');
        bubble.removeAttribute('role');
        bubble.removeAttribute('aria-label');
        this.#cancelTap = undefined;
        this.#dim(this.#typed.textContent ?? '', line);
        resolve();
      };
      /*
       * The bubble is what says "tap me", but while a line waits there is nothing else to do, and
       * aiming at a small bubble over a big picture is a chore. So a click anywhere moves on —
       * except on something that does its own job (a button, a field, the sound button), which
       * would otherwise lose its click to the line.
       */
      const anywhere = (event: Event): void => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest('button, input, select, textarea, a, label, .debug, .mute')) return;
        onTap();
      };
      this.#cancelTap = onTap;
      bubble.addEventListener('click', onTap);
      document.addEventListener('click', anywhere, true);
      /*
       * The bubble takes the focus so that a keyboard can carry on without hunting for it. The
       * ring the browser draws round it is another matter: the player did not put the focus
       * there, and over a bubble that already has an outline it reads as a double border. So it
       * is held back until the player actually touches a key.
       */
      if (bubble.isConnected) {
        bubble.classList.toggle('pal__bubble--quiet', !keyboardInUse);
        bubble.focus();
      }
    });
  }

  /**
   * Time to read a finished line before the next one comes, which a click on the bubble cuts
   * short — like the wait between two bubbles of one long line, and marked the same way, so
   * there is never a moment where the bubble looks finished and a click does nothing.
   */
  rest(ms: number): Promise<void> {
    if (this.speaker) return sleep(Math.min(ms, 600));
    this.#bubble.classList.add('pal__bubble--more');
    this.#light();
    return this.#pause(ms).then(() => {
      this.#bubble.classList.remove('pal__bubble--more');
      this.#dim(this.#typed.textContent ?? '', this.#line);
    });
  }

  /** Stops waiting for a tap (as if it happened), when something else moved the story on. */
  cancelTap(): void {
    this.#cancelTap?.();
  }

  #cancelTap: (() => void) | undefined;

  /** Puts the avatar behind bars, or lets it out with a little jump. */
  setCaged(caged: boolean): void {
    const wasCaged = this.#avatar.classList.contains('pal__avatar--caged');
    this.#avatar.classList.toggle('pal__avatar--caged', caged);
    this.#avatar.classList.toggle('pal__avatar--freed', wasCaged && !caged);
  }

  /** Types a line into the bubble and resolves when it is fully shown. */
  async say(text: string, msPerChar = 26): Promise<void> {
    if (this.speaker) return this.speaker.say(text);
    const line = ++this.#line;
    this.#supersede();
    // A long line comes as a few bubbles, one after another; screen readers get it whole.
    // The bubble floating over the window has room for two lines only.
    const floating = this.el.classList.contains('pal--float');
    const parts = chunks(text, floating ? Math.min(bubbleMax(), 80) : bubbleMax());
    this.#spoken.textContent = text;
    this.#light();
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i] ?? '';
      this.#skip = false;
      this.#typed.textContent = '';
      if (prefersReducedMotion()) this.#typed.textContent = part;
      else await this.#type(part, line, msPerChar);
      if (line !== this.#line) return;
      if (i < parts.length - 1) {
        this.#bubble.classList.add('pal__bubble--more');
        await this.#pause(1400 + part.length * 40);
        this.#bubble.classList.remove('pal__bubble--more');
        if (line !== this.#line) return;
      }
    }
    this.#dim(parts.at(-1) ?? text, line);
  }

  #next: (() => void) | undefined;

  /**
   * A new line takes over: the old line's wait between bubbles ends (so the next click
   * goes to the new line, and its timer cannot strip the new line's cue later) and its
   * "more coming" cue goes. Called after the line counter moves on, so the old line stops.
   */
  #supersede(): void {
    this.#next?.();
    this.#bubble.classList.remove('pal__bubble--more');
  }

  /** Time to read a bubble before the next one of the same line; a click cuts it short. */
  #pause(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = (): void => {
        window.clearTimeout(timer);
        if (this.#next === done) this.#next = undefined;
        resolve();
      };
      const timer = window.setTimeout(done, ms);
      this.#next = done;
    });
  }

  #liveTimer = 0;

  /**
   * Marks the bubble as speaking. Where PAL's window hides the conversation
   * (a scene that needs all the room), only a speaking bubble shows, on its own.
   */
  #light(): void {
    window.clearTimeout(this.#liveTimer);
    this.#bubble.classList.add('pal__bubble--live');
  }

  /** A while after the line is finished, the bubble stops speaking (if no new line came and no tap is awaited). */
  #dim(text: string, line: number): void {
    window.clearTimeout(this.#liveTimer);
    this.#liveTimer = window.setTimeout(() => {
      if (line === this.#line && !this.#cancelTap) this.#bubble.classList.remove('pal__bubble--live');
    }, 2600 + text.length * 40);
  }

  /** Types `text` character by character, if this is still the current line. */
  /** True while a line is being typed out. */
  #typing = false;

  async #type(text: string, line: number, msPerChar: number): Promise<void> {
    this.#typed.textContent = '';
    this.#typing = true;
    try {
      for (const char of text) {
        if (line !== this.#line) return;
        if (this.#skip) break;
        this.#typed.textContent += char;
        await sleep(char === ' ' ? msPerChar / 2 : msPerChar);
      }
      if (line === this.#line) this.#typed.textContent = text;
    } finally {
      if (line === this.#line) this.#typing = false;
    }
  }

  /** Scrambles whatever is in the bubble, then wipes it. */
  async glitch(durationMs = 520): Promise<void> {
    const line = ++this.#line;
    this.#supersede();
    if (prefersReducedMotion()) {
      this.#typed.textContent = '';
      return;
    }
    const length = Math.max(8, this.#typed.textContent?.length ?? 0);
    this.#bubble.classList.add('pal__bubble--glitch');
    const until = performance.now() + durationMs;
    while (performance.now() < until && line === this.#line) {
      let noise = '';
      for (let i = 0; i < length; i++) {
        noise += GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)];
      }
      this.#typed.textContent = noise;
      await sleep(45);
    }
    this.#bubble.classList.remove('pal__bubble--glitch');
    if (line === this.#line) this.#typed.textContent = '';
  }
}
