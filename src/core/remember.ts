import type { Memory } from './memory.ts';

/**
 * What PAL remembers of the last game on this device, across a closed tab, a new day and
 * "Hrát znovu". One device is taken to be one player. It holds only the summary in Memory (the
 * name the player typed and a few counts), never the e-mail; it stays in the browser, is sent
 * nowhere, and the reveal offers to forget it.
 */
const KEY = 'pal.memory.v1';
const VERSION = 1;

export interface Remembered extends Memory {
  /** Whether that game got as far as the reveal. */
  readonly finished: boolean;
}

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** Writes what this game has come to so far. Any failure (private mode, file://, a blocked store) is skipped. */
export function remember(memory: Memory, finished: boolean, store: Storage | undefined = storage()): void {
  if (!store || !memory.name) return;
  try {
    store.setItem(KEY, JSON.stringify({ v: VERSION, ...memory, finished }));
  } catch {
    // Then PAL simply forgets.
  }
}

/** The last game on this device, or undefined when there is none or it cannot be read. */
export function recall(store: Storage | undefined = storage()): Remembered | undefined {
  if (!store) return undefined;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return undefined;
    const m = JSON.parse(raw) as Partial<Remembered> & { v?: number };
    if (m?.v !== VERSION || typeof m.name !== 'string' || !m.name) return undefined;
    const n = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
    return {
      name: m.name,
      date: typeof m.date === 'string' ? m.date : '',
      deaths: n(m.deaths),
      presses: n(m.presses),
      refusals: n(m.refusals),
      tricks: n(m.tricks),
      finished: m.finished === true,
      ...(typeof m.feminine === 'boolean' ? { feminine: m.feminine } : {}),
    };
  } catch {
    return undefined;
  }
}

export function forget(store: Storage | undefined = storage()): void {
  try {
    store?.removeItem(KEY);
  } catch {
    // Already as good as gone.
  }
}

let past: Remembered | undefined;
let caught = false;

/**
 * The game before this one, as it was when this page loaded. Taken once, before this game
 * starts writing over it, so PAL can still bring it up a few scenes in.
 */
export function pastGame(): Remembered | undefined {
  if (!caught) {
    past = recall();
    caught = true;
  }
  return past;
}
