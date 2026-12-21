// The game's texts as data: every string in src/content/*.ts, found by parsing the source, and the
// way back: an edit made in the in-game text editor written into the very literal it came from.
//
// Shared by the Vite plugin that gives the editor its catalogue (virtual:pal-texts), by
// tools/apply-texts.ts that writes the edits from a GitHub issue into the files, and by the tests.
// The parser is Vite's own (parseAst), so this needs nothing the project does not already have.
import { parseAst } from 'vite';
import { textKey } from '../src/editor/model.ts';

export type TextPath = readonly (string | number)[];

export interface TextEntry {
  /** Repository-relative file, e.g. src/content/download.ts. */
  readonly file: string;
  /** The exported constant the text sits in, e.g. DOWNLOAD. */
  readonly exportName: string;
  /** Keys and indices from the constant down to the text; empty for a constant that is a text itself. */
  readonly path: TextPath;
  /** `template`: a function of its arguments; the value shows them as ${name}. */
  readonly kind: 'text' | 'template';
  readonly value: string;
  /** A template's parameters, in order. */
  readonly params?: readonly string[];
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

/** One key for one text, the same in the editor, in its drafts and in the issue it sends. */
export { textKey };

/** Strings under these keys are names the code matches on (a mood, an id), not words anyone reads. */
const NOT_TEXT_KEYS: ReadonlySet<string> = new Set(['mood', 'id', 'kind', 'look', 'icon', 'key', 'file', 'src', 'href', 'url', 'class', 'sprite', 'tone', 'track', 'theme', 'path', 'need', 'role', 'field', 'trick', 'scene', 'pick', 'by', 'how']);

/** Values that are not words either: addresses, file names, codes. */
function looksLikeText(value: string): boolean {
  if (!/\p{L}/u.test(value)) return false;
  if (/^https?:\/\//.test(value) || /^[\w./-]+\.(png|webp|svg|aac|mp3|js|css|html)$/.test(value)) return false;
  return true;
}

// ---- the AST, as far as it is needed ----

interface Node {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly [key: string]: unknown;
}

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

/** `x as const`, `x satisfies T`, `(x)`: the value inside. */
function unwrap(node: Node): Node {
  let n = node;
  while (n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression' || n.type === 'TSTypeAssertion' || n.type === 'ParenthesizedExpression' || n.type === 'TSNonNullExpression') {
    const inner = n.expression;
    if (!isNode(inner)) break;
    n = inner;
  }
  return n;
}

function stringOf(node: Node): string | undefined {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && Array.isArray(node.expressions) && node.expressions.length === 0) {
    const q = (node.quasis as Node[])[0];
    const cooked = (q?.value as { cooked?: string } | undefined)?.cooked;
    return typeof cooked === 'string' ? cooked : undefined;
  }
  return undefined;
}

interface Template {
  readonly value: string;
  readonly params: readonly string[];
  /** The node to replace when the text changes: the arrow's body. */
  readonly body: Node;
}

/** `(a, b) => \`… ${a} …\`` or `() => '…'`, with nothing but its own parameters inside. */
function templateOf(node: Node): Template | undefined {
  if (node.type !== 'ArrowFunctionExpression') return undefined;
  const params: string[] = [];
  for (const p of node.params as Node[]) {
    if (p.type !== 'Identifier' || typeof p.name !== 'string') return undefined;
    params.push(p.name);
  }
  const body = node.body;
  if (!isNode(body)) return undefined;
  const plain = stringOf(body);
  if (plain !== undefined) return plain.includes('${') ? undefined : { value: plain, params, body };
  if (body.type !== 'TemplateLiteral') return undefined;
  const quasis = body.quasis as Node[];
  const exprs = body.expressions as Node[];
  let value = '';
  for (let i = 0; i < quasis.length; i++) {
    const cooked = (quasis[i]?.value as { cooked?: string } | undefined)?.cooked;
    // A literal "${" in the words would read as a placeholder: leave such a text to the code.
    if (typeof cooked !== 'string' || cooked.includes('${')) return undefined;
    value += cooked;
    const e = exprs[i];
    if (e) {
      if (e.type !== 'Identifier' || typeof e.name !== 'string' || !params.includes(e.name)) return undefined;
      value += `\${${e.name}}`;
    }
  }
  return { value, params, body };
}

/** The doc comment right above a node: the last comment between the previous token and it. */
function noteBefore(code: string, from: number, at: number): string | undefined {
  const gap = code.slice(from, at);
  const block = [...gap.matchAll(/\/\*\*?([\s\S]*?)\*\//g)].pop();
  const lines = [...gap.matchAll(/^[ \t]*\/\/(.*)$/gm)];
  const after = (index: number): boolean => /^[\s,]*$/.test(gap.slice(index));
  let text: string | undefined;
  if (block && after((block.index ?? 0) + block[0].length)) text = block[1];
  else if (lines.length > 0) {
    // A run of // lines that ends right above the node.
    const run: string[] = [];
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = lines[i];
      if (!m) break;
      const end = (m.index ?? 0) + m[0].length;
      const next = i === lines.length - 1 ? gap.length : (lines[i + 1]?.index ?? gap.length);
      if (!/^\s*$/.test(gap.slice(end, next))) break;
      run.unshift(m[1] ?? '');
    }
    if (run.length > 0) text = run.join('\n');
  }
  const cleaned = text
    ?.split('\n')
    .map((l) => l.replace(/^\s*\*?\s?/, '').trimEnd())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || undefined;
}

interface Found {
  readonly entry: TextEntry;
  /** The source range that holds the text, and how it is written there. */
  readonly node: Node;
  readonly template?: Template;
}

function lineAt(code: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset; i++) if (code.charCodeAt(i) === 10) line++;
  return line;
}

function walk(file: string, code: string): Found[] {
  const ast = parseAst(code, { lang: 'ts' }) as unknown as Node;
  const found: Found[] = [];
  const visit = (node: Node, exportName: string, path: (string | number)[], note: string | undefined, key: string | undefined): void => {
    const n = unwrap(node);
    if (key !== undefined && NOT_TEXT_KEYS.has(key)) return;
    const plain = stringOf(n);
    if (plain !== undefined) {
      if (looksLikeText(plain)) found.push({ entry: { file, exportName, path, kind: 'text', value: plain, note, line: lineAt(code, n.start) }, node: n });
      return;
    }
    const template = templateOf(n);
    if (template) {
      if (looksLikeText(template.value)) {
        found.push({ entry: { file, exportName, path, kind: 'template', value: template.value, params: template.params, note, line: lineAt(code, n.start) }, node: n, template });
      }
      return;
    }
    if (n.type === 'ObjectExpression') {
      let prev = n.start + 1;
      for (const p of n.properties as Node[]) {
        if (p.type === 'Property' && isNode(p.value) && isNode(p.key)) {
          const k = p.key.type === 'Identifier' && !p.computed ? p.key.name : p.key.type === 'Literal' ? p.key.value : undefined;
          // The comment over a whole constant describes the file, not each of its texts.
          const inherited = path.length === 0 ? undefined : note;
          if (typeof k === 'string' || typeof k === 'number') visit(p.value, exportName, [...path, k], noteBefore(code, prev, p.start) ?? inherited, String(k));
        }
        prev = p.end;
      }
      return;
    }
    if (n.type === 'ArrayExpression') {
      let prev = n.start + 1;
      (n.elements as (Node | null)[]).forEach((el, i) => {
        if (el && el.type !== 'SpreadElement') {
          visit(el, exportName, [...path, i], noteBefore(code, prev, el.start) ?? note, key);
          prev = el.end;
        }
      });
    }
  };
  let prev = 0;
  for (const stmt of ast.body as Node[]) {
    const decl = stmt.type === 'ExportNamedDeclaration' && isNode(stmt.declaration) ? stmt.declaration : undefined;
    if (decl?.type === 'VariableDeclaration' && decl.kind === 'const') {
      for (const d of decl.declarations as Node[]) {
        const id = d.id as Node;
        if (id.type === 'Identifier' && typeof id.name === 'string' && isNode(d.init)) visit(d.init, id.name, [], noteBefore(code, prev, stmt.start), undefined);
      }
    }
    prev = stmt.end;
  }
  return found;
}

/** Every text in one source file, in the order they are written. */
export function textsOf(file: string, code: string): TextEntry[] {
  return walk(file, code).map((f) => f.entry);
}

// ---- writing an edit back ----

function escapeFor(text: string, quote: string): string {
  let out = '';
  for (const ch of text) {
    if (ch === '\\') out += '\\\\';
    else if (ch === quote) out += `\\${quote}`;
    else if (ch === '\n') out += quote === '`' ? '\n' : '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (ch === '\u2028') out += '\\u2028';
    else if (ch === '\u2029') out += '\\u2029';
    else out += ch;
  }
  return out;
}

/** The literal to write: in the same quotes as before, so a diff shows only the words. */
function literal(text: string, quote: string): string {
  if (quote === '`') return `\`${escapeFor(text, '`').replaceAll('${', '\\${')}\``;
  return `${quote}${escapeFor(text, quote)}${quote}`;
}

/** A template's new body: its ${name} placeholders back as expressions, the rest as words. */
function templateSource(text: string, params: readonly string[], quote: string): string {
  const parts = text.split(/\$\{(\w+)\}/);
  if (parts.length === 1) return literal(text, quote === '`' ? "'" : quote);
  let out = '`';
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      if (!params.includes(part)) throw new Error(`neznámý zástupný text \${${part}}`);
      out += `\${${part}}`;
    } else out += escapeFor(part, '`').replaceAll('${', '\\${');
  });
  return `${out}\``;
}

