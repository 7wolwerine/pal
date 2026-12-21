// The game's texts as data: every string a player can read, found by parsing the source, and the
// way back: an edit made in the in-game text editor written into the very literal it came from.
//
// Shared by the Vite plugin that gives the editor its catalogue (virtual:pal-texts), by
// tools/apply-texts.ts that writes the edits from a GitHub issue into the files, and by the tests.
// The parser is Vite's own (parseAst), so this needs nothing the project does not already have.
//
// Three kinds of text:
// - `text`: a string literal. In a content file's constant (DOWNLOAD.uac.coax.1) it has a path
//   of keys; anywhere else, inside code, its path ends in #n, its place among the texts there.
// - `template`: a content function such as (points) => `Za těch ${points} bodů…`, shown with its
//   parameters as ${points}.
// - `code`: a template inside code, `Prosil jsem Tě${…}. Neustoupil{|a} jsi.`, shown with its
//   pieces of code as ${1}, ${2}…; only the words between them are written back.
import { parseAst } from 'vite';
import { codePieces, placeholderProblems, textKey } from '../src/editor/model.ts';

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

/** One key for one text, the same in the editor, in its drafts and in the issue it sends. */
export { codePieces, placeholderProblems, textKey };

/** Strings under these keys are names the code matches on (a mood, an id), not words anyone reads. */
const NOT_TEXT_KEYS: ReadonlySet<string> = new Set([
  'mood', 'id', 'kind', 'look', 'icon', 'key', 'file', 'src', 'href', 'url', 'class', 'className', 'sprite', 'tone',
  'track', 'theme', 'path', 'need', 'role', 'field', 'trick', 'scene', 'pick', 'by', 'how', 'type', 'lang', 'rel',
  'what', 'mode', 'side', 'variant', 'namespace',
  // The order of the jobs in the shelter: task ids, typed as such.
  'plan',
]);

/** Calls whose string arguments are names and patterns for the code, never words on the screen. */
const NOT_TEXT_METHODS: ReadonlySet<string> = new Set([
  'includes', 'startsWith', 'endsWith', 'indexOf', 'lastIndexOf', 'match', 'matchAll', 'replace', 'replaceAll', 'split',
  'search', 'test', 'exec', 'querySelector', 'querySelectorAll', 'closest', 'matches', 'getElementById',
  'getElementsByClassName', 'addEventListener', 'removeEventListener', 'dispatchEvent', 'getItem', 'setItem',
  'removeItem', 'getAttribute', 'hasAttribute', 'removeAttribute', 'toggleAttribute', 'getPropertyValue', 'setProperty',
  'removeProperty', 'add', 'remove', 'toggle', 'contains', 'has', 'get', 'delete', 'createElement', 'createElementNS',
  'log', 'warn', 'error', 'info', 'debug', 'assert', 'trace', 'mark', 'measure', 'getContext', 'play', 'preload',
  'execCommand', 'animate', 'scrollTo', 'postMessage', 'normalize', 'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString',
]);
const NOT_TEXT_CALLS: ReadonlySet<string> = new Set(['Error', 'TypeError', 'RangeError', 'RegExp', 'Symbol', 'require', 'matchMedia', 'fetch', 'assetUrl', 'Set', 'Map', 'WeakMap', 'URL', 'URLSearchParams', 'Event', 'CustomEvent', 'KeyboardEvent']);

/** Constants whose strings the game matches on, though a player sees them: the codes on the cards. */
const NOT_TEXT_HOLDERS: ReadonlySet<string> = new Set(['CARD_CODES']);

const CZECH = /[ěščřžýáíéůúťďňóĚŠČŘŽÝÁÍÉŮÚŤĎŇÓ]/;

