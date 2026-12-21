import type { TextEntry, TextPath } from '../../tools/texts.ts';
import { templateFn, textKey } from './model.ts';

/**
 * The texts as the running game holds them: the very objects the scenes read from. An edit is
 * written straight into them, so the next time a scene says the line it says the new one; the
 * originals are kept, so an edit can be taken back.
 */
const MODULES = import.meta.glob<Record<string, unknown>>('../content/*.ts', { eager: true });

const originals = new Map<string, unknown>();

function holder(entry: TextEntry): { parent: Record<string | number, unknown>; last: string | number } | undefined {
  const mod = MODULES[`../content/${entry.file.replace(/^src\/content\//, '')}`];
  if (!mod || entry.path.length === 0) return undefined;
  let node: unknown = mod[entry.exportName];
  const path: TextPath = entry.path;
  for (const step of path.slice(0, -1)) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string | number, unknown>)[step];
  }
  const last = path[path.length - 1];
  if (typeof node !== 'object' || node === null || last === undefined) return undefined;
  return { parent: node as Record<string | number, unknown>, last };
}

/** False for a text the game cannot be shown live (a constant on its own): it changes once it is in the files. */
export function canPreview(entry: TextEntry): boolean {
  return entry.live && holder(entry) !== undefined;
}

/** Puts the text in the game; `undefined` puts the original back. */
export function setLive(entry: TextEntry, text: string | undefined): void {
  if (!entry.live) return;
  const h = holder(entry);
  if (!h) return;
  const key = textKey(entry);
  if (!originals.has(key)) originals.set(key, h.parent[h.last]);
  if (text === undefined) {
    h.parent[h.last] = originals.get(key);
    return;
  }
  h.parent[h.last] = entry.kind === 'template' ? templateFn(text, entry.params ?? []) : text;
}
