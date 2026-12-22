
/**
 * The parts of the text editor that need no page: drafts against the catalogue, the template
 * functions a preview needs, and the issue the edits go out as. Tested on their own.
 */

export type TextPath = readonly (string | number)[];
export type TextKind = 'text' | 'template' | 'code';

export interface TextEntry {
  /** Repository-relative file, e.g. src/content/download.ts. */
  readonly file: string;
  /** The top-level constant, function or class the text sits in, e.g. DOWNLOAD. */
  readonly exportName: string;
  /** Keys and indices from there down to the text; #n for the n-th text inside code. */
  readonly path: TextPath;
  readonly kind: TextKind;
  /** The words; a template shows its parameters as ${name}, code its pieces as ${1}, ${2}… */
  readonly value: string;
  /** A template's parameter names, or the source of each piece of code, in order. */
  readonly params?: readonly string[];
  /** True when the running game can be shown the edit at once: a text in a content constant. */
  readonly live: boolean;
  /** The comment written above it in the source, if any. */
  readonly note?: string;
  readonly line: number;
}

export interface TextEdit {
  readonly file: string;
  readonly exportName: string;
  readonly path: TextPath;
  readonly old: string;
  readonly new: string;
}

export function textKey(e: { file: string; exportName: string; path: TextPath }): string {
  return `${e.file}#${[e.exportName, ...e.path].join('.')}`;
}

export type Drafts = Record<string, TextEdit>;

interface Reconciled {
  /** Edits still waiting to go in. */
  readonly drafts: Drafts;
  /** Drafts whose words are in the game by now: they went in, and are dropped. */
  readonly landed: number;
  /** Drafts written against words the game no longer has: kept, and shown as such. */
  readonly stale: ReadonlySet<string>;
}

/** Holds the drafts against the texts the game has now. */
export function reconcile(drafts: Drafts, texts: readonly TextEntry[]): Reconciled {
  const byKey = new Map(texts.map((t) => [textKey(t), t]));
  const kept: Drafts = {};
  const stale = new Set<string>();
  let landed = 0;
  for (const [key, d] of Object.entries(drafts)) {
    const now = byKey.get(key);
    if (now && now.value === d.new) {
      landed++;
      continue;
    }
    kept[key] = d;
    if (!now || now.value !== d.old) stale.add(key);
  }
  return { drafts: kept, landed, stale };
}

/** A template text as the function the game calls: ${name} filled from the arguments in order. */
export function templateFn(text: string, params: readonly string[]): (...args: unknown[]) => string {
  return (...args) => text.replace(/\$\{(\w+)\}/g, (whole, name: string) => (params.includes(name) ? String(args[params.indexOf(name)]) : whole));
}

/** The words between the pieces of code, in order; undefined unless every ${n} is there once, in order. */
export function codePieces(text: string, count: number): string[] | undefined {
  const parts = text.split(/\$\{(\d+)\}/);
  if (parts.length !== count * 2 + 1) return undefined;
  for (let i = 1; i < parts.length; i += 2) if (parts[i] !== String((i + 1) / 2)) return undefined;
  const words = parts.filter((_, i) => i % 2 === 0);
  return words.some((w) => w.includes('${')) ? undefined : words;
}

