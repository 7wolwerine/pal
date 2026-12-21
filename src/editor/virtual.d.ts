declare module 'virtual:pal-texts' {
  /** Every text in src/content/*.ts, as tools/texts.ts finds it. */
  export const TEXTS: readonly import('../../tools/texts.ts').TextEntry[];
  /** Which scenes import each content file, by file. */
  export const USED_BY: Readonly<Record<string, readonly string[]>>;
}
