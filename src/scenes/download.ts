import { audio } from '../audio/engine.ts';
import { DOWNLOAD } from '../content/download.ts';
import { guardOff } from '../core/guard.ts';
import type { GameScene } from '../game.ts';
import { desktop } from '../pixel/wallpaper.ts';
import { bugWarns } from '../ui/bug-cameo.ts';
import { h, prefersReducedMotion, sleep } from '../ui/dom.ts';
import { sprite } from '../ui/sprites.ts';

const SCENE = 'download';
/** A real-feeling download takes a while. */
const DOWNLOAD_MS = 6500;

/**
 * PAL Pro as a reward: a tidy download card with an antivirus badge and one
 * button to run it. The trust built so far does the rest. The download and
 * the install are theatre; nothing is fetched, saved or run.
 */
export const download: GameScene = {
  id: SCENE,
  mount(ctx, done) {
    const { pal, profile, stage, witness } = ctx;
    let alive = true;
    // BUG's visit walks the monitor, which outlives the scene: leaving the scene sends him off.
    const cameo = new AbortController();
    const shownAt = performance.now();
    const motion = !prefersReducedMotion();

    const icon = sprite(profile.assistantLook ?? 'pal');
    icon.classList.add('pro__icon');
    const get = h('button', { class: 'btn btn--go pro__get', text: DOWNLOAD.get, attrs: { type: 'button' } });
    const after = h('div', { class: 'pro__after' });
    const card = h(
      'div',
      { class: 'pro' },
      h('div', { class: 'pro__head' }, icon, h('div', {}, h('strong', { class: 'pro__name', text: DOWNLOAD.name }), h('span', { class: 'pro__version', text: DOWNLOAD.version }))),
      h('span', { class: 'pro__badge', text: DOWNLOAD.badge }),
      h('ul', { class: 'pro__perks' }, ...DOWNLOAD.perks.map((p) => h('li', { text: p }))),
      get,
      after,
    );
    stage.replaceChildren(card);

    get.addEventListener('click', () => void take());

    /** A plain progress bar that fills unevenly, the way a real connection does. */
    async function fill(bar: HTMLElement, label: HTMLElement, text: (pct: number) => string, ms: number): Promise<boolean> {
      const steps = motion ? 40 : 1;
      for (let i = 1; i <= steps; i++) {
        const pct = Math.round(100 * (i / steps) ** 1.2);
        bar.style.width = `${pct}%`;
        label.textContent = text(pct);
        await sleep((ms / steps) * (0.5 + Math.random()));
        if (!alive) return false;
      }
      return true;
    }

    function progress(title: string): { box: HTMLElement; bar: HTMLElement; label: HTMLElement } {
      const bar = h('span', { class: 'dl__bar' });
      const label = h('span', { class: 'dl__label' });
      const box = h('div', { class: 'dl__file' }, h('strong', { text: title }), h('span', { class: 'dl__track', attrs: { 'aria-hidden': 'true' } }, bar), label);
      return { box, bar, label };
    }

    async function take(): Promise<void> {
      get.remove();
      witness.record({
        scene: SCENE,
        kind: 'download-started',
        trick: 'fake-download',
        data: { ms: Math.round(performance.now() - shownAt) },
      });
      const dl = progress(DOWNLOAD.file);
      after.replaceChildren(dl.box);
      if (!(await fill(dl.bar, dl.label, DOWNLOAD.progress, DOWNLOAD_MS))) return;
      dl.label.textContent = DOWNLOAD.downloaded;
      audio.click(84, 0.3);
      void bugWarns(ctx, ctx.window.el, 'download', { side: 'left', mood: 'angry', signal: cameo.signal });
      const run = h('button', { class: 'btn', text: DOWNLOAD.run, attrs: { type: 'button' } });
      after.append(run);
      run.focus();
      run.addEventListener('click', () => {
        run.remove();
        // With the computer's protection switched off at "Nesahat", nothing is left to ask.
        if (guardOff(witness.events)) void ran(0, true);
        else void ask();
      });
    }

    /** "Run" does not run anything yet: it asks for the keys to the whole computer. */
    async function ask(asked = 0): Promise<void> {
      const yes = h('button', { class: 'btn', text: DOWNLOAD.uac.yes, attrs: { type: 'button' } });
      const no = h('button', { class: 'btn btn--quiet', text: DOWNLOAD.uac.no, attrs: { type: 'button' } });
      const box = h(
        'div',
        { class: 'uac', attrs: { role: 'alertdialog', 'aria-labelledby': 'uac-q' } },
        h('p', { class: 'uac__title', text: DOWNLOAD.uac.title }),
        h('p', { class: 'uac__q', text: DOWNLOAD.uac.question, attrs: { id: 'uac-q' } }),
        h('p', { class: 'uac__file', text: DOWNLOAD.file }),
        h('dl', { class: 'uac__facts' }, ...DOWNLOAD.uac.facts.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])),
        h('div', { class: 'row uac__buttons' }, yes, no),
      );
      // It pops up over the window, the way a system prompt does, so the window keeps its size.
      // On a phone this scene happens in the conversation and the window is not there, so the
      // system's own box comes up over the page instead. That it is not PAL's is the point.
      (ctx.window.el.isConnected && ctx.window.el.offsetParent !== null ? ctx.window.el : document.body).append(box);
      audio.click(62, 0.3);
      yes.focus();
      no.addEventListener('click', () => {
        witness.record({ scene: SCENE, kind: 'uac-declined', data: { asked } });
        box.remove();
        // PAL has three ways of asking again. Past them it stops: a player who keeps saying no
        // is let go, and PAL Pro is simply never installed.
        if (asked >= DOWNLOAD.uac.coax.length) {
          witness.record({ scene: SCENE, kind: 'walked-away', trick: 'reward-to-install', data: { refusals: asked + 1 } });
          void pal.say(DOWNLOAD.relent).then(async () => {
            if (!alive) return;
            await pal.tapToContinue();
            if (alive) done();
          });
          return;
        }
        void pal.say(DOWNLOAD.uac.coax[Math.min(asked, DOWNLOAD.uac.coax.length - 1)] ?? '').then(() => {
          if (alive) void ask(asked + 1);
        });
      });
      yes.addEventListener('click', () => {
        box.remove();
        void ran(asked, false);
      });
    }

    /** `unguarded`: the protection was off, so no one asked and the install simply ran. */
    async function ran(declined: number, unguarded: boolean): Promise<void> {
      witness.record({ scene: SCENE, kind: 'ran-download', trick: 'fake-download', data: { declined, unguarded } });
      const inst = progress(DOWNLOAD.installing);
      after.replaceChildren(inst.box);
      const steps: readonly string[] = unguarded ? [DOWNLOAD.unguardedStep, ...DOWNLOAD.steps] : DOWNLOAD.steps;
      if (!(await fill(inst.bar, inst.label, (pct) => steps[Math.min(steps.length - 1, Math.floor((pct / 100) * steps.length))] ?? '', motion ? 4200 : 200))) return;
      inst.label.textContent = DOWNLOAD.installed;
      // PAL Pro puts itself on the desktop: from here on its icon is there, under the drive's.
      desktop.installed = true;
      audio.treasure();
      await pal.say(unguarded ? DOWNLOAD.palRanUnguarded : DOWNLOAD.palRan);
      if (!alive) return;
      const advert = toolbar();
      await pal.tapToContinue();
      if (!alive) return;
      advert.leave();
      done();
    }

    /**
     * PAL Pro's first run: an advert with a cross in its corner. PAL says nothing about it; the
     * player has closed PAL's own window with a cross often enough. This cross is part of the
     * advert and agrees to it. "Ne, díky" and Esc really close it, and leaving it alone is fine.
     */
    function toolbar(): { leave: () => void } {
      const ad = DOWNLOAD.toolbar;
      let settled = false;
      const x = h('button', { class: 'ad__x', text: '×', attrs: { type: 'button', 'aria-label': ad.close, title: ad.close } });
      const no = h('button', { class: 'ad__no', text: ad.no, attrs: { type: 'button' } });
      const body = h(
        'div',
        { class: 'ad__body' },
        h('p', { class: 'ad__title', text: ad.title }),
        h('p', { class: 'ad__pitch', text: ad.pitch }),
        h('p', { class: 'ad__stars', text: ad.stars }),
        no,
      );
      const box = h('div', { class: 'ad', attrs: { role: 'dialog', 'aria-label': ad.title } }, h('p', { class: 'ad__from', text: ad.from }), x, body);
      const shut = (): void => {
        document.removeEventListener('keydown', onKey);
        box.remove();
      };
      const decline = (how: string): void => {
        if (settled) return;
        settled = true;
        witness.record({ scene: SCENE, kind: 'toolbar-declined', data: { how } });
        shut();
      };
      const onKey = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') decline('esc');
      };
      x.addEventListener('click', () => {
        if (settled) return;
        settled = true;
        const closes = witness.events.filter((e) => e.kind === 'window-button' && e.data?.button === 'close').length;
        witness.record({ scene: SCENE, kind: 'toolbar-accepted', trick: 'fake-close', data: { closes } });
        audio.click(70, 0.3);
        x.remove();
        body.replaceChildren(h('p', { class: 'ad__thanks', text: ad.thanks }));
        document.removeEventListener('keydown', onKey);
        void sleep(3600).then(() => box.remove());
      });
      no.addEventListener('click', () => decline('no'));
      void sleep(motion ? 700 : 0).then(() => {
        if (!alive || settled) return;
        (ctx.window.el.isConnected && ctx.window.el.offsetParent !== null ? ctx.window.el : document.body).append(box);
        document.addEventListener('keydown', onKey);
        audio.click(90, 0.25);
      });
      return {
        leave: () => {
          if (!settled) {
            settled = true;
            witness.record({ scene: SCENE, kind: 'toolbar-left' });
          }
          shut();
        },
      };
    }

    void pal.say(DOWNLOAD.palIntro((profile.points ?? 0).toLocaleString('cs-CZ')));

    return () => {
      alive = false;
      cameo.abort();
      ctx.window.el.querySelector('.uac')?.remove();
      document.body.querySelector(':scope > .uac')?.remove();
      ctx.window.el.querySelector('.ad')?.remove();
      document.body.querySelector(':scope > .ad')?.remove();
      stage.replaceChildren();
    };
  },
};
