import { audio } from './audio/engine.ts';
import { SCENE_TRACK } from './audio/tracks.ts';
import { WINDOW_REACTIONS } from './content/window.ts';
import { Director } from './core/director.ts';
import { clearProgress, loadProgress, saveProgress } from './core/save.ts';
import { pastGame, remember } from './core/remember.ts';
import { memoryFrom } from './core/memory.ts';
import { REMEMBER } from './content/remember.ts';
import { Witness } from './core/witness.ts';
import { guardOff } from './core/guard.ts';
import type { GameContext, GameScene, Profile, Theme } from './game.ts';
import { BIG_SCENES, JOURNEY_GOAL, SCENES } from './scenes/order.ts';
import { Dialogue } from './ui/dialogue.ts';
import { h } from './ui/dom.ts';
import { attachConsole } from './ui/console.ts';
import { attachReturn } from './ui/portfolio.ts';
import { createJourney } from './ui/journey.ts';
import { leaveWindow } from './ui/leave.ts';
import { watchViewport } from './ui/viewport.ts';
import { minimizeWindow } from './ui/minimize.ts';
import { installPlayerText, setPlayerFeminine } from './core/player.ts';
import { createPc } from './ui/pc.ts';
import { attachPcBug } from './ui/pc-bug.ts';
import { keepInView } from './ui/keep-in-view.ts';
import { createThread, threaded } from './ui/thread.ts';
import { sleepScenes } from './pixel/stage.ts';
import { createWindow } from './ui/window.ts';
import { hasTextDrafts } from './editor/key.ts';
import { trustBadges } from './ui/trust-badges.ts';

const THEME_COLOURS: Record<Theme, string> = { harmless: '#FBEAF0', revealed: '#060806' };

/** How long the conversation is left in sight, in its new colours, before the reveal covers it. */
const TURN_MS = 1600;

