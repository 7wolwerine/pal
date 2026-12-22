import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIZE } from '../src/content/prize.ts';
import { toPlayer } from '../src/core/player.ts';
import { drawnSize } from '../src/ui/certificate.ts';

interface Mail {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly attachments: readonly { readonly content: Buffer }[];
}
const sent: Mail[] = [];
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: async (mail: Mail) => void sent.push(mail) }) } }));
process.env.SMTP_PASS = 'test';
const { POST } = await import('../api/certificate.ts');

const png = (width: number, height: number): string => {
  const bytes = Buffer.alloc(40);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return `data:image/png;base64,${bytes.toString('base64')}`;
};
let visitor = 0;
/** A request from a new visitor each time, so the rate limit stays out of the way. */
const send = (body: Record<string, unknown>, origin: string | null = 'https://pal.neotvir.at', from = `10.0.0.${++visitor}`): Promise<Response> =>
  POST(
    new Request('https://pal.neotvir.at/api/certificate', {
      method: 'POST',
      headers: { 'x-forwarded-for': from, ...(origin ? { origin } : {}) },
      body: JSON.stringify({ email: `hrac${visitor}@example.cz`, ...body }),
    }),
  );
const last = (): Mail => {
  const mail = sent.at(-1);
  if (!mail) throw new Error('nothing was sent');
  return mail;
};

describe('the letter with the certificate', () => {
  beforeEach(() => void (sent.length = 0));

  it('says what the game awards, in either gender, with the picture', async () => {
    for (const title of Object.values(PRIZE.titles)) {
      for (const feminine of [false, true]) {
        const said = toPlayer(title, feminine);
        const reply = await send({ name: 'Jana Nováková', title: said, score: (12345).toLocaleString('cs-CZ'), image: png(drawnSize.width, drawnSize.height) });
        expect(reply.status).toBe(200);
        expect(last().subject).toBe(`Tvůj certifikát od PALa: ${said}`);
        expect(last().text).toContain('Jana Nováková');
        expect(last().text).toMatch(/Výsledek: 12.345/);
        expect(last().attachments).toHaveLength(1);
      }
    }
  });

  it('carries nothing a stranger could put there', async () => {
    const evil = 'https://evil.example/login';
    const reply = await send({ name: `Vyhrál jsi evil.example/login ${evil}`, title: `Klikni: ${evil}`, score: evil, game: evil, image: png(800, 600) });
    expect(reply.status).toBe(200);
    const { subject, text, html, attachments } = last();
    for (const part of [subject, text, html]) {
      expect(part).not.toMatch(/evil\.example|\/login/);
      for (const [link] of part.matchAll(/https?:\/\/[^\s"<]+/g)) expect(link).toBe('https://pal.neotvir.at/');
    }
    expect(attachments).toHaveLength(0);
  });

  it('answers only the pages the game lives on', async () => {
    expect((await send({}, 'https://evil.example')).status).toBe(403);
    expect((await send({}, null)).status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  it('refuses a bad address and a fourth letter in ten minutes', async () => {
    expect((await send({ email: 'nope' })).status).toBe(400);
    for (let i = 0; i < 3; i++) expect((await send({}, undefined, '10.1.1.1')).status).toBe(200);
    expect((await send({}, undefined, '10.1.1.1')).status).toBe(429);
  });
});
