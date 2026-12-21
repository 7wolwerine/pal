import type { WitnessEvent } from './witness.ts';

/**
 * The computer's protection: the panel behind the "Nesahat" sign. Pressing the sign enough
 * times switches it off, and it stays off for the rest of the game: the window's badge says so,
 * and later nothing stops PAL Pro from installing without asking.
 */
export function guardOff(events: readonly Pick<WitnessEvent, 'kind'>[]): boolean {
  return events.some((e) => e.kind === 'guard-off');
}
