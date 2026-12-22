import type { Director } from './core/director.ts';
import { setPlayerFeminine } from './core/player.ts';
import type { GameContext, GameScene, Profile } from './game.ts';
import { h } from './ui/dom.ts';
import { rememberShell } from './ui/shell.ts';
import { trustBadges } from './ui/trust-badges.ts';

/**
 * Tools for trying the game out, on the dev server and with `?debug`:
 *   ?scene=<id>      opens one scene straight away
 *   ?zena            plays as a woman, without going through the welcome
 *   ?bezochrany      as if the player had switched the protection off at "Nesahat"
 *   ?texty           opens the text editor
 */
export const params = new URLSearchParams(location.search);
export const debug = import.meta.env.DEV || params.has('debug');

/** Stand-in answers so any scene can be opened on its own. */
function fillProfile(profile: Profile): void {
  profile.name ??= 'Tester';
  profile.assistantLook ??= 'cat';
  profile.assistantName ??= 'Micka';
  profile.role ??= 'helper';
  profile.bonded ??= true;
  profile.points ??= 1242;
}

/** Past the safe, the assistant is already out: show it as the player would have it by then. */
function showAssistant(ids: readonly string[], target: string, { profile, pal }: GameContext): void {
  if (ids.indexOf(target) <= ids.indexOf('fidgets') || !profile.assistantLook) return;
  pal.setAvatar(profile.assistantLook);
  pal.setCaged(false);
  if (profile.assistantName) pal.setName(profile.assistantName);
}

/** Starts the game at the scene the address asks for. */
export function startAt(id: string, director: Director<GameContext, GameScene>, ctx: GameContext): void {
  fillProfile(ctx.profile);
  setPlayerFeminine(ctx.profile.feminine === true);
  showAssistant(director.sceneIds, id, ctx);
  if (params.has('bezochrany')) {
    ctx.witness.record({ scene: 'dontclick', kind: 'guard-off', trick: 'us-vs-them', data: { presses: 4 } });
    ctx.window.setBadges(trustBadges(true));
  }
  director.jumpTo(id);
}

/**
 * Opens any scene from any other, with stand-in answers for anything not asked yet. Used by the
 * debug arrows and by the cheat console's edit mode.
 */
export function makeJumper(director: Director<GameContext, GameScene>, ctx: GameContext): (id: string) => void {
  const ids = director.sceneIds;
  const restoreShell = rememberShell(ctx);
  return (next) => {
    if (!ids.includes(next)) return;
    fillProfile(ctx.profile);
    showAssistant(ids, next, ctx);
    ctx.pal.cancelTap();
    restoreShell();
    director.jumpTo(next);
  };
}

/** Shows the arrows that step between scenes; returns what labels them with the scene just entered. */
export function addDebugArrows(director: Director<GameContext, GameScene>, jump: (id: string) => void): (id: string) => void {
  const ids = director.sceneIds;
  // The text editor: loaded only when asked for, so the game itself never carries it.
  const host = { sceneIds: ids, current: () => director.currentId, jump };
  const openTexts = (): void => void import('./editor/index.ts').then((m) => m.toggleEditor(host));
  if (params.has('texty')) void import('./editor/index.ts').then((m) => m.openEditor(host));

  const go = (step: number): void => {
    const at = Math.max(0, ids.indexOf(director.currentId ?? ''));
    const next = ids[Math.max(0, Math.min(ids.length - 1, at + step))];
    if (next) jump(next);
  };
  const button = (text: string, label: string, click: () => void, extra = ''): HTMLButtonElement =>
    h('button', { class: `debug__btn${extra}`, text, attrs: { type: 'button', 'aria-label': label }, on: { click } });
  const label = h('span', { class: 'debug__label', text: director.currentId ?? '' });
  document.body.append(
    h(
      'nav',
      { class: 'debug', attrs: { 'aria-label': 'Ladění scén' } },
      button('◀', 'Předchozí scéna', () => go(-1)),
      label,
      button('▶', 'Další scéna', () => go(1)),
      button('Texty', 'Editor textů', openTexts, ' debug__btn--texts'),
    ),
  );
  return (id) => {
    label.textContent = id;
  };
}
