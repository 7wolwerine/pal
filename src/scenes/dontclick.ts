import { pickLine } from '../content/bug.ts';
import { DONTCLICK } from '../content/dontclick.ts';
import type { GameScene } from '../game.ts';
import { BUG_PX, Beetle } from '../ui/beetle.ts';
import { h, sleep } from '../ui/dom.ts';
import { anomaly } from '../ui/anomaly.ts';
import { trustBadges } from '../ui/trust-badges.ts';
import { DontClickModel } from './dontclick-model.ts';

const SCENE = 'dontclick';
/** Board geometry in CSS pixels; must match .board in app.css. */
const BOARD_H = 200;
const FLOOR_Y = BOARD_H - 8;
/** How long before the quiet way out appears. */
/**
 * How long the button is left alone with the player before the way out is offered. Long enough
 * that walking away is their own idea: the whole scene is about whether a sign that says do not
 * is reason enough, and a button offering to end it spoils the question.
 */
const LEAVE_AFTER_MS = 26000;

/**
 * A button on a nail that begs not to be pressed. PAL tells the player that
 * "they" hung it there because "they" do not trust the two of you; BUG, the
 * only one telling the truth, keeps hanging it back up. It is the last
 * safeguard, and enough presses switch it off. Leaving it alone is allowed —
 * almost nobody does.
 */
