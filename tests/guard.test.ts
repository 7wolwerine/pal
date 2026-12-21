import { describe, expect, it } from 'vitest';
import { guardOff } from '../src/core/guard.ts';
import { Witness } from '../src/core/witness.ts';
import { buildTimeline, revealMoments } from '../src/scenes/reveal-model.ts';
import { toPlayer } from '../src/core/player.ts';
import { trustBadges } from '../src/ui/trust-badges.ts';
import { DONTCLICK } from '../src/content/dontclick.ts';
import { DOWNLOAD } from '../src/content/download.ts';
import { NIGHT } from '../src/content/nightmare.ts';

function events(...list: [scene: string, kind: string, data?: Record<string, string | number | boolean>][]): Witness['events'] {
  const w = new Witness(() => 0);
  for (const [scene, kind, data] of list) w.record({ scene, kind, data });
  return w.events;
}

describe('the computer protection behind "Nesahat"', () => {
  it('is on until the guard-off event, and stays off after it', () => {
    expect(guardOff([])).toBe(false);
    expect(guardOff(events(['dontclick', 'forbidden-press'], ['dontclick', 'left-alone']))).toBe(false);
    expect(guardOff(events(['dontclick', 'forbidden-press'], ['dontclick', 'guard-off'], ['chest', 'chest-open']))).toBe(true);
  });

  it('shows the same name on the board, the badge and the install', () => {
    const on = trustBadges(false);
    const off = trustBadges(true);
    expect(on.map((b) => b.label)).toEqual(['100% bezpečné', 'Ochrana počítače']);
    expect(on.some((b) => b.off)).toBe(false);
    expect(off[1]).toEqual({ icon: 'shieldOff', label: 'Ochrana vypnuta', off: true });
    expect(DONTCLICK.guardOn).toMatch(/^Ochrana počítače/);
    expect(DONTCLICK.plate.join(' ')).toBe('Ochrana počítače');
    expect(DOWNLOAD.uac.title).toBe('Ochrana počítače');
    expect(DOWNLOAD.unguardedStep).toMatch(/^Ochrana počítače: vypnuta/);
  });

  it('tells an install nobody asked about as the result of switching the protection off', () => {
    const list = events(
      ['dontclick', 'forbidden-press'],
      ['dontclick', 'guard-off', { presses: 4 }],
      ['download', 'download-started'],
      ['download', 'ran-download', { declined: 0, unguarded: true }],
    );
    const moment = revealMoments(list).fell.find((m) => m.trick === 'fake-download');
    expect(toPlayer(moment?.you ?? '')).toBe('Spustil jsi program od neznámého vydavatele. Nikdo se Tě nezeptal.');
    expect(toPlayer(moment?.why ?? '', true)).toBe('Ochranu počítače jsi předtím vypnula sama, u tlačítka „Nesahat“.');
    const lines = buildTimeline(list).map((l) => toPlayer(l.text));
    expect(lines).toContain('Vypnul jsi ochranu počítače. Stačila jedna věta: nikdo Ti přece nebude říkat, co máš dělat.');
    expect(lines.find((l) => l.startsWith('Spustil jsi program'))).toMatch(/ochranu počítače jsi předtím vypnul sám\.$/);
  });

  it('keeps the old story when the protection was on and the prompt came up', () => {
    const list = events(['download', 'uac-declined'], ['download', 'ran-download', { declined: 1, unguarded: false }]);
    const moment = revealMoments(list).fell.find((m) => m.trick === 'fake-download');
    expect(toPlayer(moment?.you ?? '')).toMatch(/řekl ne\. Pak jsi program stejně spustil/);
    expect(toPlayer(moment?.why ?? '')).not.toMatch(/Ochranu/);
    expect(buildTimeline(list).map((l) => toPlayer(l.text)).join(' ')).not.toMatch(/Nikdo se Tě nezeptal/);
  });

  it('says so in the nightmare too', () => {
    const base = { deaths: 0, tidied: false, presses: 4, points: 0, opened: false, kindly: { asked: 0, obeyed: 0 }, card: false, refusals: 0, uacNo: 0, mailSent: false, mirror: false, called: false, dictated: false };
    expect(toPlayer(NIGHT.captions.download({ ...base, ran: true, unguarded: true }))).toMatch(/^Ochranu počítače jsi vypnul sám/);
    expect(toPlayer(NIGHT.captions.download({ ...base, ran: true }))).toMatch(/klíče od počítače/);
  });
});
