import { describe, expect, it } from 'vitest';
import { isOurs } from '../src/ui/stuck.ts';

describe('which errors offer the player a way out', () => {
  it('counts the errors the game throws', () => {
    expect(isOurs(new TypeError('x is undefined'))).toBe(true);
  });

  it('ignores what the browser declines, what extensions throw and what is not an error', () => {
    expect(isOurs(new DOMException('no sound yet', 'NotAllowedError'))).toBe(false);
    const foreign = new Error('theirs');
    foreign.stack = 'Error: theirs\n    at chrome-extension://abc/content.js:1:1';
    expect(isOurs(foreign)).toBe(false);
    expect(isOurs('a string')).toBe(false);
    expect(isOurs(null)).toBe(false);
  });
});