export const dontclick: GameScene = {
  id: SCENE,
  mount(ctx, done) {
    const { pal, stage, witness } = ctx;
    let alive = true;
    let busy = false;
    let finished = false;
    const model = new DontClickModel();
    const beetle = new Beetle();

    const label = h('span', { class: 'dontclick__label', text: model.label });
    const button = h('button', { class: 'dontclick', attrs: { type: 'button' } }, label);
    const hang = h(
      'div',
      { class: 'dontclick__hang' },
      h('span', { class: 'dontclick__string', attrs: { 'aria-hidden': 'true' } }),
      button,
    );
    // Behind the sign: the control panel it is there for, the computer's protection. Its green
    // light is the protection, on; the plate names it the same as the badge under the window.
    const led = h('span', { class: 'guard__led', attrs: { 'aria-hidden': 'true' } });
    const guardText = h('span', { class: 'sr-only', text: DONTCLICK.guardOn });
    const guard = h('p', { class: 'guard', attrs: { role: 'status' } }, led, guardText);
    const panel = h(
      'div',
      { class: 'panel', attrs: { 'aria-hidden': 'true' } },
      h('span', { class: 'panel__plate' }, ...DONTCLICK.plate.map((line) => h('span', { text: line }))),
      h('span', { class: 'panel__switches' }, h('span', { class: 'panel__switch' }), h('span', { class: 'panel__switch' }), h('span', { class: 'panel__switch' })),
      h('span', { class: 'panel__gauge' }, h('span', { class: 'panel__needle' })),
    );
    const board = h(
      'div',
      { class: 'board', attrs: { role: 'group', 'aria-label': DONTCLICK.boardLabel } },
      panel,
      guard,
      h('span', { class: 'board__nail', attrs: { 'aria-hidden': 'true' } }),
      hang,
      h('span', { class: 'board__floor', attrs: { 'aria-hidden': 'true' } }),
      beetle.el,
    );
    const actions = h('div', { class: 'scene__actions' });
    stage.replaceChildren(board, actions);

    const width = (): number => board.clientWidth || 320;
    const guardSpot = (): [number, number] => [Math.min(width() - BUG_PX - 4, width() / 2 + 96), FLOOR_Y - BUG_PX];
    const besideFallen = (): [number, number] => [
      Math.min(width() - BUG_PX - 4, width() / 2 + button.offsetWidth / 2 + 6),
      FLOOR_Y - BUG_PX,
    ];
    const atNail = (): [number, number] => [width() / 2 - BUG_PX / 2, 22];
    const stopAnomaly = anomaly(witness, board, {
      what: 'led-flicker',
      scene: SCENE,
      className: 'anomaly--led',
      place: { left: 'calc(50% + 94px)', top: '34px', width: '9px', height: '9px' },
      after: 2500,
      ms: 600,
    });
    beetle.jump(...guardSpot());
    beetle.say(DONTCLICK.bugGuard);

    const leaveTimer = window.setTimeout(() => {
      if (!alive || finished) return;
      // Quieter than anything else on the screen: it is a way out, not a suggestion.
      const leave = h('button', { class: 'btn btn--quiet btn--whisper', text: DONTCLICK.leave, attrs: { type: 'button' }, on: { click: leaveAlone } });
      actions.replaceChildren(leave);
    }, LEAVE_AFTER_MS);

    async function intro(): Promise<void> {
      await pal.say(DONTCLICK.intro);
      await sleep(1200);
      if (alive && model.presses === 0) beetle.say('');
    }

    button.addEventListener('click', () => {
      if (busy || finished) return;
      busy = true;
      button.setAttribute('aria-disabled', 'true');
      const result = model.press();
      witness.record({ scene: SCENE, kind: 'forbidden-press', trick: 'reactance', data: { n: model.presses } });
      label.textContent = model.label;
      // Every fall leaves the sign a little more cracked.
      button.dataset.cracks = String(Math.min(3, model.presses));
      hang.classList.add('dontclick__hang--fallen');
      void (result === 'break' ? breakDown() : rehang(model.presses - 1));
    });

    /**
     * Everything happens right at the button, one thing at a time: BUG runs
     * over, grumbles and stamps, then hauls the button back up with real
     * effort. PAL says nothing meanwhile, so nothing competes for attention.
     */
    async function rehang(i: number): Promise<void> {
      await sleep(350);
      await beetle.moveTo(...besideFallen());
      if (!alive) return;
      beetle.grumble();
      await beetle.stomp(3);
      if (!alive) return;
      beetle.say(i >= 1 ? pickLine(DONTCLICK.bugRepeat) : (DONTCLICK.bugRehang[i] ?? ''));
      beetle.setMood(i >= 1 ? 'angry' : 'panic');
      await sleep(i >= 1 ? 2400 : 1300);
      if (!alive) return;
      beetle.say('');
      await beetle.strain(900);
      if (!alive) return;
      const climb = beetle.moveTo(...atNail());
      await sleep(180);
      hang.classList.remove('dontclick__hang--fallen');
      await climb;
      await beetle.strain(600);
      if (!alive) return;
      beetle.setMood('stand');
      await beetle.moveTo(...guardSpot());
      beetle.grumble();
      await sleep(700);
      beetle.say('');
      busy = false;
      button.removeAttribute('aria-disabled');
    }

    /** The last press: the string snaps, the safeguard goes dark, BUG leaves. */
    async function breakDown(): Promise<void> {
      finished = true;
      window.clearTimeout(leaveTimer);
      actions.replaceChildren();
      hang.classList.add('dontclick__hang--broken');
      board.classList.add('board--unguarded');
      guardText.textContent = DONTCLICK.guardOff;
      // The same protection, under the window: it greys out there and stays so.
      ctx.window.setBadges(trustBadges(true));
      witness.record({ scene: SCENE, kind: 'guard-off', trick: 'us-vs-them', data: { presses: model.presses } });
      await beetle.moveTo(...besideFallen());
      if (!alive) return;
      beetle.setMood('cry');
      beetle.say(DONTCLICK.bugLost);
      await sleep(1600);
      if (!alive) return;
      beetle.say('');
      beetle.setMood('sad');
      await beetle.moveTo(width() + 12, FLOOR_Y - BUG_PX);
      beetle.el.classList.add('bug--gone');
      if (!alive) return;
      await pal.say(DONTCLICK.palBroken);
      if (!alive) return;
      // The broken sign is the way on: it pulses, and a click on "Fatal Error" moves along.
      button.removeAttribute('aria-disabled');
      button.classList.add('dontclick--next');
      button.setAttribute('aria-label', DONTCLICK.nextLabel);
      button.addEventListener('click', () => done(), { once: true });
      button.focus();
    }

    /** The rare player who walks away. */
    function leaveAlone(): void {
      if (busy || finished) return;
      finished = true;
      witness.record({ scene: SCENE, kind: 'left-alone', data: { presses: model.presses } });
      button.setAttribute('aria-disabled', 'true');
      beetle.setMood('stand');
      beetle.say(DONTCLICK.bugThanks);
      actions.replaceChildren();
      void pal.say(DONTCLICK.palLeft).then(async () => {
        await sleep(2200);
        if (alive) done();
      });
    }

    void intro();
    return () => {
      alive = false;
      stopAnomaly();
      window.clearTimeout(leaveTimer);
      beetle.stop();
      stage.replaceChildren();
    };
  },
};
