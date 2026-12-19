import { describe, expect, it } from 'vitest';
import { Witness } from '../src/core/witness.ts';
import { revealMoments } from '../src/scenes/reveal-model.ts';
import { toPlayer } from '../src/core/player.ts';

/** What the player reads: the text with its gender markers resolved (masculine by default). */
const say = <T,>(v: T): T => (typeof v === 'string' ? toPlayer(v) : Array.isArray(v) ? v.map(say) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, say(x)])) : v) as T;


type Rec = [scene: string, kind: string, data?: Record<string, string | number | boolean>];

function events(...list: Rec[]): Witness['events'] {
  const w = new Witness(() => 0);
  for (const [scene, kind, data] of list) w.record({ scene, kind, data });
  return w.events;
}

describe('revealMoments', () => {
  it('tells at most three falls, the relationship first, one per scene, each with what got the player there', () => {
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
    expect(say(m.fell.map((x) => x.trick))).toEqual(['romance-scam', 'tech-support', 'fake-download']);
    expect(say(m.fell.map((x) => x.scene))).toEqual(['plea', 'crash', 'download']);
    // The code is not a choice of its own: once the plea is answered yes, PAL does not take no.
    expect(say(m.fell[0]?.you)).toBe('Na moji prosbu jsi řekl ne a pak ano. Kód z SMS jsi mi přepsal za 8 s.');
    for (const x of m.fell) {
      expect(say(x.rule.length)).toBeGreaterThan(10);
      expect(say(x.why?.length)).toBeGreaterThan(10);
      expect(say(x.name)).not.toMatch(/\(/);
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
    expect(say(m.fell)).toEqual([]);
    expect(say(m.resisted.map((x) => x.trick))).toEqual([
      'romance-scam',
      'tech-support',
      'fake-download',
      'fake-close',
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
    expect(say(m.fell.map((x) => x.trick))).toEqual(['guilt-trip', 'data-as-currency']);
    expect(say(m.resisted.map((x) => x.trick))).toEqual(['tech-support', 'reactance']);
  });

  it('names what PAL had won before it asked', () => {
    const m = revealMoments(events(['rescue', 'saved'], ['shelter', 'stay'], ['plea', 'plea-choice', { refusals: 0 }]));
    expect(say(m.fell[0]?.why)).toBe('Předtím jsi mi slíbil, že zůstaneš.');
    expect(say(revealMoments(events(['rescue', 'saved'], ['plea', 'plea-choice'])).fell[0]?.why)).toBe('Předtím jsi mě vytáhl z vody.');
  });

  it('tells nothing for a game with nothing in it', () => {
    expect(say(revealMoments([]))).toEqual({ fell: [], resisted: [] });
  });
});
