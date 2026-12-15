import type { WitnessEvent } from './witness.ts';

/**
 * Where the player got to, so a reload (a phone dropping the tab, a stray swipe, F5) picks the
 * game up at the scene they were in instead of at the letterbox.
 *
 * It is kept in sessionStorage only: it lives as long as the tab and is gone once the tab is
 * closed, so nothing the player said stays on a shared computer. The e-mail address given for
 * the prize is never written down at all.
 */

const KEY = 'pal.progress.v1';
const VERSION = 1;

export interface Saved<P> {
  readonly v: number;
  /** The scene to start again, from its beginning. */
  readonly scene: string;
  readonly profile: P;
  readonly events: readonly WitnessEvent[];
  readonly tallies: readonly (readonly [string, number])[];
  /** Milliseconds the session had run when the scene began. */
  readonly elapsed: number;
}

/** The parts of a disclosure that must not be written down. */
const PRIVATE_FIELDS: ReadonlySet<string> = new Set(['email']);

function storage(): Storage | undefined {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}

/** Writes the snapshot. Any failure (private mode, a full or blocked store) is silently skipped. */
export function saveProgress<P extends object>(
  snapshot: { scene: string; profile: P; events: readonly WitnessEvent[]; tallies: readonly (readonly [string, number])[]; elapsed: number },
  store: Storage | undefined = storage(),
): void {
  if (!store) return;
  const { email: _email, ...profile } = snapshot.profile as P & { email?: unknown };
  const events = snapshot.events.filter((e) => !(e.kind === 'disclose' && typeof e.data?.field === 'string' && PRIVATE_FIELDS.has(e.data.field)));
  try {
    store.setItem(KEY, JSON.stringify({ ...snapshot, v: VERSION, profile, events }));
  } catch {
    // Nothing to be done: the game simply starts over after a reload.
  }
}

/** The last snapshot, or undefined when there is none or it cannot be read. */
export function loadProgress<P>(store: Storage | undefined = storage()): Saved<P> | undefined {
  if (!store) return undefined;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as Saved<P>;
    if (saved?.v !== VERSION || typeof saved.scene !== 'string' || !Array.isArray(saved.events) || !Array.isArray(saved.tallies)) return undefined;
    if (typeof saved.profile !== 'object' || saved.profile === null || typeof saved.elapsed !== 'number') return undefined;
    return saved;
  } catch {
    return undefined;
  }
}

export function clearProgress(store: Storage | undefined = storage()): void {
  try {
    store?.removeItem(KEY);
  } catch {
    // Already as good as gone.
  }
}
