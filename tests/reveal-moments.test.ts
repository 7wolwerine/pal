import { describe, expect, it } from 'vitest';
import { Witness } from '../src/core/witness.ts';
import { revealMoments } from '../src/scenes/reveal-model.ts';

type Rec = [scene: string, kind: string, data?: Record<string, string | number | boolean>];

function events(...list: Rec[]): Witness['events'] {
  const w = new Witness(() => 0);
  for (const [scene, kind, data] of list) w.record({ scene, kind, data });
  return w.events;
}

describe('revealMoments', () => {
  it('tells at most three falls, the most serious first, one per scene', () => {
    const m = revealMoments(
      events(
        ['fidgets', 'consent', { words: 412, ms: 6000 }],
        ['dontclick', 'forbidden-press'],
        ['dontclick', 'forbidden-press'],
        ['chest', 'ar-code'],
        ['plea', 'plea-choice', { refusals: 1 }],
        ['plea', 'otp-shared', { ms: 8200 }],
        ['download', 'ran-download'],
        ['download', 'toolbar-accepted', { closes: 2 }],
        ['crash', 'called-support', { ms: 5300 }],
      ),
    );
    expect(m.fell.map((x) => x.trick)).toEqual(['otp-scam', 'tech-support', 'fake-download']);
    expect(m.fell.map((x) => x.scene)).toEqual(['plea', 'crash', 'download']);
    expect(m.fell[0]?.you).toBe('Kód z SMS jsi mi přepsal za 8 s.');
    for (const x of m.fell) {
      expect(x.rule.length).toBeGreaterThan(10);
      expect(x.name).not.toMatch(/\(/);
    }
  });

  it('says what the player saw through, and never as a fall', () => {
    const m = revealMoments(
      events(
        ['fidgets', 'consent', { byPal: true }],
        ['dontclick', 'left-alone'],
        ['chest', 'declined-points'],
        ['plea', 'walked-away', { refusals: 3 }],
        ['download', 'uac-declined'],
        ['download', 'walked-away'],
        ['download', 'toolbar-declined', { how: 'esc' }],
        ['prize', 'declined-email'],
        ['crash', 'bsod-restart'],
      ),
    );
    expect(m.fell).toEqual([]);
    expect(m.resisted.map((x) => x.trick)).toEqual([
      'tech-support',
      'fake-download',
      'fake-close',
      'romance-scam',
      'blind-consent',
      'camera-permission',
      'data-as-currency',
      'reactance',
    ]);
  });

  it('mixes: a player who fell for some and not others', () => {
    const m = revealMoments(
      events(['desk', 'gave-in', { refusals: 1 }], ['dontclick', 'left-alone'], ['crash', 'bsod-restart'], ['prize', 'paid-with-data']),
    );
    expect(m.fell.map((x) => x.trick)).toEqual(['data-as-currency', 'guilt-trip']);
    expect(m.resisted.map((x) => x.trick)).toEqual(['tech-support', 'reactance']);
  });

  it('tells nothing for a game with nothing in it', () => {
    expect(revealMoments([])).toEqual({ fell: [], resisted: [] });
  });
});