/** What is wrong with an edited text for its kind, if anything (empty when it can be written). */
export function placeholderProblems(text: string, entry: { readonly kind: TextKind; readonly params?: readonly string[] }): string[] {
  const params = entry.params ?? [];
  const used = [...text.matchAll(/\$\{([^{}]*)\}/g)].map((m) => m[1] ?? '');
  if (entry.kind === 'code') {
    if (codePieces(text, params.length)) return [];
    const want = params.map((_, i) => `\${${i + 1}}`).join(', ');
    return [params.length ? `Kousky kódu musí zůstat, každý jednou a v tomhle pořadí: ${want}.` : 'Tady se nic doplnit nedá: ${…} sem nepatří.'];
  }
  if (entry.kind === 'template') {
    const out: string[] = [];
    const unknown = used.filter((u) => !params.includes(u));
    if (unknown.length) out.push(`${unknown.map((u) => `\${${u}}`).join(', ')} sem doplnit nejde, jen ${params.map((p) => `\${${p}}`).join(', ')}.`);
    const missing = params.filter((p) => !used.includes(p));
    if (missing.length) out.push(`Chybí ${missing.map((p) => `\${${p}}`).join(', ')}: to doplní hra sama a musí v textu zůstat.`);
    return out;
  }
  return used.length ? [`${used.map((u) => `\${${u}}`).join(', ')} sem doplnit nejde.`] : [];
}

/** What is wrong with an edited text, if anything: a placeholder it cannot keep, a broken marker. */
export function problemsOf(text: string, entry: { readonly kind: TextKind; readonly params?: readonly string[] }): string[] {
  const out = placeholderProblems(text, entry);
  // Gender markers: {m|f}, nothing else between braces, no brace left alone.
  const left = text.replace(/\$\{[^{}]*\}/g, '').replace(/\{[^{}|]*\|[^{}|]*\}/g, '');
  if (/[{}]/.test(left)) out.push('Závorka { } bez páru. Rod se píše {mužský|ženský}, třeba zachránil{|a}.');
  if (!text.trim()) out.push('Prázdný text.');
  return out;
}

const SCENE_NAMES: Readonly<Record<string, string>> = {
  mailbox: 'Schránka',
  desk: 'Stůl',
  welcome: 'Uvítání',
  fidgets: 'Hejblátka',
  rescue: 'Záchrana',
  shelter: 'Úkryt',
  paint: 'Obraz',
  flower: 'Kytka',
  dontclick: 'Nesahat',
  chest: 'Truhly',
  plea: 'Prosba',
  download: 'Stahování',
  prize: 'Certifikát',
  glass: 'Sklenička',
  crash: 'Modrá smrt',
  reveal: 'Odhalení',
};

const FILE_NAMES: Readonly<Record<string, string>> = {
  bug: 'Brouk',
  roles: 'Role a jména',
  window: 'Okno PALa',
  thread: 'Vlákno na telefonu',
  remember: 'Návrat hráče',
  anomalies: 'Divné maličkosti',
  console: 'Konzole',
  stuck: 'Když se hra pokazí',
  share: 'Sdílení výsledku',
  tricks: 'Triky v odhalení',
  keygen: 'Keygen v odhalení',
  nightmare: 'Noční záznam',
  intro: 'Schránka a stůl',
  'ui/nightmare': 'Noční záznam: obraz',
  'ui/minimize': 'Minimalizované okno',
  'ui/portfolio': 'Návrat do portfolia',
  'ui/journey': 'Cesta k výhře',
  'ui/trust-badges': 'Odznaky pod oknem',
  'core/device': 'Co hra ví o zařízení',
  'core/kindly': 'Zdvořilá fráze',
  main: 'Ladění a start',
};

function sceneName(id: string): string {
  return SCENE_NAMES[id] ?? id;
}

