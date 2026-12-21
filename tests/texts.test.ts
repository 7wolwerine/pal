import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyEdits, editsFromIssue, textKey, textsOf } from '../tools/texts.ts';
import { groupsOf, issueFor, issueUrl, problemsOf, reconcile, templateFn } from '../src/editor/model.ts';
import { DOWNLOAD } from '../src/content/download.ts';
import { SCENES } from '../src/scenes/order.ts';
import { gameSources } from '../vite.config.ts';

const FILE = 'src/content/download.ts';
const code = readFileSync(FILE, 'utf8');
const all = gameSources('src').flatMap((f) => textsOf(`src/${f}`, readFileSync(`src/${f}`, 'utf8')));
const find = (path: (string | number)[]) => textsOf(FILE, code).find((t) => t.exportName === 'DOWNLOAD' && t.path.join('.') === path.join('.'));

describe('the texts, read from the source', () => {
  it('finds plain texts, texts in lists and texts with values filled in', () => {
    expect(find(['palRan'])?.value).toBe(DOWNLOAD.palRan);
    expect(find(['uac', 'coax', 1])?.value).toBe(DOWNLOAD.uac.coax[1]);
    const intro = find(['palIntro']);
    expect(intro).toMatchObject({ kind: 'template', params: ['points'] });
    expect(intro?.value).toBe('Za těch ${points} bodů máš odměnu: PAL Pro! Budu s Tebou i offline.');
    expect(find(['palRan'])?.note).toBeUndefined();
    expect(find(['unguardedStep'])?.note).toMatch(/protection was switched off/);
  });

  it('reads every source file, with one key per text, and agrees with what the game holds', async () => {
    expect(all.length).toBeGreaterThan(1300);
    const keys = all.map((t) => textKey(t));
    expect(new Set(keys).size).toBe(keys.length);
    // The reveal is in the editor too, not only the content files.
    expect(all.some((t) => t.file === 'src/scenes/reveal-model.ts' && t.value.startsWith('Vypnul{|a} jsi ochranu počítače'))).toBe(true);
    // Each text the editor can show live is exactly what the running module has at that path.
    for (const t of all.filter((x) => x.live && x.kind === 'text' && x.path.length > 0)) {
      const mod = (await import(/* @vite-ignore */ `../${t.file}`)) as Record<string, unknown>;
      let v: unknown = mod[t.exportName];
      for (const step of t.path) v = (v as Record<string | number, unknown>)[step];
      expect(v, textKey(t)).toBe(t.value);
    }
  });

  it('leaves out what is not words: moods, ids, comparisons, file names, addresses', () => {
    expect(all.some((t) => t.path.at(-1) === 'mood')).toBe(false);
    expect(all.some((t) => /^https?:/.test(t.value))).toBe(false);
    expect(all.some((t) => t.path.includes('plan'))).toBe(false);
    expect(all.some((t) => t.value === 'NFD' || t.value === 'walked-away' || t.value === 'LOVE YOU' && t.file.includes('content'))).toBe(false);
    const sample = `export function f(e) { if (e.kind === 'Zachránce') return 'Zachránil{|a} jsi mě.'; return el.querySelector('.a b'); }`;
    expect(textsOf('src/ui/x.ts', sample).map((t) => [t.path.join('.'), t.value])).toEqual([['#1', 'Zachránil{|a} jsi mě.']]);
  });

  it('numbers the texts inside code so that an edit cannot renumber the ones after it', () => {
    const before = "export function f(n) { const a = 'Ahoj, světe.'; const b = `${n} otázek.`; return 'Konec hry.'; }";
    const after = "export function f(n) { const a = 'x'; const b = `${n} otázek.`; return 'Konec hry.'; }";
    const keys = (code: string) => Object.fromEntries(textsOf('src/ui/x.ts', code).map((t) => [t.value, t.path.join('.')]));
    expect(keys(before)).toEqual({ 'Ahoj, světe.': '#1', '${1} otázek.': '#2', 'Konec hry.': '#3' });
    expect(keys(after)).toEqual({ '${1} otázek.': '#2', 'Konec hry.': '#3' });
  });
});

