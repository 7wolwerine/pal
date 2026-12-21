import { sleep } from './dom.ts';

/**
 * The voice of the "support" on the line, spoken by the browser's own speech synthesis.
 *
 * Only a Czech voice is used: the accent is in the spelling, and a voice of another language
 * reading it would be gibberish rather than an accent. Where there is no Czech voice (or no speech
 * synthesis at all, or the player muted the game), nothing is spoken and the subtitles carry it
 * alone. Nothing here ever throws or waits for long: speech engines differ a lot between devices,
 * so every wait has a ceiling.
 */
export interface CallVoice {
  /** Call from the click that starts the call: some browsers (iOS) only speak after a gesture. */
  unlock(): void;
  /** Speaks the line; resolves when it is over, or at once when there is no voice or it is muted. */
  say(text: string): Promise<void>;
  /** Silences the voice; `false` lets the next line be heard again. */
  setMuted(muted: boolean): void;
  /** Stops for good (the call is over or the scene left). */
  stop(): void;
}

/** How long a line stays readable; the voice never makes it shorter. */
export function readMs(text: string): number {
  return 1200 + text.length * 40;
}

const VOICES_WAIT_MS = 1500;

export function createCallVoice(silent: () => boolean): CallVoice {
  const synth = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis;
  let muted = false;
  let stopped = false;
  let voice: SpeechSynthesisVoice | null | undefined;

  const czech = (): SpeechSynthesisVoice | null => synth?.getVoices().find((v) => v.lang.toLowerCase().replace('_', '-').startsWith('cs')) ?? null;

  /** The voices list is often empty until the browser has loaded it; wait for it, but not long. */
  async function pick(): Promise<SpeechSynthesisVoice | null> {
    if (voice !== undefined) return voice;
    if (!synth) return (voice = null);
    const now = czech();
    if (now || synth.getVoices().length > 0) return (voice = now);
    await Promise.race([new Promise<void>((resolve) => synth.addEventListener('voiceschanged', () => resolve(), { once: true })), sleep(VOICES_WAIT_MS)]);
    return (voice = czech());
  }

  return {
    unlock() {
      if (!synth) return;
      try {
        const nothing = new SpeechSynthesisUtterance(' ');
        nothing.volume = 0;
        synth.speak(nothing);
      } catch {
        // No speech here: the subtitles are enough.
      }
      void pick();
    },
    async say(text) {
      if (!synth || stopped || muted || silent()) return;
      const v = await pick();
      if (!v || stopped || muted || silent()) return;
      await new Promise<void>((resolve) => {
        let over = false;
        const end = (): void => {
          if (over) return;
          over = true;
          resolve();
        };
        try {
          const line = new SpeechSynthesisUtterance(text);
          line.voice = v;
          line.lang = v.lang;
          line.rate = 0.95;
          line.pitch = 0.75;
          line.addEventListener('end', end);
          line.addEventListener('error', end);
          synth.speak(line);
        } catch {
          end();
        }
        // An engine that never says it has finished must not hold the call up.
        void sleep(readMs(text) * 2 + 2000).then(end);
      });
    },
    setMuted(on) {
      muted = on;
      if (on) synth?.cancel();
    },
    stop() {
      stopped = true;
      synth?.cancel();
    },
  };
}
