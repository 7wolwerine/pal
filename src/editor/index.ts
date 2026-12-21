import { TEXTS, USED_BY } from 'virtual:pal-texts';
import type { TextEdit, TextEntry } from '../../tools/texts.ts';
import { rawText, toPlayer } from '../core/player.ts';
import { DRAFTS_KEY } from './key.ts';
import { canPreview, setLive } from './live.ts';
import { type Drafts, type Group, groupsOf, issueFor, issueUrl, issueUrlShort, problemsOf, reconcile, textKey } from './model.ts';
import './editor.css';

/**
 * The text editor: every text the game says, scene by scene, editable in place over the running
 * game. An edit shows in the game at once (the next time the line comes up), is kept in this
 * browser, and goes out as a GitHub issue that tools/apply-texts.ts writes into the source.
 * Debug only (`?debug`): players never load it.
 */
export interface EditorHost {
  readonly sceneIds: readonly string[];
  current(): string | undefined;
  jump(id: string): void;
}

const BY_KEY = new Map<string, TextEntry>(TEXTS.map((t) => [textKey(t), t]));

function loadDrafts(): Drafts {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    const data = raw ? (JSON.parse(raw) as unknown) : {};
    return typeof data === 'object' && data !== null ? (data as Drafts) : {};
  } catch {
    return {};
  }
}

function saveDrafts(drafts: Drafts): void {
  try {
    if (Object.keys(drafts).length === 0) localStorage.removeItem(DRAFTS_KEY);
    else localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // Private mode or a full store: the edits live until the tab closes.
  }
}

const start = reconcile(loadDrafts(), TEXTS);
let drafts: Drafts = start.drafts;
saveDrafts(drafts);

/** Puts every kept edit into the game; called before the first scene, so it opens with them. */
export function applyDrafts(): void {
  for (const [key, d] of Object.entries(drafts)) {
    const entry = BY_KEY.get(key);
    if (entry && problemsOf(d.new, entry).length === 0) setLive(entry, d.new);
  }
}

// ---- the panel ----

type Attrs = Record<string, string>;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Attrs = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  // Text goes in exactly as written, markers and all: this is the source, not the game.
  for (const kid of kids) e.append(typeof kid === 'string' ? rawText(kid) : kid);
  return e;
}

function button(cls: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', `ted__btn ${cls}`, { type: 'button' }, label);
  b.addEventListener('click', onClick);
  return b;
}

/** Diacritics and case aside: "pristup" finds "přístup". */
const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

const GROUP_KEY = 'pal.texts.group';
/** GitHub takes an issue body of at most 65 536 characters. */
const ISSUE_MAX = 60000;
const SEARCH_LIMIT = 150;

let panel: { show(): void; toggle(): void } | undefined;

export function openEditor(host: EditorHost): void {
  if (!panel) panel = build(host);
  panel.show();
}

export function toggleEditor(host: EditorHost): void {
  if (!panel) {
    panel = build(host);
    panel.show();
  } else panel.toggle();
}

