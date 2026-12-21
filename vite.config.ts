import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { textsOf } from './tools/texts.ts';

/**
 * The shipped build may talk to nobody but itself (to load its own music) and
 * PAL's mail server, and only to send the certificate the player asked for.
 * `connect-src` makes that a browser-enforced fact instead of a promise:
 * fetch, XHR, WebSocket and sendBeacon to anywhere else are refused.
 * Applied to the build only, because the dev server needs its HMR socket.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  // The game's own files (the music loops), and one exception: PAL's mail server, for the certificate the player asks for.
  "connect-src 'self' https://neotvir.at",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'pal-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
            injectTo: 'head-prepend',
          },
        ],
      };
    },
  };
}

/** The game's own source files, content first: everything under src but the editor and type files. */
export function gameSources(src: string): string[] {
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !f.startsWith('editor/'));
  const content = files.filter((f) => f.startsWith('content/')).sort();
  return [...content, ...files.filter((f) => !f.startsWith('content/')).sort()];
}

/**
 * The text editor's catalogue (virtual:pal-texts): every text in src/content/*.ts, read from the
 * source with tools/texts.ts, and which scenes import each file. Only the editor imports it, and
 * the editor is loaded only in debug mode, so players never download it.
 */
function palTexts(): Plugin {
  const id = 'virtual:pal-texts';
  const resolved = `\0${id}`;
  let root = process.cwd();
  return {
    name: 'pal-texts',
    configResolved(config) {
      root = config.root;
    },
    resolveId(source) {
      return source === id ? resolved : undefined;
    },
    load(loaded) {
      if (loaded !== resolved) return undefined;
      // Content first, in file order, then the rest of the game's code.
      const src = join(root, 'src');
      const files = gameSources(src);
      const texts = files.flatMap((f) => {
        const path = join(src, f);
        this.addWatchFile(path);
        return textsOf(`src/${f}`, readFileSync(path, 'utf8'));
      });
      // Which scene imports which content file: src/scenes/<id>.ts, <id>-model.ts or <id>/….
      const usedBy: Record<string, string[]> = {};
      const scenes = join(root, 'src', 'scenes');
      for (const f of readdirSync(scenes, { recursive: true, encoding: 'utf8' })) {
        if (!f.endsWith('.ts')) continue;
        const scene = f.split(/[\\/]/)[0]?.replace(/\.ts$/, '').replace(/-model$/, '');
        if (!scene || scene === 'order') continue;
        for (const m of readFileSync(join(scenes, f), 'utf8').matchAll(/from '(?:\.\.\/)+content\/([\w-]+)\.ts'/g)) {
          const file = `src/content/${m[1]}.ts`;
          const users = (usedBy[file] ??= []);
          if (!users.includes(scene)) users.push(scene);
        }
      }
      return `export const TEXTS = ${JSON.stringify(texts)};\nexport const USED_BY = ${JSON.stringify(usedBy)};\n`;
    },
    handleHotUpdate({ file, server }) {
      if (!relative(join(root, 'src'), file).startsWith('..')) {
        const mod = server.moduleGraph.getModuleById(resolved);
        if (mod) server.moduleGraph.invalidateModule(mod);
      }
    },
  };
}

export default defineConfig({
  // Relative base: the same build works on GitHub Pages under /repo/ and from a zip.
  base: './',
  plugins: [contentSecurityPolicy(), palTexts()],
  // No modulepreload polyfill: it is the only thing that would put a fetch() call in the bundle.
  build: { target: 'es2022', modulePreload: { polyfill: false } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
