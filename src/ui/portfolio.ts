import { h } from './dom.ts';

type Entry = 'card' | 'card-page' | 'terminal';
type Launch = { from: Entry; lang: 'cs' | 'en' };

function isLaunch(value: unknown): value is Launch {
  if (!value || typeof value !== 'object') return false;
  const { from, lang } = value as Partial<Launch>;
  return (from === 'card' || from === 'card-page' || from === 'terminal') && (lang === 'cs' || lang === 'en');
}

/** Navigation belongs to this history entry. A fresh visit to the clean URL is standalone. */
export function readLaunch(url: URL, history: Pick<History, 'state' | 'replaceState'>): Launch | undefined {
  if (url.protocol !== 'https:' || url.hostname !== 'pal.neotvir.at') return;
  const query = url.searchParams;
  if (!query.has('from')) {
    const saved: unknown = history.state?.portfolio;
    return isLaunch(saved) ? saved : undefined;
  }
  const launch = { from: query.get('from'), lang: query.get('lang') ?? 'cs' };
  if (!isLaunch(launch) || query.getAll('from').length !== 1 || query.getAll('lang').length > 1) return;
  query.delete('from');
  query.delete('lang');
  try {
    history.replaceState({ ...history.state, portfolio: launch }, '', url.href);
  } catch {
    // History may be unavailable in an embedded browser. Keep the current game's return action.
  }
  return launch;
}

export function destination({ from, lang }: Launch) {
  const en = lang === 'en';
  const terminal = from === 'terminal';
  const paths = {
    terminal: en ? '/en/terminal' : '/terminal',
    'card-page': en ? '/en/cards/cyber-lab-social' : '/karty/cyber-lab-social',
    card: (en ? '/en/cyber' : '/kyber') + '?card=cyber-lab-social',
  };
  return {
    href: 'https://neotvir.at' + paths[from],
    label: terminal ? (en ? 'Back to terminal' : 'Zpět do terminálu') : (en ? 'Back to card' : 'Zpět na kartu'),
    question: en ? 'Leave PAL? This game will not be saved.' : 'Opustit PALa? Rozehraná hra se neuloží.',
  };
}

export function attachReturn() {
  const launch = readLaunch(new URL(location.href), history);
  if (!launch) return;
  const { href, label, question } = destination(launch);
  let finished = false;
  const leave = () => {
    if (finished || window.confirm(question)) location.replace(href);
  };
  const shortcut = h('button', {
    class: 'mute portfolio-return',
    attrs: { type: 'button', title: label, 'aria-label': label, lang: launch.lang },
    text: '←',
    on: { click: leave },
  });
  document.body.append(shortcut);
  return {
    setFinished(value: boolean) { finished = value; },
    finalButton: () => h('button', {
      class: 'btn btn--quiet',
      attrs: { type: 'button', lang: launch.lang },
      text: label,
      on: { click: leave },
    }),
  };
}
