import { afterEach, expect, it, vi } from 'vitest';
import { attachReturn, destination, readLaunch } from '../src/ui/portfolio.ts';

const root = 'https://pal.neotvir.at/';
function entry() {
  return {
    state: { existing: true } as Record<string, unknown>,
    url: root,
    replaceState(state: Record<string, unknown>, _title: string, url?: string | URL | null) {
      this.state = state;
      this.url = String(url);
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['card', 'cs', '/kyber?card=cyber-lab-social', 'Zpět na kartu'],
  ['card', 'en', '/en/cyber?card=cyber-lab-social', 'Back to card'],
  ['card-page', 'cs', '/karty/cyber-lab-social', 'Zpět na kartu'],
  ['card-page', 'en', '/en/cards/cyber-lab-social', 'Back to card'],
  ['terminal', 'cs', '/terminal', 'Zpět do terminálu'],
  ['terminal', 'en', '/en/terminal', 'Back to terminal'],
])('restores %s / %s after reload but not after sharing', (from, lang, path, label) => {
  const history = entry();
  const launch = readLaunch(new URL(root+'?from='+from+'&lang='+lang), history);
  expect(destination(launch!)).toMatchObject({ href: 'https://neotvir.at'+path, label });
  expect(history.url).toBe(root);
  expect(history.state.existing).toBe(true);
  expect(readLaunch(new URL(history.url), history)).toEqual(launch);
  expect(readLaunch(new URL(history.url), entry())).toBeUndefined();
});

it.each(['', '?screen', '?card', '?from=unknown', '?from=card&lang=xx', '?from=terminal&from=card',
  '?from=https://example.invalid/', '?debug&scene=reveal'])('leaves %s standalone', query => {
  expect(readLaunch(new URL(root+query), entry())).toBeUndefined();
});

it('preserves unrelated parameters and fragments and ignores arbitrary destinations', () => {
  const history = entry();
  const launch = readLaunch(new URL(root+'?debug=1&from=card&next=elsewhere#part'), history);
  expect(history.url).toBe(root+'?debug=1&next=elsewhere#part');
  expect(destination(launch!).href).toBe('https://neotvir.at/kyber?card=cyber-lab-social');
  expect(readLaunch(new URL('file:///pal.html?from=card'), history)).toBeUndefined();
});

it('asks before leaving a live game, never after finishing, and resets on replay', () => {
  const replace = vi.fn();
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  const buttons: HTMLButtonElement[] = [];
  vi.stubGlobal('location', {href: root+'?from=terminal&lang=cs',replace});
  vi.stubGlobal('window', {confirm});
  vi.stubGlobal('history', entry());
  vi.stubGlobal('document', {
    createElement: () => ({ setAttribute() {}, addEventListener(_type: string, fn: () => void) { Object.assign(this,{click:fn}); } }),
    body: {append: (button: HTMLButtonElement) => buttons.push(button)},
  });
  const nav = attachReturn()!;
  buttons[0]!.click();
  expect(replace).not.toHaveBeenCalled();
  buttons[0]!.click();
  expect(replace).toHaveBeenCalledWith('https://neotvir.at/terminal');
  nav.setFinished(true);
  nav.finalButton().click();
  buttons[0]!.click();
  expect(replace).toHaveBeenCalledTimes(3);
  expect(confirm).toHaveBeenCalledTimes(2);
  nav.setFinished(false);
  buttons[0]!.click();
  expect(confirm).toHaveBeenCalledTimes(3);
});