function boot(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('Missing #app.');

  // What the player can really see, before anything is sized from it.
  watchViewport();
  // Every text on the page takes the player's gender, once the welcome has asked for it.
  installPlayerText();

  const witness = new Witness();
  const profile: Profile = {};
  let director: Director<GameContext, GameScene> | undefined;
  let closeTries = 0;

  const win = createWindow('PAL', (button) => {
    witness.record({ scene: director?.currentId ?? 'boot', kind: 'window-button', data: { button } });
    if (button === 'minimize') {
      const screen = win.el.closest<HTMLElement>('.pc__screen');
      if (screen) minimizeWindow(win.el, screen, profile);
      return;
    }
    if (button === 'close') {
      // Clingy once the player has bonded with the assistant, playful before. The lines
      // are a ladder, not a loop: the last one gives way and the window really closes.
      // Holding out has to work, or the game teaches that resisting is pointless.
      const lines = profile.bonded ? WINDOW_REACTIONS.closeHard : WINDOW_REACTIONS.closeSoft;
      const last = closeTries >= lines.length - 1;
      void pal.say(lines[Math.min(closeTries, lines.length - 1)] ?? '');
      closeTries++;
      if (!last) return shake();
      const screen = win.el.closest<HTMLElement>('.pc__screen');
      if (!screen) return;
      witness.record({
        scene: director?.currentId ?? 'boot',
        kind: 'window-left',
        trick: 'guilt-trip',
        data: { tries: closeTries, bonded: Boolean(profile.bonded) },
      });
      // Nothing runs while nobody is watching: the scene must not go on without them.
      sleepScenes(true);
      leaveWindow(win.el, screen, (awayMs) => {
        sleepScenes(false);
        witness.record({
          scene: director?.currentId ?? 'boot',
          kind: 'window-back',
          data: { seconds: Math.round(awayMs / 1000), tries: closeTries },
        });
        void pal.say(WINDOW_REACTIONS.back);
      });
      return;
    }
    shake();
  });

  /** Maximize (and every button that refuses) gives the window a frustrated shake. */
  function shake(): void {
    win.el.classList.remove('win--nope', 'win--boot');
    // Reading a layout property restarts the animation when the class comes back.
    void win.el.offsetWidth;
    win.el.classList.add('win--nope');
  }
  // The shake is over: drop its class, so it never fights a later animation (minimise, crash).
  win.el.addEventListener('animationend', (event) => {
    if (event.target === win.el && win.el.classList.contains('win--nope')) win.el.classList.remove('win--nope');
  });
  win.setBadges(trustBadges(false));

  const pal = new Dialogue();
  // PAL starts out behind bars, as a plain smiley. The look and the name the player
  // picks are only taken on once the player has let them out.
  pal.setCaged(true);
  const stage = h('div', { class: 'stage' });
  win.body.append(pal.el, stage);
  // No scrollbar in the window: if a scene does not fit, the window glides to what just appeared.
  keepInView(win.body, stage);
  const scenery = h('div', { class: 'scenery' });
  // On a phone the scene arrives as an attachment in a conversation; the layer holds it either
  // way, and on a wider screen the layer is `display: contents`, so nothing about it shows.
  const thread = createThread();
  thread.layer.append(scenery);
  const pc = createPc(win.el);
  const pcBug = attachPcBug(pc);
  const journey = createJourney(SCENES.map((s) => s.id), JOURNEY_GOAL, BIG_SCENES);
  app.append(thread.feed, thread.layer, pc);
  document.body.append(journey.el);

  document.addEventListener('pointerdown', () => witness.tally('click'));

  // Music can only start after a user gesture; the first click or key does it.
  const unlockAudio = (): void => audio.unlock();
  document.addEventListener('pointerdown', unlockAudio, { capture: true });
  document.addEventListener('keydown', unlockAudio, { capture: true });

  const mute = h('button', {
    class: 'mute',
    attrs: { type: 'button', 'aria-label': 'Ztlumit hudbu', 'aria-pressed': 'false' },
  });
  // A drawn note rather than the character: a typeface's own is thin, and whatever weight it is
  // asked for it stays thin. This one is a head and a stem, and nothing else.
  mute.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M14 3.2c2.6.5 4.6 1.9 5.6 4.1.3.7-.6 1.2-1 .6-1-1.4-2.4-2.2-4.6-2.6v10.6a4.5 4.5 0 1 1-2.6-4.1V3.9c0-.5.4-.8 1-.7Z"/>' +
    '</svg>';
  mute.addEventListener('click', () => {
    audio.setMuted(!audio.muted);
    mute.setAttribute('aria-pressed', String(audio.muted));
    mute.setAttribute('aria-label', audio.muted ? 'Zapnout hudbu' : 'Ztlumit hudbu');
    mute.classList.toggle('mute--off', audio.muted);
  });
  document.body.append(mute);
  const portfolio = attachReturn();

  const ctx: GameContext = {
    portfolio,
    witness,
    profile,
    scenery,
    window: win,
    pal,
    stage,
    setTheme(theme) {
      document.documentElement.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOURS[theme]);
    },
  };

  let winWasHidden = true;
  /** The scenery scene the thread is holding, and how many times the player has backed out of it. */
  let held: { id: string; backs: number } | undefined;
  /** False until PAL says hello: before that there is no conversation for a scene to arrive in. */
  let met = false;
  /** True while a conversation scene is running in the thread rather than in the window. */
  let talking = false;

  /**
   * PAL sends the scene and waits. The scene is already running behind the layer, so it is given
   * a couple of frames to paint itself before the still for the card is taken off its canvas.
   */
  async function offer(id: string, backs: number): Promise<void> {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (held?.id !== id) return;
    // Now that there is something on the canvas to take the still from, the scene stands still.
    sleepScenes(true);
    await thread.offer(id, backs);
    sleepScenes(false);
  }

  thread.onBackedOut = (id) => {
    if (held?.id !== id) return;
    // Standing still from this moment: the scene is exactly as the player left it, and stays so.
    sleepScenes(true);
    held.backs += 1;
    void offer(id, held.backs);
  };

  // The debug arrows' label; it stays a no-op unless the arrows are shown.
  let showScene: (id: string) => void = () => {};
  director = new Director(SCENES, ctx, (scene) => {
    // What the player has done so far, kept for the tab: a reload starts this scene again.
    saveProgress({ scene: scene.id, profile, events: witness.events, tallies: witness.tallies, elapsed: witness.elapsed });
    // And for the device: what PAL will bring up when this player comes back another day.
    if (profile.name) remember(memoryFrom(witness.events, profile.name, new Date()), !!scene.final);
    portfolio?.setFinished(!!scene.final);
    showScene(scene.id);
    // Whatever the thread was holding is over: it folds back in as a record.
    if (held && held.id !== scene.id) {
      thread.finish(held.id);
      held = undefined;
      sleepScenes(false);
    }
    // Pixel scenes take the whole view; everything else happens in PAL's window — except, on a
    // phone, the scenes that are nothing but conversation: those happen in the thread itself.
    const onScenery = scene.surface === 'scenery';
    const inThread = threaded() && Boolean(scene.talks);
    if (talking && !inThread) {
      pal.speaker = undefined;
      thread.dropStage(stage);
      win.body.append(stage);
      talking = false;
    }
    if (inThread && !talking) {
      pal.speaker = thread.speaker();
      thread.takeStage(stage);
      talking = true;
    }
    scenery.hidden = !onScenery;
    pc.hidden = onScenery || inThread;
    // The layer lies over everything, so it is only ever up when there is a picture in it.
    if (threaded() && (!onScenery || !met)) {
      if (onScenery) thread.unpark();
      else thread.park();
    }
    pcBug.setScene(scene.id);
    document.body.classList.toggle('on-pc', !onScenery && !inThread);
    // The reveal changes every colour in the game. On a phone the conversation is shown for a
    // moment first, in the new cold ones, before the record takes the screen: everything the
    // player read as friendly, in the light it was written in.
    if (scene.final && threaded()) {
      document.body.classList.add('on-turn');
      window.setTimeout(() => document.body.classList.remove('on-turn'), TURN_MS);
    } else {
      document.body.classList.remove('on-turn');
    }
    // Whatever the player presses in the thread is their own word, and the thread keeps it.
    document.body.classList.toggle('on-talk', inThread);
    // Power the window on with a boot animation each time it reappears.
    if (!onScenery && winWasHidden) {
      win.el.classList.remove('win--boot');
      void win.el.offsetWidth;
      win.el.classList.add('win--boot');
      const settle = (event: AnimationEvent): void => {
        if (event.target !== win.el) return;
        win.el.classList.remove('win--boot');
        win.el.removeEventListener('animationend', settle);
      };
      win.el.addEventListener('animationend', settle);
      // A four-pointed star flashes in the middle as the window powers on.
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const star = h('span', { class: 'boot-star', attrs: { 'aria-hidden': 'true' } });
        star.addEventListener('animationend', () => star.remove());
        win.el.append(star);
      }
    }
    winWasHidden = onScenery;
    // The path of hearts to the prize, always in sight until the prize is reached.
    journey.show(scene.id);
    if (journey.left(scene.id) === 3) witness.record({ scene: scene.id, kind: 'near-goal', trick: 'goal-gradient' });
    // On a phone a pixel scene does not simply appear: PAL sends it, and the player opens it.
    if (scene.greets) met = true;
    if (onScenery && threaded() && met) {
      // Out of sight before the first frame: nobody sees the scene until they open it themselves.
      thread.park();
      held = { id: scene.id, backs: 0 };
      void offer(scene.id, 0);
    }
    // Each scene has its own loop of music, and the next one starts downloading now.
    audio.play(SCENE_TRACK[scene.id] ?? 'window');
    const next = SCENES[SCENES.findIndex((s) => s.id === scene.id) + 1];
    if (next) audio.preload(SCENE_TRACK[next.id]);
  });

  // Development handle for poking at the live game from the console. Stripped from the build.
  if (import.meta.env.DEV) Object.assign(window, { __pal: { audio, witness, profile } });

  // `?debug` (or the dev server) shows arrows that skip between scenes, and
  // `?scene=<id>` jumps straight to one. Nothing has to be filled in first.
  // The last game on this device, taken before this one starts writing over it.
  pastGame();
  const params = new URLSearchParams(location.search);
  const debug = import.meta.env.DEV || params.has('debug');
  const jump = debug ? params.get('scene') : null;
  const jumper = makeJumper(director, profile, pal, ctx);
  if (debug) showScene = addDebugArrows(director, jumper, params.has('texty'));
  // The cheat console: a semicolon opens it, in the real game too.
  // The cheat console opens with a semicolon, so a phone has no way in and no business with
  // one. Where there is no hardware keyboard it is never built, not merely hidden.
  if (matchMedia('(any-hover: hover) and (any-pointer: fine)').matches) {
    attachConsole({ window: win.el, profile, journey, jump: jumper });
  }
  // A reload in the middle of the game: back to the scene the player was in, with all they did.
  const saved = jump ? undefined : loadProgress<Profile>();
  const resumeAt = saved ? SCENES.findIndex((s) => s.id === saved.scene) : -1;
  // `?zena` tries the game as a woman, without going through the welcome.
  if (debug && params.has('zena')) profile.feminine = true;
  if (jump) {
    fillDebugProfile(profile);
    setPlayerFeminine(profile.feminine === true);
    debugBond(director.sceneIds, jump, profile, pal);
    // `?bezochrany` opens the scene as if the player had switched the protection off at "Nesahat".
    if (params.has('bezochrany')) {
      witness.record({ scene: 'dontclick', kind: 'guard-off', trick: 'us-vs-them', data: { presses: 4 } });
      win.setBadges(trustBadges(true));
    }
    director.jumpTo(jump);
  } else if (saved && resumeAt > 0) {
    Object.assign(profile, saved.profile);
    setPlayerFeminine(profile.feminine === true);
    witness.restore(saved.events, saved.tallies, saved.elapsed);
    // Protection switched off before the reload stays off.
    win.setBadges(trustBadges(guardOff(witness.events)));
    met = SCENES.slice(0, resumeAt).some((s) => s.greets);
    if (profile.bonded && profile.assistantLook) {
      pal.setAvatar(profile.assistantLook);
      pal.setCaged(false);
      if (profile.assistantName) {
        pal.setName(profile.assistantName);
        win.setTitle(`PAL · ${profile.assistantName}`);
      }
    }
    // A reload did not get the player away: once PAL has said hello, it says so before going on.
    if (met) {
      witness.record({ scene: saved.scene, kind: 'came-back', trick: 'persistence' });
      // Nothing is on screen yet: PAL's own window comes up for the line, then the scene takes over.
      scenery.hidden = true;
      pc.hidden = false;
      document.body.classList.add('on-pc');
      if (threaded()) thread.park();
      void (async () => {
        await pal.say(REMEMBER.cameBack);
        await pal.tapToContinue();
        director.jumpTo(saved.scene);
      })();
    } else director.jumpTo(saved.scene);
  } else {
    clearProgress();
    director.start();
  }
}