/** Placeholders a template's text may use, and the ones the edited text uses that it may not. */
export function unknownPlaceholders(text: string, params: readonly string[]): string[] {
  return [...text.matchAll(/\$\{(\w*)\}/g)].map((m) => m[1] ?? '').filter((name) => !params.includes(name));
}

/**
 * Writes the edits for one file into its source. Each edit names the text it changes and the
 * words it expects to find there; when the file says something else by now, that edit is left
 * out and reported, never guessed at. Everything outside the changed literals stays byte for byte.
 */
export function applyEdits(file: string, code: string, edits: readonly TextEdit[]): { code: string; applied: number; problems: string[] } {
  const found = new Map(walk(file, code).map((f) => [textKey(f.entry), f]));
  const problems: string[] = [];
  const changes: { start: number; end: number; text: string }[] = [];
  const latest = new Map<string, TextEdit>();
  for (const e of edits) if (e.file === file) latest.set(textKey(e), e);
  for (const [key, e] of latest) {
    const f = found.get(key);
    if (!f) {
      problems.push(`${key}: text v souboru není`);
      continue;
    }
    // Already in: an issue applied twice changes nothing and is no problem.
    if (f.entry.value === e.new) continue;
    if (f.entry.value !== e.old) {
      problems.push(`${key}: v souboru je mezitím jiný text („${f.entry.value}“), úprava čekala „${e.old}“`);
      continue;
    }
    if (e.new === e.old) continue;
    try {
      if (f.template) {
        const quote = code[f.template.body.start] ?? "'";
        changes.push({ start: f.template.body.start, end: f.template.body.end, text: templateSource(e.new, f.template.params, quote) });
      } else {
        const quote = code[f.node.start] ?? "'";
        changes.push({ start: f.node.start, end: f.node.end, text: literal(e.new, quote === '`' || quote === '"' ? quote : "'") });
      }
    } catch (error) {
      problems.push(`${key}: ${(error as Error).message}`);
    }
  }
  let out = code;
  for (const c of changes.sort((a, b) => b.start - a.start)) out = out.slice(0, c.start) + c.text + out.slice(c.end);
  return { code: out, applied: changes.length, problems };
}

/** The machine-readable part of an issue the editor sends: the JSON block, or nothing. */
export function editsFromIssue(body: string): TextEdit[] {
  const m = body.match(/```json\s*\n([\s\S]*?)\n```/);
  if (!m?.[1]) return [];
  const data = JSON.parse(m[1]) as unknown;
  if (!Array.isArray(data)) throw new Error('data v issue nejsou seznam úprav');
  return data.map((d: unknown, i) => {
    const e = d as Partial<TextEdit>;
    if (typeof e.file !== 'string' || typeof e.exportName !== 'string' || !Array.isArray(e.path) || typeof e.old !== 'string' || typeof e.new !== 'string') {
      throw new Error(`úprava ${i + 1} nemá všechno, co potřebuje`);
    }
    if (!/^src\/content\/[\w-]+\.ts$/.test(e.file)) throw new Error(`úprava ${i + 1} míří mimo texty hry: ${e.file}`);
    return { file: e.file, exportName: e.exportName, path: e.path, old: e.old, new: e.new };
  });
}