describe('an edit, written back', () => {
  const edit = (path: (string | number)[], next: string) => {
    const t = find(path);
    if (!t) throw new Error(path.join('.'));
    return { file: FILE, exportName: 'DOWNLOAD', path, old: t.value, new: next };
  };

  it('changes only the words, in the same quotes, and reads back as written', () => {
    const tricky = 'Tak ' + "'tohle'" + ' je \\ zpětné lomítko,\nnový řádek, `backtick` a $ i {.';
    const r = applyEdits(FILE, code, [edit(['palRan'], tricky), edit(['uac', 'coax', 1], 'Jiná prosba.'), edit(['palIntro'], 'Máš ${points} bodů a {kamaráda|kamarádku}!')]);
    expect(r.problems).toEqual([]);
    expect(r.applied).toBe(3);
    const back = textsOf(FILE, r.code);
    const at = (p: string) => back.find((t) => t.path.join('.') === p);
    expect(at('palRan')?.value).toBe(tricky);
    expect(at('uac.coax.1')?.value).toBe('Jiná prosba.');
    expect(at('palIntro')).toMatchObject({ kind: 'template', value: 'Máš ${points} bodů a {kamaráda|kamarádku}!' });
    // Nothing else moved: the rest of the file is what it was.
    expect(r.code.replace(/palRan: [^\n]*/, '').replace(/'Jiná prosba\.'/, '').replace(/palIntro: [^\n]*/, '')).toBe(
      code.replace(/palRan: [^\n]*/, '').replace(/'Neznámý vydavatel jsem přece já\. Ty mě neznáš\? Ano, prosím\.'/, '').replace(/palIntro: [^\n]*/, ''),
    );
    expect(r.code).toContain("palRan: 'Tak \\'tohle\\' je \\\\ zpětné lomítko,\\nnový řádek, `backtick` a $ i {.',");
  });

  it('refuses a template that loses its value or asks for one it does not have', () => {
    const gone = applyEdits(FILE, code, [edit(['palIntro'], 'Bez čísla.')]);
    expect(gone.applied).toBe(0);
    expect(gone.problems[0]).toMatch(/Chybí \$\{points\}/);
    const bad = applyEdits(FILE, code, [edit(['palIntro'], 'Máš ${points} a ${body}.')]);
    expect(bad.applied).toBe(0);
    expect(bad.problems[0]).toMatch(/\$\{body\} sem doplnit nejde/);
    const text = applyEdits(FILE, code, [edit(['palRan'], 'Máš ${points}.')]);
    expect(text.applied).toBe(0);
  });

  it('writes the words of a template inside code, and a text inside its code, without touching the code', () => {
    const src = 'src/scenes/reveal-model.ts';
    const rcode = readFileSync(src, 'utf8');
    const texts = textsOf(src, rcode);
    const outer = texts.find((t) => t.kind === 'code' && t.value === '${1} za Tebe. ${2}.');
    const inner = texts.find((t) => t.value === 'Přepsal{|a} jsi to po mně');
    if (!outer || !inner) throw new Error('missing');
    expect(outer.params?.[1]).toMatch(/^kept > 0 \?/);
    const r = applyEdits(src, rcode, [
      { file: src, exportName: outer.exportName, path: outer.path, old: outer.value, new: 'Za Tebe: ${1}. A ještě ${2}!' },
      { file: src, exportName: inner.exportName, path: inner.path, old: inner.value, new: 'Všechno jsi přepsal{|a}' },
    ]);
    expect(r.problems).toEqual([]);
    expect(r.code).toContain("return `Za Tebe: ${many}. A ještě ${kept > 0 ? `${kept}× jsi to nechal{|a} být` : 'Všechno jsi přepsal{|a}'}!`;");
    const moved = applyEdits(src, rcode, [{ file: src, exportName: outer.exportName, path: outer.path, old: outer.value, new: '${2} a ${1}' }]);
    expect(moved.problems[0]).toMatch(/každý jednou a v tomhle pořadí/);
  });

  it('writes every text of the game at once, and each reads back exactly', () => {
    for (const f of gameSources('src')) {
      const file = `src/${f}`;
      const src = readFileSync(file, 'utf8');
      const texts = textsOf(file, src);
      const next = (v: string) => `${v} ✓ 'a' "b" \`c\` \\ $`;
      const r = applyEdits(file, src, texts.map((t) => ({ file, exportName: t.exportName, path: t.path, old: t.value, new: next(t.value) })));
      expect(r.problems, file).toEqual([]);
      expect(r.applied, file).toBe(texts.length);
      const back = new Map(textsOf(file, r.code).map((t) => [textKey(t), t.value]));
      for (const t of texts) expect(back.get(textKey(t)), textKey(t)).toBe(next(t.value));
    }
  });

  it('applied twice, changes nothing the second time and reports nothing', () => {
    const once = applyEdits(FILE, code, [edit(['palRan'], 'Nové.')]);
    const twice = applyEdits(FILE, once.code, [edit(['palRan'], 'Nové.')]);
    expect(twice).toEqual({ code: once.code, applied: 0, already: 1, problems: [] });
  });

  it('never writes over words that changed in the meantime', () => {
    const r = applyEdits(FILE, code, [{ ...edit(['palRan'], 'Nové.'), old: 'Něco, co tam už není.' }]);
    expect(r.applied).toBe(0);
    expect(r.code).toBe(code);
    expect(r.problems[0]).toMatch(/mezitím jiný text/);
  });
});