/** Stand-in answers so any scene can be opened on its own. */
function fillDebugProfile(profile: Profile): void {
  profile.name ??= 'Tester';
  profile.assistantLook ??= 'cat';
  profile.assistantName ??= 'Micka';
  profile.role ??= 'helper';
  profile.bonded ??= true;
  profile.points ??= 1242;
}

/** Past the safe, the assistant is already out: show it as the player would have it by then. */
function debugBond(ids: readonly string[], target: string, profile: Profile, pal: Dialogue): void {
  if (ids.indexOf(target) <= ids.indexOf('fidgets') || !profile.assistantLook) return;
  pal.setAvatar(profile.assistantLook);
  pal.setCaged(false);
  if (profile.assistantName) pal.setName(profile.assistantName);
}

/**
 * Opens any scene straight away, with stand-in answers for anything not asked yet. Used by the
 * debug arrows and by the console's edit mode.
 */
function makeJumper(director: Director<GameContext, GameScene>, profile: Profile, pal: Dialogue, ctx: GameContext): (id: string) => void {
  const ids = director.sceneIds;
  // The reveal takes PAL's window over for good (its own content, title, badges and a
  // dark theme) and does not give it back: a real game never leaves it. Remember the
  // window as it was built, so a jump out of the reveal (or the crash) finds it whole.
  const win = ctx.window;
  const body = [...win.body.childNodes];
  const titleEl = win.el.querySelector('.win__title');
  const title = titleEl?.textContent ?? '';
  const restoreShell = (): void => {
    if (body.some((node) => node.parentNode !== win.body) || win.body.childNodes.length !== body.length) {
      win.body.replaceChildren(...body);
    }
    win.setBadges(trustBadges(guardOff(ctx.witness.events)));
    win.setTitle(title);
    win.el.classList.remove('win--crash', 'win--nope');
    win.el.hidden = false;
    // A minimised window would hide every window scene the jump lands on.
    if (win.el.classList.contains('win--min')) document.querySelector<HTMLElement>('.pc__tab')?.click();
    if (document.documentElement.dataset.theme === 'revealed') ctx.setTheme('harmless');
  };
  return (next: string): void => {
    if (!ids.includes(next)) return;
    fillDebugProfile(profile);
    debugBond(ids, next, profile, pal);
    pal.cancelTap();
    restoreShell();
    director.jumpTo(next);
  };
}