const baseName = (file: string): string => file.replace(/^.*\//, '').replace(/\.ts$/, '');
/** A file's short name: download for content, ui/nightmare for the rest. */
const shortName = (file: string): string => (/^src\/content\//.test(file) ? baseName(file) : file.replace(/^src\//, '').replace(/\.ts$/, ''));

/** The scene a file under src/scenes belongs to: scenes/plea.ts, plea-model.ts, scenes/shelter/…. */
function sceneOfFile(file: string): string | undefined {
  return /^src\/scenes\/([a-z]+)/.exec(file)?.[1];
}

export interface Group {
  readonly id: string;
  readonly label: string;
  /** The scene the group is about, for "show it in the game". */
  readonly scene?: string;
  readonly keys: readonly string[];
}

/** A file this many scenes import is shared, not any one scene's. */
const SHARED_FROM = 3;

/**
 * The editor's chapters: each scene in game order with the texts of its own content files, plus
 * the texts elsewhere that are filed under its name (the bug's lines for it, its nightmare
 * caption); then every shared file on its own.
 */
export function groupsOf(texts: readonly TextEntry[], usedBy: Readonly<Record<string, readonly string[]>>, sceneIds: readonly string[]): Group[] {
  const groups: Group[] = [];
  const placed = new Set<string>();
  for (const id of sceneIds) {
    const keys = texts
      .filter((t) => {
        if (sceneOfFile(t.file) === id) return true;
        if (!/^src\/content\//.test(t.file)) return false;
        const users = usedBy[t.file] ?? [];
        const own = users.includes(id) && users.length < SHARED_FROM;
        return own || t.path.includes(id) || baseName(t.file) === id;
      })
      .map((t) => textKey(t));
    keys.forEach((k) => placed.add(k));
    groups.push({ id: `scene:${id}`, label: sceneName(id), scene: id, keys });
  }
  const files = [...new Set(texts.map((t) => t.file))];
  for (const file of files) {
    const keys = texts.filter((t) => t.file === file).map((t) => textKey(t));
    if (keys.every((k) => placed.has(k))) continue;
    const name = shortName(file);
    const some = keys.some((k) => placed.has(k));
    groups.push({ id: `file:${file}`, label: `${FILE_NAMES[name] ?? name}${some ? ' (vše)' : ''}`, keys });
  }
  return groups;
}

const REPO = '7wolwerine/pal';
/** A new-issue link longer than this is cut by GitHub or the browser: the text goes via the clipboard. */
const URL_MAX = 7000;

const quote = (text: string): string =>
  text
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');

/** The issue the edits go out as: readable for people, and a JSON block for tools/apply-texts.ts. */
export function issueFor(edits: readonly TextEdit[], texts: readonly TextEntry[]): { title: string; body: string } {
  const byKey = new Map(texts.map((t) => [textKey(t), t]));
  const scenes = new Set<string>();
  const parts = edits.map((e) => {
    const t = byKey.get(textKey(e));
    const where = `\`${e.file}\` · \`${[e.exportName, ...e.path].join(' › ')}\`${t ? ` · ř. ${t.line}` : ''}`;
    const scene = sceneOfFile(e.file) ?? baseName(e.file);
    if (SCENE_NAMES[scene]) scenes.add(SCENE_NAMES[scene]);
    return `**${where}**\n\npřed:\n${quote(e.old)}\n\npo:\n${quote(e.new)}`;
  });
  const title = `Texty: ${edits.length} ${edits.length === 1 ? 'úprava' : edits.length < 5 ? 'úpravy' : 'úprav'}${scenes.size ? ` (${[...scenes].slice(0, 4).join(', ')}${scenes.size > 4 ? '…' : ''})` : ''}`;
  const data = JSON.stringify(
    edits.map((e) => ({ file: e.file, exportName: e.exportName, path: e.path, old: e.old, new: e.new })),
    null,
    1,
  );
  const body = [
    'Úpravy textů z editoru ve hře. Zapracovat: `node tools/apply-texts.ts <číslo issue>`.',
    '',
    parts.join('\n\n---\n\n'),
    '',
    '<details><summary>Data pro zapracování</summary>',
    '',
    '```json',
    data,
    '```',
    '',
    '</details>',
  ].join('\n');
  return { title, body };
}

/** The link that opens GitHub's new-issue form filled in; undefined when it would be too long. */
export function issueUrl(title: string, body: string): string | undefined {
  const url = `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  return url.length <= URL_MAX ? url : undefined;
}

/** The same form with only the title, for when the body goes via the clipboard. */
export function issueUrlShort(title: string, note: string): string {
  return `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(note)}`;
}
