import { h, icon, ICONS, prefersReducedMotion } from './dom.ts';

export type WindowButton = 'minimize' | 'maximize' | 'close';

export interface FakeWindow {
  readonly el: HTMLElement;
  /** Scenes render into this. */
  readonly body: HTMLElement;
  setTitle(title: string): void;
  /** Replaces the trust badges under the content. */
  setBadges(badges: readonly Badge[]): void;
  /** A frustrated shake: what the window does instead of what a refusing button was asked for. */
  shake(): void;
  /** Comes up on the screen like an old monitor, with a star flashing in the middle. */
  powerOn(): void;
}

export interface Badge {
  readonly icon: keyof typeof ICONS;
  readonly label: string;
  /** Greyed out: the thing it vouches for is switched off. */
  readonly off?: boolean;
}

const BUTTON_LABELS: Record<WindowButton, string> = {
  minimize: 'Minimalizovat',
  maximize: 'Maximalizovat',
  close: 'Zavřít',
};

/**
 * A window drawn inside the page. It is an ordinary element, so whatever it
 * later does (glitch, fall apart, blue screen) stays inside the page and never
 * touches the real system.
 */
export function createWindow(title: string, onButton: (button: WindowButton) => void): FakeWindow {
  const titleEl = h('span', { class: 'win__title', text: title });
  const body = h('div', { class: 'win__body' });
  const foot = h('div', { class: 'win__foot' });

  const buttons = (['minimize', 'maximize', 'close'] as const).map((name) =>
    h(
      'button',
      {
        class: 'win__btn',
        attrs: { type: 'button', 'aria-label': BUTTON_LABELS[name] },
        on: { click: () => onButton(name) },
      },
      icon(ICONS[name]),
    ),
  );

  const el = h(
    'section',
    { class: 'win', attrs: { 'aria-label': 'PAL' } },
    h('header', { class: 'win__bar' }, icon(ICONS.heart, 'win__icon'), titleEl, ...buttons),
    body,
    foot,
  );

  /*
   * The window can be dragged about by its title bar, the way a window is. It stays inside the
   * screen it stands on, and on a phone, where it fills that screen, there is nowhere to drag
   * it to and nothing happens. Buttons in the bar keep their own job.
   */
  const bar = el.querySelector<HTMLElement>('.win__bar');
  let drag: { id: number; x: number; y: number; dx: number; dy: number; maxX: number; maxY: number } | undefined;
  const offset = { x: 0, y: 0 };
  const place = (): void => {
    el.style.transform = offset.x || offset.y ? `translate(${offset.x}px, ${offset.y}px)` : '';
  };
  bar?.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    const screen = el.parentElement;
    if (!screen) return;
    const room = screen.getBoundingClientRect();
    const mine = el.getBoundingClientRect();
    // No room to move: it is the whole screen.
    if (mine.width >= room.width - 4 && mine.height >= room.height - 4) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: offset.x,
      dy: offset.y,
      maxX: Math.max(0, room.right - mine.right + offset.x),
      maxY: Math.max(0, room.bottom - mine.bottom + offset.y),
    };
    bar.setPointerCapture(event.pointerId);
    bar.classList.add('win__bar--held');
    // How far it may go the other way: its own left and top edges against the screen's.
    const minX = room.left - mine.left + offset.x;
    const minY = room.top - mine.top + offset.y;
    const move = (e: PointerEvent): void => {
      if (!drag || e.pointerId !== drag.id) return;
      offset.x = Math.min(drag.maxX, Math.max(minX, drag.dx + e.clientX - drag.x));
      offset.y = Math.min(drag.maxY, Math.max(minY, drag.dy + e.clientY - drag.y));
      place();
    };
    const drop = (): void => {
      drag = undefined;
      bar.classList.remove('win__bar--held');
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', drop);
      bar.removeEventListener('pointercancel', drop);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', drop);
    bar.addEventListener('pointercancel', drop);
  });

  // Both animations are classes that come off when they end, so neither fights a later one
  // (minimise, crash). One listener for good: an animation cut short never reports its end.
  el.addEventListener('animationend', (event) => {
    if (event.target === el) el.classList.remove('win--nope', 'win--boot');
  });
  const play = (animation: 'win--nope' | 'win--boot'): void => {
    el.classList.remove('win--nope', 'win--boot');
    // Reading a layout property restarts the animation when the class comes back.
    void el.offsetWidth;
    el.classList.add(animation);
  };
  const star = h('span', { class: 'boot-star', attrs: { 'aria-hidden': 'true' } });
  star.addEventListener('animationend', () => star.remove());

  return {
    el,
    body,
    shake: () => play('win--nope'),
    powerOn: () => {
      play('win--boot');
      star.remove();
      if (!prefersReducedMotion()) el.append(star);
    },
    setTitle: (next) => {
      titleEl.textContent = next;
    },
    setBadges: (badges) => {
      foot.replaceChildren(
        ...badges.map((b) => h('span', { class: b.off ? 'chip chip--off' : 'chip' }, icon(ICONS[b.icon]), h('span', { text: b.label }))),
      );
    },
  };
}
