/**
 * Where the text editor keeps its unsent edits: in this browser only, until they go out as an
 * issue and come back in the game's own files. Kept apart from the editor, so the game can ask
 * whether there are any without loading it.
 */
export const DRAFTS_KEY = 'pal.texts.v1';

export function hasTextDrafts(): boolean {
  try {
    const raw = globalThis.localStorage?.getItem(DRAFTS_KEY);
    return !!raw && raw !== '{}';
  } catch {
    return false;
  }
}
