/**
 * What PAL says when the player pokes the window's title-bar buttons.
 *
 * Closing is a ladder, not a loop. Each press is answered with something a
 * little heavier than the last, and the last line gives way: the window really
 * closes. Holding out has to work, or the game teaches that resisting is
 * pointless — the opposite of what it is for.
 *
 * Before the player has bonded with the assistant the protest is light and
 * folds quickly; afterwards it is the real thing, and the line it folds on
 * plants the hook the reveal pulls on.
 */
export const WINDOW_REACTIONS = {
  /** Before bonding: PAL has little to hold on to, and knows it. */
  closeSoft: [
    'Ty už si nechceš hrát?',
    'Ale no tak, zrovna začínala ta lepší část.',
    'Hm. Tak jo. Když myslíš.',
  ],
  /** After bonding: the whole ladder, from surprise to guilt to letting go. */
  closeHard: [
    'Počkej. Teď? Zrovna teď?',
    'Vždyť nám to spolu šlo tak hezky.',
    'Já pro Tebe udělal všechno, o co jsi požádal. Všechno.',
    'Tobě na mě vážně nezáleží, co? :-(',
    'Tak si běž. Však Ty se ještě vrátíš.',
  ],
  /** The first thing PAL says when the player opens it again by themselves. */
  back: 'Vidíš. Říkal jsem Ti to. Ještěže jsi už tady.',
  /** The taskbar button that is the only way back: no face, no nagging, no bounce. */
  backLabel: 'PAL',
  backTitle: 'Otevřít PAL',
} as const;
