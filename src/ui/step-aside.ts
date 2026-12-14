import type { GameContext } from '../game.ts';

/**
 * When a scene needs most of the window, the conversation shrinks to a slim row at its head:
 * PAL's small face and one or two lines beside it. PAL keeps speaking from the same place as in
 * every other scene, only smaller. `false` gives the conversation its full size back.
 */
export function stepAside(ctx: Pick<GameContext, 'pal' | 'window'>, on: boolean): void {
  const { pal } = ctx;
  ctx.window.el.classList.toggle('win--focus', on);
  pal.el.classList.toggle('pal--slim', on);
  if (pal.el.parentElement !== ctx.window.body) ctx.window.body.prepend(pal.el);
}
