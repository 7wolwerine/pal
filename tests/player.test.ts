import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasMarker, toPlayer } from '../src/core/player.ts';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('toPlayer', () => {
  it('reads a suffix and whole alternatives in either gender', () => {
    const text = 'Přepsal{|a} jsi to {sám|sama}. Jsi neuvěřiteln{ý|á}!';
    expect(toPlayer(text, false)).toBe('Přepsal jsi to sám. Jsi neuvěřitelný!');
    expect(toPlayer(text, true)).toBe('Přepsala jsi to sama. Jsi neuvěřitelná!');
  });

  it('leaves a text without markers alone', () => {
    expect(toPlayer('a | b {c}', true)).toBe('a | b {c}');
  });

  it('every marker in the game resolves cleanly in both genders', () => {
    for (const path of files('src')) {
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(/\{[^{}\n]*\|[^{}\n]*\}/g)) {
        const mark = match[0];
        // Code (a template's ${…}, a type union in braces) is not a text: texts have no spaces around the bar.
        if (source[(match.index ?? 0) - 1] === '$' || /\s\|\s/.test(mark)) continue;
        for (const feminine of [false, true]) expect(hasMarker(toPlayer(mark, feminine)), `${path}: ${mark}`).toBe(false);
        expect(mark, `${path}: ${mark} has more than two forms`).toMatch(/^\{[^|]*\|[^|]*\}$/);
      }
    }
  });
});