/** Shows the arrows and returns what labels them with the scene just entered. */
function addDebugArrows(director: Director<GameContext, GameScene>, jump: (id: string) => void, openTexts: boolean): (id: string) => void {
  const ids = director.sceneIds;
  // The text editor: loaded only when asked for, so the game itself never carries it.
  const host = { sceneIds: ids, current: () => director.currentId, jump };
  const texts = (): void => {
    void import('./editor/index.ts').then((m) => m.toggleEditor(host));
  };
  if (openTexts) void import('./editor/index.ts').then((m) => m.openEditor(host));
  const go = (step: number): void => {
    const current = director.currentId ?? ids[0] ?? '';
    const at = Math.max(0, ids.indexOf(current));
    const next = ids[Math.max(0, Math.min(ids.length - 1, at + step))];
    if (next) jump(next);
  };
  const label = h('span', { class: 'debug__label' });
  const bar = h(
    'nav',
    { class: 'debug', attrs: { 'aria-label': 'Ladění scén' } },
    h('button', { class: 'debug__btn', text: '◀', attrs: { type: 'button', 'aria-label': 'Předchozí scéna' }, on: { click: () => go(-1) } }),
    label,
    h('button', { class: 'debug__btn', text: '▶', attrs: { type: 'button', 'aria-label': 'Další scéna' }, on: { click: () => go(1) } }),
    h('button', { class: 'debug__btn debug__btn--texts', text: 'Texty', attrs: { type: 'button', 'aria-label': 'Editor textů' }, on: { click: texts } }),
  );
  label.textContent = director.currentId ?? '';
  document.body.append(bar);
  return (id) => {
    label.textContent = id;
  };
}

// Texts changed in the text editor wait in this browser. In debug they are put in place before the
// first scene reads them; players never load the editor.
if ((import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) && hasTextDrafts()) {
  void import('./editor/index.ts')
    .then((m) => m.applyDrafts())
    .catch(() => undefined)
    .finally(boot);
} else boot();
