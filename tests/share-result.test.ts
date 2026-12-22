import { afterEach, expect, it, vi } from 'vitest';
import { shareResult } from '../src/ui/share-result.ts';

afterEach(() => vi.unstubAllGlobals());

it('shares only after a click and retries the same score with the same ID', async () => {
  let press: (() => Promise<void>) | undefined;
  const post = vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', post);
  vi.stubGlobal('document', {
    createElement: () => ({
      setAttribute() {},
      append() {},
      addEventListener(type: string, handler: () => Promise<void>) {
        if (type === 'click') press = handler;
      },
    }),
  });
  shareResult(750, 203);
  expect(post).not.toHaveBeenCalled();
  expect(press).toBeDefined();
  await press!();
  await press!();
  expect(post).toHaveBeenCalledTimes(2);
  const [url, options] = post.mock.calls[0]!;
  expect(url).toBe('https://neotvir.at/api/stopa');
  expect(JSON.parse(options.body)).toEqual({ op: 'pal', events: [{ kind: 'result', id: expect.any(String), score: 750, seconds: 203 }] });
  expect(post.mock.calls[1]![1].body).toBe(options.body);
});
