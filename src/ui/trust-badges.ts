import { DONTCLICK } from '../content/dontclick.ts';
import type { Badge } from './window.ts';

/**
 * The badges under PAL's window. The shield is the same protection as the panel behind the
 * "Nesahat" sign: once the player has switched it off there, it greys out here for good.
 */
export function trustBadges(off: boolean): Badge[] {
  return [
    { icon: 'lock', label: '100% bezpečné' },
    off ? { icon: 'shieldOff', label: DONTCLICK.badgeOff, off: true } : { icon: 'shield', label: DONTCLICK.badgeOn },
  ];
}
