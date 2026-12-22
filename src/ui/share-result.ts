import { SHARE, SHARE_URL } from '../content/share.ts';
import { h } from './dom.ts';

/**
 * Offers to add the result to the player's trail on neotvir.at: one press, one request, two
 * numbers. Never pass the witness or the player's profile here.
 */
export function shareResult(score: number, seconds: number): HTMLElement {
  const panel = h('section', { class: 'reveal__calm' });
  if (!globalThis.crypto?.randomUUID) return panel;
  const result = { id: crypto.randomUUID(), kind: 'result', score, seconds: Math.round(seconds) };
  const button = h('button', { class: 'btn btn--quiet', text: SHARE.button, attrs: { type: 'button' } });
  const status = h('p', { attrs: { role: 'status' } });
  panel.append(h('h2', { text: SHARE.title }), h('p', { text: SHARE.offer(result.score, result.seconds) }), button, status);

  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = SHARE.sending;
    const outcome = await send(result);
    status.textContent = SHARE[outcome];
    button.disabled = outcome === 'sent';
  });
  return panel;
}

async function send(result: object): Promise<'sent' | 'off' | 'unsure'> {
  try {
    const response = await fetch(SHARE_URL, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'pal', events: [result] }),
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return 'sent';
    if (response.status === 410) return 'off';
  } catch {
    // An interrupted answer may still have reached the server, so this does not claim it failed.
  }
  return 'unsure';
}
