/**
 * How PAL addresses the player: as a man or as a woman. The welcome asks right after the name;
 * until then (the mailbox and the desk come first) PAL speaks in the masculine, as Czech does by
 * default.
 *
 * Texts carry both forms as markers, resolved only when they reach the screen:
 * - `{|a}` is a suffix: `přepsal{|a}` reads přepsal / přepsala;
 * - `{m|f}` are whole alternatives: `{sám|sama}`, `neuvěřiteln{ý|á}`.
 * A marker never nests and never holds a brace or a bar of its own.
 */

let feminine = false;

export function setPlayerFeminine(value: boolean): void {
  feminine = value;
}

export function playerFeminine(): boolean {
  return feminine;
}

const MARK = /\{([^{}|]*)\|([^{}|]*)\}/g;

/** Resolves every marker in the text for the player's gender (or for the one given). */
export function toPlayer(text: string, fem = feminine): string {
  return text.includes('|') ? text.replace(MARK, (_, m: string, f: string) => (fem ? f : m)) : text;
}

/** True while some marker is still unresolved; the checks use it to catch a text that slipped past. */
export function hasMarker(text: string): boolean {
  return /\{[^{}|]*\|[^{}|]*\}/.test(text);
}

let plainTextNode = (data: string): Text => document.createTextNode(data);

/**
 * Text exactly as written, markers and all: for the text editor, which shows the source of a
 * line, not how the player reads it. Everything else on the page goes through toPlayer.
 */
export function rawText(data: string): Text {
  return plainTextNode(data);
}

const TEXT_ATTRIBUTES = new Set(['aria-label', 'title', 'alt', 'placeholder', 'aria-description']);

/**
 * Resolves markers wherever text reaches the page: text content, appended strings, the attributes
 * people and screen readers read, and text drawn on a canvas. Installed once at start, so a text
 * passed anywhere in the game comes out in the right form without each scene remembering to.
 * A typewriter that shows a line letter by letter must resolve it before slicing; see toPlayer.
 */
export function installPlayerText(): void {
  const node = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  if (node?.set && node.get) {
    const set = node.set;
    Object.defineProperty(Node.prototype, 'textContent', {
      ...node,
      set(this: Node, value: string | null) {
        set.call(this, typeof value === 'string' ? toPlayer(value) : value);
      },
    });
  }

  const mapArgs = (args: unknown[]): unknown[] => args.map((a) => (typeof a === 'string' ? toPlayer(a) : a));
  for (const proto of [Element.prototype, DocumentFragment.prototype] as const) {
    const { append, prepend, replaceChildren } = proto;
    proto.append = function (this: ParentNode, ...nodes: (Node | string)[]) {
      append.apply(this, mapArgs(nodes) as (Node | string)[]);
    };
    proto.prepend = function (this: ParentNode, ...nodes: (Node | string)[]) {
      prepend.apply(this, mapArgs(nodes) as (Node | string)[]);
    };
    proto.replaceChildren = function (this: ParentNode, ...nodes: (Node | string)[]) {
      replaceChildren.apply(this, mapArgs(nodes) as (Node | string)[]);
    };
  }

  const createTextNode = Document.prototype.createTextNode;
  plainTextNode = (data) => createTextNode.call(document, data);
  Document.prototype.createTextNode = function (this: Document, data: string) {
    return createTextNode.call(this, toPlayer(data));
  };

  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
    setAttribute.call(this, name, TEXT_ATTRIBUTES.has(name) ? toPlayer(String(value)) : value);
  };
  const placeholder = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'placeholder');
  if (placeholder?.set) {
    const set = placeholder.set;
    Object.defineProperty(HTMLInputElement.prototype, 'placeholder', {
      ...placeholder,
      set(this: HTMLInputElement, value: string) {
        set.call(this, toPlayer(value));
      },
    });
  }

  for (const Ctx of [globalThis.CanvasRenderingContext2D, globalThis.OffscreenCanvasRenderingContext2D]) {
    if (!Ctx) continue;
    const proto = Ctx.prototype as CanvasRenderingContext2D;
    const { fillText, strokeText, measureText } = proto;
    proto.fillText = function (this: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth?: number) {
      if (maxWidth === undefined) fillText.call(this, toPlayer(text), x, y);
      else fillText.call(this, toPlayer(text), x, y, maxWidth);
    };
    proto.strokeText = function (this: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth?: number) {
      if (maxWidth === undefined) strokeText.call(this, toPlayer(text), x, y);
      else strokeText.call(this, toPlayer(text), x, y, maxWidth);
    };
    proto.measureText = function (this: CanvasRenderingContext2D, text: string) {
      return measureText.call(this, toPlayer(text));
    };
  }
}