function build(host: EditorHost): { show(): void; toggle(): void } {
  const groups: Group[] = groupsOf(TEXTS, USED_BY, host.sceneIds);
  const stale = new Set(start.stale);

  const root = el('section', 'ted', { 'aria-label': 'Editor textů', hidden: '' });
  const count = el('span', 'ted__count', { 'aria-live': 'polite' });
  const hide = button('ted__btn--icon', '×', () => setOpen(false));
  hide.setAttribute('aria-label', 'Skrýt editor');
  const head = el('header', 'ted__head', {}, el('h2', 'ted__title', {}, 'Texty'), count, hide);

  const select = el('select', 'ted__select', { 'aria-label': 'Scéna' });
  const DRAFTS_GROUP = 'drafts';
  const draftsOption = el('option', '', { value: DRAFTS_GROUP });
  select.append(draftsOption);
  for (const g of groups) select.append(el('option', '', { value: g.id }, `${g.label} (${g.keys.length})`));
  const search = el('input', 'ted__search', { type: 'search', placeholder: 'Hledat ve všech textech', 'aria-label': 'Hledat ve všech textech' });
  const show = button('ted__btn--ghost', 'Ukázat ve hře', () => {
    const g = groups.find((x) => x.id === select.value);
    if (!g?.scene) return;
    if (narrow()) setOpen(false);
    host.jump(g.scene);
  });
  const tools = el('div', 'ted__tools', {}, select, show, search);

  const send = button('ted__btn--go', 'Odeslat úpravy', () => void sendIssue());
  const discard = button('ted__btn--ghost', 'Zahodit vše', () => {
    if (!confirm('Zahodit všechny rozpracované úpravy textů?')) return;
    for (const key of Object.keys(drafts)) {
      const entry = BY_KEY.get(key);
      if (entry) setLive(entry, undefined);
    }
    drafts = {};
    stale.clear();
    saveDrafts(drafts);
    render();
  });
  const status = el('div', 'ted__status', { 'aria-live': 'polite' });
  const foot = el('footer', 'ted__foot', {}, send, discard);

  const list = el('div', 'ted__list');
  root.append(head, tools, status, list, foot);

  // The game listens for keys and clicks on the whole page; what happens in the editor stays here.
  for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'click'] as const) root.addEventListener(type, (e) => e.stopPropagation());
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });

  document.body.append(root);
  // The way back while the panel is away is the Texty button on the debug bar, with the count on it.
  const debugButton = (): HTMLElement | null => document.querySelector('.debug__btn--texts');

  const narrow = (): boolean => matchMedia('(max-width: 899px)').matches;

  function setOpen(open: boolean): void {
    root.hidden = !open;
    document.body.classList.toggle('ted-open', open);
    if (open) {
      pickCurrent();
      render();
      select.focus();
    }
  }

  function pickCurrent(): void {
    let remembered: string | null = null;
    try {
      remembered = sessionStorage.getItem(GROUP_KEY);
    } catch {
      remembered = null;
    }
    const scene = host.current();
    const fromScene = scene ? groups.find((g) => g.scene === scene)?.id : undefined;
    // The scene on screen wins: that is what the player is looking at.
    select.value = fromScene ?? (remembered && groups.some((g) => g.id === remembered) ? remembered : (groups[0]?.id ?? ''));
  }

  select.addEventListener('change', () => {
    try {
      sessionStorage.setItem(GROUP_KEY, select.value);
    } catch {
      // Only a convenience.
    }
    search.value = '';
    render();
  });
  let searchTimer = 0;
  search.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(render, 150);
  });

  function updateCount(): void {
    const n = Object.keys(drafts).length;
    count.replaceChildren(rawText(n === 0 ? 'beze změn' : `${n} ${n === 1 ? 'úprava' : n < 5 ? 'úpravy' : 'úprav'}`));
    send.disabled = n === 0;
    discard.disabled = n === 0;
    debugButton()?.replaceChildren(rawText(n === 0 ? 'Texty' : `Texty · ${n}`));
    draftsOption.replaceChildren(rawText(`Moje úpravy (${n})`));
  }

  function render(): void {
    const q = fold(search.value.trim());
    let keys: string[];
    if (q) {
      keys = TEXTS.filter((t) => fold(`${drafts[textKey(t)]?.new ?? t.value} ${[t.exportName, ...t.path].join(' ')}`).includes(q)).map((t) => textKey(t));
    } else if (select.value === DRAFTS_GROUP) keys = Object.keys(drafts);
    else keys = [...(groups.find((g) => g.id === select.value)?.keys ?? [])];
    show.hidden = !!q || !groups.find((g) => g.id === select.value)?.scene;
    // A scene shows all its texts; only a search is cut short.
    const shown = q ? keys.slice(0, SEARCH_LIMIT) : keys;
    // A comment over a whole list is said once, over its first line, not again over every line.
    let lastNote: string | undefined;
    list.replaceChildren(
      ...shown
        .map((k) => {
          const note = BY_KEY.get(k)?.note;
          const box = item(k, note !== lastNote);
          lastNote = note;
          return box;
        })
        .filter((x): x is HTMLElement => !!x),
    );
    if (keys.length > shown.length) list.append(el('p', 'ted__more', {}, `…a dalších ${keys.length - shown.length}. Upřesni hledání.`));
    if (keys.length === 0) list.append(el('p', 'ted__more', {}, q ? 'Nic takového.' : select.value === DRAFTS_GROUP ? 'Zatím žádné úpravy.' : 'Tahle scéna nemá vlastní texty.'));
    updateCount();
  }

  function item(key: string, withNote: boolean): HTMLElement | undefined {
    const entry = BY_KEY.get(key);
    if (!entry) return orphan(key);
    const box = el('article', 'ted__item');
    const where = el('p', 'ted__where', {}, [entry.exportName, ...entry.path].join(' › '), el('span', 'ted__line', {}, ` · ${entry.file.replace('src/content/', '')}:${entry.line}`));
    const text = el('textarea', 'ted__text', { 'aria-label': `Text ${[entry.exportName, ...entry.path].join(' ')}`, rows: '1', spellcheck: 'true', lang: 'cs' });
    text.value = drafts[key]?.new ?? entry.value;
    const extra = el('div', 'ted__extra');
    box.append(where);
    if (entry.note && withNote) box.append(el('p', 'ted__note', {}, entry.note));
    if (entry.kind === 'template' && entry.params?.length) {
      box.append(el('p', 'ted__note', {}, `Doplní hra sama, musí zůstat: ${entry.params.map((p) => `\${${p}}`).join(', ')}`));
    }
    if (entry.kind === 'code' && entry.params?.length) {
      const legend = el('div', 'ted__legend', {}, el('p', 'ted__note', {}, 'Doplní hra sama. Každé ${číslo} musí zůstat, jednou a v tomhle pořadí:'));
      entry.params.forEach((src, i) => legend.append(el('p', 'ted__code', {}, el('b', '', {}, `\${${i + 1}} `), src.length > 90 ? `${src.slice(0, 90)}…` : src)));
      box.append(legend);
    }
    box.append(text, extra);

    const grow = (): void => {
      text.style.height = 'auto';
      text.style.height = `${text.scrollHeight + 2}px`;
    };
    const describe = (): void => {
      const value = text.value;
      const parts: HTMLElement[] = [];
      const problems = problemsOf(value, entry);
      for (const p of problems) parts.push(el('p', 'ted__problem', {}, p));
      if (/\{[^{}|]*\|[^{}|]*\}/.test(value) && problems.length === 0) {
        parts.push(el('p', 'ted__forms', {}, el('b', '', {}, 'Kamarád: '), toPlayer(value, false), el('br', ''), el('b', '', {}, 'Kamarádka: '), toPlayer(value, true)));
      }
      const changed = value !== entry.value;
      if (stale.has(key)) {
        parts.push(
          el('p', 'ted__problem', {}, 'Tenhle text se mezitím ve hře změnil. Teď v ní je:', el('br', ''), entry.value),
          el('p', 'ted__row', {}, button('', 'Vzít text ze hry', () => revert())),
        );
      } else if (changed) {
        parts.push(el('p', 'ted__was', {}, el('b', '', {}, 'Původně: '), entry.value), el('p', 'ted__row', {}, button('', 'Vrátit', () => revert())));
      }
      if (changed && !canPreview(entry)) parts.push(el('p', 'ted__note', {}, 'Tenhle text je v kódu: ve hře se ukáže, až úpravu zapracuju.'));
      extra.replaceChildren(...parts);
      box.classList.toggle('ted__item--changed', changed);
      box.classList.toggle('ted__item--bad', problems.length > 0);
    };
    const revert = (): void => {
      delete drafts[key];
      stale.delete(key);
      saveDrafts(drafts);
      setLive(entry, undefined);
      text.value = entry.value;
      grow();
      describe();
      updateCount();
    };
    let timer = 0;
    const commit = (): void => {
      window.clearTimeout(timer);
      const value = text.value;
      if (value === entry.value) {
        if (drafts[key] || stale.has(key)) revert();
        else describe();
        return;
      }
      if (problemsOf(value, entry).length === 0 && drafts[key]?.new !== value) {
        drafts[key] = { file: entry.file, exportName: entry.exportName, path: entry.path, old: entry.value, new: value };
        stale.delete(key);
        saveDrafts(drafts);
        setLive(entry, value);
      }
      describe();
      updateCount();
    };
    text.addEventListener('input', () => {
      grow();
      window.clearTimeout(timer);
      timer = window.setTimeout(commit, 250);
    });
    // Leaving the field (for "Ukázat ve hře", "Odeslat") keeps what was typed, however quickly.
    text.addEventListener('blur', commit);
    describe();
    requestAnimationFrame(grow);
    return box;
  }

  /** An edit whose text the game no longer has (renamed, moved, removed): shown so it can be let go. */
  function orphan(key: string): HTMLElement | undefined {
    const d = drafts[key];
    if (!d) return undefined;
    return el(
      'article',
      'ted__item ted__item--bad',
      {},
      el('p', 'ted__where', {}, [d.exportName, ...d.path].join(' › '), el('span', 'ted__line', {}, ` · ${d.file.replace('src/', '')}`)),
      el('p', 'ted__problem', {}, 'Tenhle text ve hře už není (přesunul se nebo zmizel). Úprava se neodešle.'),
      el('p', 'ted__was', {}, el('b', '', {}, 'Tvoje úprava: '), d.new),
      el(
        'p',
        'ted__row',
        {},
        button('', 'Zahodit', () => {
          delete drafts[key];
          stale.delete(key);
          saveDrafts(drafts);
          render();
        }),
      ),
    );
  }

  async function sendIssue(): Promise<void> {
    // Whatever is still being typed counts: leaving the field saves it.
    (document.activeElement as HTMLElement | null)?.blur?.();
    send.focus();
    const edits: TextEdit[] = Object.entries(drafts)
      .filter(([key]) => !stale.has(key))
      .map(([, d]) => d);
    if (edits.length === 0) {
      say('Není co odeslat: zbývají jen texty, které se mezitím ve hře změnily.');
      return;
    }
    const { title, body } = issueFor(edits, TEXTS);
    if (body.length > ISSUE_MAX) {
      say(`Úprav je na jedno issue moc (${edits.length}). Pošli nejdřív část: zbytek vrať tlačítkem Vrátit a pošli ho potom.`);
      return;
    }
    const url = issueUrl(title, body);
    const skipped = Object.keys(drafts).length - edits.length;
    const after = `Až issue odešleš a já úpravy zapracuju, tady se samy smažou.${skipped ? ` Úpravy textů, které se mezitím ve hře změnily (${skipped}), jsem neposlala.` : ''}`;
    if (url) {
      window.open(url, '_blank', 'noopener');
      say(`Otevřelo se issue v nové kartě. ${after}`);
      return;
    }
    // Too long for a link: the text goes via the clipboard, and is also shown to copy by hand.
    let copied = false;
    try {
      await navigator.clipboard.writeText(body);
      copied = true;
    } catch {
      copied = false;
    }
    window.open(issueUrlShort(title, copied ? 'Vlož sem obsah schránky (Ctrl+V nebo podržet a Vložit).' : 'Vlož sem text z editoru.'), '_blank', 'noopener');
    const area = el('textarea', 'ted__text ted__copy', { readonly: '', 'aria-label': 'Text issue ke zkopírování' });
    area.value = body;
    status.replaceChildren(
      el('p', '', {}, copied ? 'Úprav je moc na odkaz: text je ve schránce, v nové kartě ho vlož do issue.' : 'Úprav je moc na odkaz: zkopíruj tenhle text a vlož ho do issue v nové kartě.'),
      area,
      el('p', '', {}, after),
    );
    area.select();
  }

  function say(text: string): void {
    status.replaceChildren(el('p', '', {}, text));
  }

  if (start.landed > 0) {
    const n = start.landed;
    say(n === 1 ? 'Jedna úprava už je ve hře, z rozpracovaných jsem ji smazala.' : `${n} ${n < 5 ? 'úpravy už jsou' : 'úprav už je'} ve hře, z rozpracovaných jsem je smazala.`);
  }

  return {
    show: () => setOpen(true),
    toggle: () => setOpen(root.hidden !== false),
  };
}
