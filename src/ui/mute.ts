import { audio } from '../audio/engine.ts';
import { h } from './dom.ts';

/** Drawn rather than taken from a typeface, whose own note is too thin to read at this size. */
const NOTE =
  'M14 3.2c2.6.5 4.6 1.9 5.6 4.1.3.7-.6 1.2-1 .6-1-1.4-2.4-2.2-4.6-2.6v10.6a4.5 4.5 0 1 1-2.6-4.1V3.9c0-.5.4-.8 1-.7Z';

/** The round button that turns the music off and on. */
export function createMute(): HTMLButtonElement {
  const button = h('button', { class: 'mute', attrs: { type: 'button' } });
  button.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="${NOTE}"/></svg>`;
  const show = (): void => {
    button.setAttribute('aria-pressed', String(audio.muted));
    button.setAttribute('aria-label', audio.muted ? 'Zapnout hudbu' : 'Ztlumit hudbu');
    button.classList.toggle('mute--off', audio.muted);
  };
  button.addEventListener('click', () => {
    audio.setMuted(!audio.muted);
    show();
  });
  show();
  return button;
}
