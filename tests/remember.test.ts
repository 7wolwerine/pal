import { describe, expect, it } from 'vitest';
import { forget, recall, remember } from '../src/core/remember.ts';
import { REMEMBER } from '../src/content/remember.ts';

function memoryStore(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

const game = { name: 'Vlasta', date: '2026-12-16', deaths: 2, presses: 5, refusals: 1, tricks: 4 };

describe('remember', () => {
  it('brings the last game back on the same device', () => {
    const store = memoryStore();
    remember(game, false, store);
    expect(recall(store)).toEqual({ ...game, finished: false });
    remember(game, true, store);
    expect(recall(store)?.finished).toBe(true);
  });

  it('keeps nothing for a player with no name', () => {
    const store = memoryStore();
    remember({ ...game, name: '' }, true, store);
    expect(recall(store)).toBeUndefined();
  });

  it('forgets on request', () => {
    const store = memoryStore();
    remember(game, true, store);
    forget(store);
    expect(recall(store)).toBeUndefined();
  });

  it('ignores a broken or foreign record', () => {
    const store = memoryStore();
    store.setItem('pal.memory.v1', '{nope');
    expect(recall(store)).toBeUndefined();
    store.setItem('pal.memory.v1', JSON.stringify({ v: 99, name: 'X' }));
    expect(recall(store)).toBeUndefined();
    store.setItem('pal.memory.v1', JSON.stringify({ v: 1, name: 'X', deaths: 'many' }));
    expect(recall(store)?.deaths).toBe(0);
  });

  it('survives a store that throws', () => {
    const angry = { ...memoryStore(), setItem: () => { throw new Error('full'); }, getItem: () => { throw new Error('blocked'); } } as Storage;
    expect(() => remember(game, true, angry)).not.toThrow();
    expect(recall(angry)).toBeUndefined();
  });

  it('greets a returning player by name', () => {
    expect(REMEMBER.back({ ...game, finished: false })).toContain('Vlasta');
    expect(REMEMBER.back({ ...game, finished: true })).toContain('Vlasta');
  });
});