/** Values that are not words: addresses, file names, codes. */
function looksLikeText(value: string): boolean {
  if (!/\p{L}/u.test(value)) return false;
  if (/^https?:\/\//.test(value) || /^[\w./-]+\.(png|webp|svg|aac|mp3|js|ts|css|html|json)$/.test(value)) return false;
  return true;
}

/** Bits of CSS, SVG paths, selectors and the like, which can contain spaces and letters. */
function codeLike(value: string): boolean {
  return /\d(px|ms|deg|em|rem|vh|vw|fr)\b|\bpx\b|\bserif\b|monospace|^<|^[\w-]+\(|^[.#[(@:]|^mailto:|__|--|rgba?\(|var\(--|^[MmLl]\s?-?\d|=>|;\s*\w|^\w+\(|cubic-bezier|\(max-|\(min-/.test(value);
}

/** Outside the content files only what reads as words for people: Czech, or a sentence. */
function isProse(value: string): boolean {
  const v = value.trim();
  if (!looksLikeText(v) || codeLike(v)) return false;
  if (CZECH.test(v)) return true;
  // Two words or more. Deliberately loose: a text must not drop out of the editor because an
  // edit took away its full stop.
  return (v.match(/\p{L}{2,}/gu) ?? []).length >= 2 && /\s/.test(v);
}

// ---- the AST, as far as it is needed ----

interface Node {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly [key: string]: unknown;
}

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

/** `x as const`, `x satisfies T`, `(x)`, `x!`: the value inside. */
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

const cookedOf = (q: Node | undefined): string | undefined => {
  const cooked = (q?.value as { cooked?: string } | undefined)?.cooked;
  return typeof cooked === 'string' ? cooked : undefined;
};

/** Where a template piece's own characters are, without the ` ${ } around them. */
function pieceRange(code: string, q: Node): { start: number; end: number } {
  const raw = (q.value as { raw?: string } | undefined)?.raw ?? '';
  const tail = q.tail === true;
  const candidates = [
    { start: q.start + 1, end: q.end - (tail ? 1 : 2) },
    { start: q.start, end: q.end },
  ];
  const found = candidates.find((c) => code.slice(c.start, c.end) === raw);
  if (!found) throw new Error('nečekaná podoba šablony v souboru');
  return found;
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
  const body = isNode(node.body) ? unwrap(node.body) : undefined;
  if (!body) return undefined;
  const plain = stringOf(body);
  if (plain !== undefined) return plain.includes('${') || params.length > 0 ? undefined : { value: plain, params, body };
  if (body.type !== 'TemplateLiteral') return undefined;
  const quasis = body.quasis as Node[];
  const exprs = body.expressions as Node[];
  let value = '';
  for (let i = 0; i < quasis.length; i++) {
    const cooked = cookedOf(quasis[i]);
    // A literal "${" in the words would read as a placeholder: leave such a text to the code.
    if (cooked === undefined || cooked.includes('${')) return undefined;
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
  const gap = code.slice(Math.max(0, from), at);
  const block = [...gap.matchAll(/\/\*\*?([\s\S]*?)\*\//g)].pop();
  const lines = [...gap.matchAll(/^[ \t]*\/\/(.*)$/gm)];
  const after = (index: number): boolean => /^[\s,]*$/.test(gap.slice(index));
  let text: string | undefined;
  if (block && after((block.index ?? 0) + block[0].length)) text = block[1];
  else if (lines.length > 0) {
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
  /** The literal that holds a text, or an arrow template's body. */
  readonly node: Node;
  readonly template?: Template;
}

interface Ctx {
  readonly holder: string;
  readonly path: readonly (string | number)[];
  readonly note: string | undefined;
  readonly exported: boolean;
  /** Inside code: texts are numbered (#n) instead of reached by keys. */
  readonly inCode: boolean;
}

/** Keys of a node that never hold text: types, and the names a node declares. */
const SKIP_KEYS: ReadonlySet<string> = new Set(['typeAnnotation', 'returnType', 'typeParameters', 'typeArguments', 'superTypeArguments', 'decorators', 'id', 'key', 'label', 'source', 'local', 'exported', 'imported', 'specifiers', 'attributes']);

function walk(file: string, code: string): Found[] {
  const ast = parseAst(code, { lang: 'ts' }) as unknown as Node;
  const isContent = /^src\/content\//.test(file);
  const found: Found[] = [];
  const lineStarts = [0];
  for (let i = 0; i < code.length; i++) if (code.charCodeAt(i) === 10) lineStarts.push(i + 1);
  const lineAt = (offset: number): number => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((lineStarts[mid] ?? 0) <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const counters = new Map<string, number>();
  const nextIndex = (ctx: Ctx): string => {
    const key = `${ctx.holder}|${ctx.path.join('.')}`;
    const n = (counters.get(key) ?? 0) + 1;
    counters.set(key, n);
    return `#${n}`;
  };
  const accept = (value: string, ctx: Ctx): boolean => {
    if (!isContent) return isProse(value);
    if (!looksLikeText(value)) return false;
    // Inside code, a lone lowercase word is a name the code uses ('cat', 'hut'), not a text.
    return !(ctx.inCode && /^[a-z][\w-]*$/.test(value));
  };
  // Inside code every string gets its number, text or not, so an edit that changes whether a
  // string reads as text never renumbers the ones after it.
  const push = (node: Node, ctx: Ctx, kind: TextKind, value: string, extra: { params?: readonly string[]; template?: Template; index?: string } = {}): void => {
    const path = ctx.inCode ? [...ctx.path, extra.index ?? nextIndex(ctx)] : [...ctx.path];
    found.push({
      entry: { file, exportName: ctx.holder, path, kind, value, params: extra.params, live: isContent && ctx.exported && !ctx.inCode, note: ctx.note, line: lineAt(node.start) },
      node,
      template: extra.template,
    });
  };

  /** Generic descent into code: every child node, in source order. */
  const children = (node: Node, ctx: Ctx): void => {
    const kids: Node[] = [];
    for (const [k, v] of Object.entries(node)) {
      if (SKIP_KEYS.has(k)) continue;
      if (Array.isArray(v)) for (const x of v) if (isNode(x)) kids.push(x);
      if (isNode(v)) kids.push(v);
    }
    kids.sort((a, b) => a.start - b.start);
    for (const kid of kids) visit(kid, ctx, node);
  };

  const visit = (raw: Node, ctx: Ctx, parent: Node | undefined, key?: string): void => {
    if (raw.type.startsWith('TS') && !['TSAsExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'TSNonNullExpression'].includes(raw.type)) return;
    if (key !== undefined && NOT_TEXT_KEYS.has(key)) return;
    const n = unwrap(raw);
    const plain = stringOf(n);
    if (plain !== undefined) {
      if (ctx.inCode && parent && skippedBy(parent, raw)) return;
      const index = ctx.inCode ? nextIndex(ctx) : undefined;
      if (accept(plain, ctx)) push(n, ctx, 'text', plain, { index });
      return;
    }
    if (!ctx.inCode) {
      const template = templateOf(n);
      if (template) {
        if (accept(template.value.replace(/\$\{\w+\}/g, ''), ctx)) push(n, ctx, 'template', template.value, { params: template.params, template });
        return;
      }
      if (n.type === 'ObjectExpression') {
        let prev = n.start + 1;
        for (const p of n.properties as Node[]) {
          if (p.type === 'Property' && isNode(p.value) && isNode(p.key)) {
            const k = p.key.type === 'Identifier' && !p.computed ? p.key.name : p.key.type === 'Literal' ? p.key.value : undefined;
            // The comment over a whole constant describes the file, not each of its texts.
            const note = noteBefore(code, prev, p.start) ?? (ctx.path.length === 0 ? undefined : ctx.note);
            if (typeof k === 'string' || typeof k === 'number') visit(p.value, { ...ctx, path: [...ctx.path, k], note }, n, String(k));
            else visit(p.value, { ...ctx, inCode: true, note }, n);
          } else visit(p, { ...ctx, inCode: true }, n);
          prev = p.end;
        }
        return;
      }
      if (n.type === 'ArrayExpression') {
        let prev = n.start + 1;
        (n.elements as (Node | null)[]).forEach((el, i) => {
          if (!el) return;
          if (el.type === 'SpreadElement') visit(el, { ...ctx, inCode: true }, n);
          else visit(el, { ...ctx, path: [...ctx.path, i], note: noteBefore(code, prev, el.start) ?? ctx.note }, n, key);
          prev = el.end;
        });
        return;
      }
      // Anything else (a function with logic, a call): its texts are numbered inside it.
      visit(n, { ...ctx, inCode: true }, parent, key);
      return;
    }
    // ---- inside code ----
    if (n.type === 'TemplateLiteral') {
      const quasis = n.quasis as Node[];
      const exprs = n.expressions as Node[];
      if (!(parent && skippedBy(parent, raw))) {
        const index = nextIndex(ctx);
        let value = '';
        let ok = true;
        quasis.forEach((q, i) => {
          const cooked = cookedOf(q);
          if (cooked === undefined || cooked.includes('${')) ok = false;
          value += cooked ?? '';
          if (exprs[i]) value += `\${${i + 1}}`;
        });
        const words = value.replace(/\$\{\d+\}/g, ' ').trim();
        if (ok && words && accept(words, ctx) && !codeLike(words)) push(n, ctx, 'code', value, { params: exprs.map((e) => code.slice(e.start, e.end)), index });
      }
      for (const e of exprs) visit(e, ctx, n);
      return;
    }
    if (n.type === 'Property' && isNode(n.value)) {
      const k = isNode(n.key) && n.key.type === 'Identifier' && !n.computed ? (n.key.name as string) : isNode(n.key) && n.key.type === 'Literal' ? String(n.key.value) : undefined;
      visit(n.value, ctx, n, k);
      return;
    }
    if (n.type === 'ImportDeclaration' || n.type === 'ExportAllDeclaration' || n.type === 'ImportExpression') return;
    children(n, ctx);
  };

  let prev = 0;
  for (const stmt of ast.body as Node[]) {
    const exported = stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportDefaultDeclaration';
    const decl = exported && isNode(stmt.declaration) ? stmt.declaration : stmt;
    const note = noteBefore(code, prev, stmt.start);
    if (decl.type === 'VariableDeclaration') {
      for (const d of decl.declarations as Node[]) {
        const id = d.id as Node;
        if (id.type === 'Identifier' && typeof id.name === 'string' && isNode(d.init) && !NOT_TEXT_HOLDERS.has(id.name)) {
          visit(d.init, { holder: id.name, path: [], note, exported: exported && decl.kind === 'const', inCode: decl.kind !== 'const' }, undefined);
        }
      }
    } else if ((decl.type === 'FunctionDeclaration' || decl.type === 'ClassDeclaration') && isNode(decl.id) && typeof decl.id.name === 'string') {
      const holder = decl.id.name;
      if (decl.type === 'ClassDeclaration' && isNode(decl.body)) {
        for (const m of decl.body.body as Node[]) {
          const mk = isNode(m.key) ? (m.key.name ?? m.key.value) : undefined;
          visit(m, { holder, path: typeof mk === 'string' ? [mk] : [], note, exported: false, inCode: true }, decl);
        }
      } else visit(decl, { holder, path: [], note, exported: false, inCode: true }, undefined);
    } else if (stmt.type !== 'ImportDeclaration' && !stmt.type.startsWith('TS') && decl.type !== 'TSInterfaceDeclaration' && decl.type !== 'TSTypeAliasDeclaration') {
      visit(decl, { holder: exported && stmt.type === 'ExportDefaultDeclaration' ? 'default' : '_top', path: [], note, exported: false, inCode: true }, undefined);
    }
    prev = stmt.end;
  }
  return found;
}

/** A string in this place is for the code: a comparison, a lookup, a class name, an error. */
function skippedBy(parent: Node, child: Node): boolean {
  switch (parent.type) {
    case 'BinaryExpression':
      return ['===', '!==', '==', '!=', 'in', 'instanceof'].includes(String(parent.operator));
    case 'SwitchCase':
      return parent.test === child;
    case 'MemberExpression':
      return parent.property === child;
    case 'AssignmentExpression': {
      // el.className = '…', el.style.x = '…', el.dataset.x = '…': names and values for the code.
      const left = isNode(parent.left) ? parent.left : undefined;
      if (parent.right !== child || left?.type !== 'MemberExpression') return false;
      const name = isNode(left.property) ? String(left.property.name ?? '') : '';
      const obj = isNode(left.object) && left.object.type === 'MemberExpression' && isNode(left.object.property) ? String(left.object.property.name ?? '') : '';
      return ['className', 'id', 'type', 'cssText', 'src', 'href', 'font', 'fillStyle', 'strokeStyle', 'filter', 'globalCompositeOperation', 'textAlign', 'textBaseline', 'lineCap', 'lineJoin'].includes(name) || obj === 'style' || obj === 'dataset' || NOT_TEXT_KEYS.has(name);
    }
    case 'CallExpression':
    case 'NewExpression': {
      if (parent.callee === child) return true;
      const callee = isNode(parent.callee) ? unwrap(parent.callee) : undefined;
      if (!callee) return false;
      if (callee.type === 'Identifier') return NOT_TEXT_CALLS.has(String(callee.name));
      if (callee.type === 'MemberExpression' && isNode(callee.property)) {
        const name = String(callee.property.name ?? callee.property.value ?? '');
        if (NOT_TEXT_METHODS.has(name)) return true;
        // setAttribute(name, value): the name is for the code, the value may be read.
        if (name === 'setAttribute') {
          const [attr] = parent.arguments as Node[];
          if (attr === child) return true;
          const attrName = attr ? stringOf(unwrap(attr)) : undefined;
          return attrName !== undefined && !['aria-label', 'title', 'alt', 'placeholder', 'aria-description', 'aria-valuetext', 'value', 'content'].includes(attrName);
        }
        if (isNode(callee.object) && callee.object.type === 'Identifier' && ['console', 'Intl', 'Object', 'Reflect', 'JSON'].includes(String(callee.object.name))) return true;
      }
      return false;
    }
    default:
      return false;
  }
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

/** Words inside a template: its backticks and any "${" escaped. */
const templateWords = (text: string): string => escapeFor(text, '`').replaceAll('${', '\\${');

/** The literal to write: in the same quotes as before, so a diff shows only the words. */
function literal(text: string, quote: string): string {
  if (quote === '`') return `\`${templateWords(text)}\``;
  return `${quote}${escapeFor(text, quote)}${quote}`;
}

/** A content template's new body: its ${name} placeholders back as expressions, the rest as words. */
function templateSource(text: string, params: readonly string[]): string {
  const parts = text.split(/\$\{(\w+)\}/);
  let out = '`';
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      if (!params.includes(part)) throw new Error(`neznámý zástupný text \${${part}}`);
      out += `\${${part}}`;
    } else out += templateWords(part);
  });
  return `${out}\``;
}

/**
 * Writes the edits for one file into its source. Each edit names the text it changes and the
 * words it expects to find there; when the file says something else by now, that edit is left
 * out and reported, never guessed at. Everything outside the changed words stays byte for byte.
 */
export function applyEdits(file: string, code: string, edits: readonly TextEdit[]): { code: string; applied: number; already: number; problems: string[] } {
  const all = walk(file, code);
  const found = new Map(all.map((f) => [textKey(f.entry), f]));
  const problems: string[] = [];
  const changes: { start: number; end: number; text: string }[] = [];
  let applied = 0;
  let already = 0;
  const latest = new Map<string, TextEdit>();
  for (const e of edits) if (e.file === file) latest.set(textKey(e), e);
  for (const [key, e] of latest) {
    let f = found.get(key);
    // Code moved since the edit was made: the same words, once, in the same place name, are it.
    if (!f || (f.entry.value !== e.old && f.entry.value !== e.new)) {
      const same = all.filter((x) => x.entry.exportName === e.exportName && (x.entry.value === e.old || x.entry.value === e.new));
      if (same.length === 1) f = same[0];
    }
    if (!f) {
      problems.push(`${key}: text v souboru není`);
      continue;
    }
    // Already in: an issue applied twice changes nothing and is no problem.
    if (f.entry.value === e.new) {
      already++;
      continue;
    }
    if (f.entry.value !== e.old) {
      problems.push(`${key}: v souboru je mezitím jiný text („${f.entry.value}“), úprava čekala „${e.old}“`);
      continue;
    }
    const wrong = placeholderProblems(e.new, f.entry);
    if (wrong.length) {
      problems.push(`${key}: ${wrong.join(' ')}`);
      continue;
    }
    try {
      applied++;
      if (f.entry.kind === 'template' && f.template) {
        changes.push({ start: f.template.body.start, end: f.template.body.end, text: templateSource(e.new, f.template.params) });
      } else if (f.entry.kind === 'code') {
        // Only the words between the pieces of code: the code, and any text inside it, stays.
        const words = codePieces(e.new, f.entry.params?.length ?? 0) ?? [];
        (f.node.quasis as Node[]).forEach((q, i) => changes.push({ ...pieceRange(code, q), text: templateWords(words[i] ?? '') }));
      } else {
        const quote = code[f.node.start] ?? "'";
        changes.push({ start: f.node.start, end: f.node.end, text: literal(e.new, quote === '`' || quote === '"' ? quote : "'") });
      }
    } catch (error) {
      applied--;
      problems.push(`${key}: ${(error as Error).message}`);
    }
  }
  let out = code;
  for (const c of changes.sort((a, b) => b.start - a.start)) out = out.slice(0, c.start) + c.text + out.slice(c.end);
  return { code: out, applied, already, problems };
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
    if (!/^src\/(?!editor\/)[\w-]+(\/[\w-]+)*\.ts$/.test(e.file)) throw new Error(`úprava ${i + 1} míří mimo texty hry: ${e.file}`);
    return { file: e.file, exportName: e.exportName, path: e.path, old: e.old, new: e.new };
  });
}
