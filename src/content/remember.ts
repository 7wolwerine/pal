import type { Remembered } from '../core/remember.ts';

/**
 * PAL remembers the last game on this device. The welcome greets a returning player by the
 * name typed last time and one thing they did; a reload in the middle of a game is met with
 * the same voice.
 */
export const REMEMBER = {
  /** Instead of the first "hello", to someone PAL has met before on this device. */
  back: (past: Remembered): string => {
    if (!past.finished) return `Ahoj zase, ${past.name}. Minule jsi mi utekl{|a}. Ale já si pamatuju všechno.`;
    const what =
      past.presses > 0
        ? `Minule jsi to tlačítko „Nesahat“ zmáčkl{|a} ${past.presses}×.`
        : past.deaths > 0
          ? `Minule jsem se Ti v nádrži utopil ${past.deaths}×.`
          : 'Minule jsi to se mnou dohrál{|a} až do konce.';
    return `Ahoj zase, ${past.name}! ${what}`;
  },
  /** When the page comes back in the middle of a game. */
  cameBack: 'Utekl{|a} jsi mi. Ale já tu pořád jsem.',
  /** The reveal's button, and what it says once pressed. */
  forget: 'Zapomeň na mě',
  forgotten: 'Zapomenuto',
  forgetHint: 'Bez toho si Tě tenhle prohlížeč bude pamatovat i příště.',
} as const;
