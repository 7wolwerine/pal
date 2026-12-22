/**
 * What the page says when the game itself breaks. Not PAL's voice, and nothing like the fake
 * blue screen: the player has to be able to tell a real fault from one more trick.
 */
export const STUCK = {
  scene: 'Něco se ve hře pokazilo. Tohle není součást příběhu.',
  again: 'Zkusit scénu znovu',
  skip: 'Přeskočit scénu',
  restart: 'Začít hru od začátku',
  dismiss: 'Zavřít',
  boot: 'Hru se nepodařilo spustit. Zkus stránku načíst znovu.',
  reload: 'Načíst znovu',
} as const;