describe('the editor', () => {
  it('drops drafts that are in the game by now and marks the ones written against old words', () => {
    const palRan = find(['palRan']);
    const run = find(['run']);
    if (!palRan || !run) throw new Error('missing');
    const r = reconcile(
      {
        [textKey(palRan)]: { file: FILE, exportName: 'DOWNLOAD', path: ['palRan'], old: 'staré', new: palRan.value },
        [textKey(run)]: { file: FILE, exportName: 'DOWNLOAD', path: ['run'], old: 'něco jiného', new: 'Pustit' },
        'src/content/download.ts#DOWNLOAD.gone': { file: FILE, exportName: 'DOWNLOAD', path: ['gone'], old: 'x', new: 'y' },
      },
      all,
    );
    expect(r.landed).toBe(1);
    expect(Object.keys(r.drafts)).toEqual([textKey(run), 'src/content/download.ts#DOWNLOAD.gone']);
    expect([...r.stale]).toEqual([textKey(run), 'src/content/download.ts#DOWNLOAD.gone']);
  });

  it('previews a template the way the game calls it', () => {
    expect(templateFn('Máš ${points} bodů, ${name}.', ['points', 'name'])('1 242', 'Jano')).toBe('Máš 1 242 bodů, Jano.');
    expect(templateFn('Máš ${x}.', ['points'])('5')).toBe('Máš ${x}.');
  });

  it('says what is wrong with a text before it goes anywhere', () => {
    expect(problemsOf('Zachránil{|a} jsi mě.', { kind: 'text' })).toEqual([]);
    expect(problemsOf('Zachránil{|a jsi mě.', { kind: 'text' })[0]).toMatch(/Závorka/);
    expect(problemsOf('Máš ${points}.', { kind: 'text' })[0]).toMatch(/doplnit nejde/);
    expect(problemsOf('Máš ${points}.', { kind: 'template', params: ['points'] })).toEqual([]);
    expect(problemsOf('Máš ${body}.', { kind: 'template', params: ['points'] })[0]).toMatch(/jen \$\{points\}/);
    expect(problemsOf('  ', { kind: 'text' })[0]).toMatch(/Prázdný/);
  });

  it('files every text somewhere, and every scene in the game under its own name', () => {
    const usedBy = { 'src/content/download.ts': ['download'], 'src/content/bug.ts': ['flower', 'chest', 'download', 'plea'] };
    const groups = groupsOf(all, usedBy, SCENES.map((s) => s.id));
    const placed = new Set(groups.flatMap((g) => g.keys));
    for (const t of all) expect(placed.has(textKey(t)), textKey(t)).toBe(true);
    const download = groups.find((g) => g.scene === 'download');
    expect(download?.label).toBe('Stahování');
    // Its own file, and the bug's lines for it, but not the bug's lines for other scenes.
    expect(download?.keys).toContain(textKey({ file: FILE, exportName: 'DOWNLOAD', path: ['palRan'] }));
    expect(download?.keys.some((k) => k.startsWith('src/content/bug.ts#') && k.includes('.download'))).toBe(true);
    expect(download?.keys.some((k) => k.includes('BUG_SCENE.chest'))).toBe(false);
    for (const s of SCENES) expect(groups.find((g) => g.scene === s.id)?.label, s.id).not.toBe(s.id);
  });

  it('sends an issue that tools/apply-texts.ts reads back exactly', () => {
    const edits = [
      { file: FILE, exportName: 'DOWNLOAD', path: ['uac', 'coax', 1], old: DOWNLOAD.uac.coax[1] ?? '', new: 'Řádek s "uvozovkami"\na ```třemi``` zpětnými.' },
      { file: FILE, exportName: 'DOWNLOAD', path: ['palRan'], old: DOWNLOAD.palRan, new: 'Hotovo{|a}!' },
    ];
    const { title, body } = issueFor(edits, all);
    expect(title).toBe('Texty: 2 úpravy (Stahování)');
    expect(editsFromIssue(body)).toEqual(edits);
    expect(issueUrl(title, body)).toMatch(/^https:\/\/github\.com\/7wolwerine\/pal\/issues\/new\?title=/);
    expect(issueUrl(title, body + 'x'.repeat(8000))).toBeUndefined();
  });

  it('refuses issue data aimed anywhere but the game texts', () => {
    for (const file of ['src/editor/index.ts', '../etc/passwd.ts', 'vite.config.ts', 'src/../x.ts']) {
      const body = `\`\`\`json\n[{"file":"${file}","exportName":"X","path":[],"old":"a","new":"b"}]\n\`\`\``;
      expect(() => editsFromIssue(body), file).toThrow(/mimo texty hry/);
    }
  });
});
