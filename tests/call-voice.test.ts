import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCallVoice, readMs } from '../src/ui/call-voice.ts';

class Utterance extends EventTarget {
  voice: unknown = null;
  lang = '';
  rate = 1;
  pitch = 1;
  volume = 1;
  readonly text: string;
  constructor(text: string) {
    super();
    this.text = text;
  }
}

/** A stand-in for the browser's speech: records what it was asked to say, ends lines on demand. */
function fakeSpeech(langs: string[], ends = true) {
  const spoken: string[] = [];
  let cancelled = 0;
  const synth = {
    getVoices: () => langs.map((lang) => ({ lang, name: lang })),
    speak(u: Utterance) {
      if (!u.text.trim()) return;
      spoken.push(u.text);
      if (ends) setTimeout(() => u.dispatchEvent(new Event('end')), 10);
    },
    cancel() {
      cancelled++;
    },
    addEventListener() {},
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  return { spoken, cancelled: () => cancelled };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the voice on the support line', () => {
  it('speaks a line in a Czech voice and waits for it to end', async () => {
    const s = fakeSpeech(['en-US', 'cs-CZ']);
    const voice = createCallVoice(() => false);
    voice.unlock();
    await voice.say('Dobryj děň!');
    expect(s.spoken).toEqual(['Dobryj děň!']);
  });

  it('stays quiet without a Czech voice, without speech at all, or with the game muted', async () => {
    const en = fakeSpeech(['en-US', 'ru-RU']);
    await createCallVoice(() => false).say('Dobryj děň!');
    expect(en.spoken).toEqual([]);

    const muted = fakeSpeech(['cs-CZ']);
    await createCallVoice(() => true).say('Dobryj děň!');
    expect(muted.spoken).toEqual([]);

    vi.unstubAllGlobals();
    vi.stubGlobal('speechSynthesis', undefined);
    await expect(createCallVoice(() => false).say('Dobryj děň!')).resolves.toBeUndefined();
  });

  it('can be muted mid-call and heard again', async () => {
    const s = fakeSpeech(['cs_CZ']);
    const voice = createCallVoice(() => false);
    voice.setMuted(true);
    expect(s.cancelled()).toBe(1);
    await voice.say('Raz');
    voice.setMuted(false);
    await voice.say('Dva');
    expect(s.spoken).toEqual(['Dva']);
    voice.stop();
    await voice.say('Tři');
    expect(s.spoken).toEqual(['Dva']);
  });

  it('never holds the call up when the engine does not say it has finished', async () => {
    vi.useFakeTimers();
    fakeSpeech(['cs-CZ'], false);
    let done = false;
    void createCallVoice(() => false)
      .say('Ja vsjo opravím.')
      .then(() => (done = true));
    await vi.advanceTimersByTimeAsync(readMs('Ja vsjo opravím.') * 2 + 2100);
    expect(done).toBe(true);
  });

  it('leaves each line on screen long enough to read', () => {
    expect(readMs('Dobryj děň!')).toBeGreaterThan(1500);
    expect(readMs('x'.repeat(100))).toBeGreaterThan(5000);
  });
});
