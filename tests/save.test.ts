import { describe, expect, it } from 'vitest';
import { clearProgress, loadProgress, saveProgress } from '../src/core/save.ts';
import { Witness } from '../src/core/witness.ts';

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

describe('progress', () => {
  it('picks the game up with the same record and the clock running on', () => {
    let now = 1000;
    const before = new Witness(() => now);
    before.disclose('welcome', 'osint', 'name', 'Vlasta');
    now += 5000;
    before.record({ scene: 'fidgets', kind: 'tidied', trick: 'completion-urge', data: { round: 1 } });
    before.tally('click', 7);
    const store = memoryStore();
    saveProgress({ scene: 'paint', profile: { name: 'Vlasta', points: 12 }, events: before.events, tallies: before.tallies, elapsed: before.elapsed }, store);

    const saved = loadProgress<{ name?: string; points?: number }>(store);
    expect(saved?.scene).toBe('paint');
    expect(saved?.profile).toEqual({ name: 'Vlasta', points: 12 });

    now = 90_000;
    const after = new Witness(() => now);
    after.restore(saved!.events, saved!.tallies, saved!.elapsed);
    expect(after.events.map((e) => e.kind)).toEqual(['disclose', 'tidied']);
    expect(after.count('click')).toBe(7);
    expect(after.elapsed).toBe(5000);
    now += 250;
    expect(after.record({ scene: 'paint', kind: 'filled' }).seq).toBe(2);
    expect(after.elapsed).toBe(5250);
  });

  it('never writes down the e-mail address', () => {
    const w = new Witness();
    w.disclose('prize', 'real-email', 'email', 'someone@example.com');
    w.record({ scene: 'prize', kind: 'mail-sent' });
    const store = memoryStore();
    saveProgress({ scene: 'glass', profile: { name: 'A', email: 'someone@example.com' }, events: w.events, tallies: [], elapsed: 0 }, store);
    expect(store.getItem('pal.progress.v1')).not.toContain('example.com');
    expect(loadProgress(store)?.events.map((e) => e.kind)).toEqual(['mail-sent']);
  });

  it('ignores what it cannot read, and forgets on request', () => {
    const store = memoryStore();
    store.setItem('pal.progress.v1', '{not json');
    expect(loadProgress(store)).toBeUndefined();
    store.setItem('pal.progress.v1', JSON.stringify({ v: 99, scene: 'paint' }));
    expect(loadProgress(store)).toBeUndefined();
    saveProgress({ scene: 'paint', profile: {}, events: [], tallies: [], elapsed: 0 }, store);
    expect(loadProgress(store)?.scene).toBe('paint');
    clearProgress(store);
    expect(loadProgress(store)).toBeUndefined();
  });

  it('only restores an empty witness', () => {
    const w = new Witness();
    w.record({ scene: 'x', kind: 'y' });
    expect(() => w.restore([], [], 0)).toThrow();
  });
});
