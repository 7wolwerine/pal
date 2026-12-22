import { audio } from './audio/engine.ts';
import { SCENE_TRACK } from './audio/tracks.ts';
import { REMEMBER } from './content/remember.ts';
import { WINDOW_REACTIONS } from './content/window.ts';
import { Director } from './core/director.ts';
import { guardOff } from './core/guard.ts';
import { memoryFrom } from './core/memory.ts';
import { installPlayerText, setPlayerFeminine } from './core/player.ts';
import { pastGame, remember } from './core/remember.ts';
import { clearProgress, loadProgress, saveProgress, type Saved } from './core/save.ts';
import { Witness } from './core/witness.ts';
import { addDebugArrows, debug, makeJumper, params, startAt } from './debug.ts';
import { hasTextDrafts } from './editor/key.ts';
import type { GameContext, GameScene, Profile, Theme } from './game.ts';
import { sleepScenes } from './pixel/stage.ts';
import { BIG_SCENES, JOURNEY_GOAL, SCENES } from './scenes/order.ts';
import { attachConsole } from './ui/console.ts';
import { Dialogue } from './ui/dialogue.ts';
import { h } from './ui/dom.ts';
import { createJourney } from './ui/journey.ts';
import { keepInView } from './ui/keep-in-view.ts';
import { leaveWindow } from './ui/leave.ts';
import { minimizeWindow } from './ui/minimize.ts';
import { createMute } from './ui/mute.ts';
import { attachPcBug } from './ui/pc-bug.ts';
import { createPc } from './ui/pc.ts';
import { attachReturn } from './ui/portfolio.ts';
import { rememberShell } from './ui/shell.ts';
import { cannotStart, watchForErrors } from './ui/stuck.ts';
import { createThread, threaded } from './ui/thread.ts';
import { trustBadges } from './ui/trust-badges.ts';
import { watchViewport } from './ui/viewport.ts';
import { createWindow, type WindowButton } from './ui/window.ts';

const THEME_COLOURS: Record<Theme, string> = { harmless: '#FBEAF0', revealed: '#060806' };

/** How long the conversation is left in sight, in its new colours, before the reveal covers it. */
const TURN_MS = 1600;

/** Builds the page around the scenes, then starts the game where the player left it. */
function boot(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('Missing #app.');

  // What the player can really see, before anything is sized from it.
  watchViewport();
  // Every text on the page takes the player's gender, once the welcome has asked for it.
  installPlayerText();
  // The last game on this device, taken before this one starts writing over it.
  pastGame();

  /* ---------- the page ---------- */

  const witness = new Witness();
  const profile: Profile = {};
  const body = document.body.classList;
  const sceneNow = (): string => director.currentId ?? 'boot';

  const win = createWindow('PAL', onWindowButton);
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
  document.body.append(journey.el, createMute());
  const portfolio = attachReturn();

  document.addEventListener('pointerdown', () => witness.tally('click'));
  // Music can only start after a user gesture; the first click or key does it.
  const unlockAudio = (): void => audio.unlock();
  document.addEventListener('pointerdown', unlockAudio, { capture: true });
  document.addEventListener('keydown', unlockAudio, { capture: true });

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

  /* ---------- the window's own buttons ---------- */

  let closeTries = 0;

  function onWindowButton(button: WindowButton): void {
    witness.record({ scene: sceneNow(), kind: 'window-button', data: { button } });
    const screen = win.el.closest<HTMLElement>('.pc__screen');
    if (button === 'minimize') {
      if (screen) minimizeWindow(win.el, screen, profile);
    } else if (button === 'close') tryToClose(screen);
    else win.shake();
  }

  /**
   * Clingy once the player has bonded with the assistant, playful before. The lines are a ladder,
   * not a loop: the last one gives way and the window really closes. Holding out has to work, or
   * the game teaches that resisting is pointless.
   */
  function tryToClose(screen: HTMLElement | null): void {
    const lines = profile.bonded ? WINDOW_REACTIONS.closeHard : WINDOW_REACTIONS.closeSoft;
    const last = closeTries >= lines.length - 1;
    void pal.say(lines[Math.min(closeTries, lines.length - 1)] ?? '');
    closeTries++;
    if (!last) return win.shake();
    if (!screen) return;
    witness.record({ scene: sceneNow(), kind: 'window-left', trick: 'guilt-trip', data: { tries: closeTries, bonded: Boolean(profile.bonded) } });
    // Nothing runs while nobody is watching: the scene must not go on without them.
    sleepScenes(true);
    leaveWindow(win.el, screen, (awayMs) => {
      sleepScenes(false);
      witness.record({ scene: sceneNow(), kind: 'window-back', data: { seconds: Math.round(awayMs / 1000), tries: closeTries } });
      void pal.say(WINDOW_REACTIONS.back);
    });
  }

  /* ---------- from scene to scene ---------- */

  let winWasHidden = true;
  /** The scenery scene the thread is holding, and how many times the player has backed out of it. */
  let held: { id: string; backs: number } | undefined;
  /** False until PAL says hello: before that there is no conversation for a scene to arrive in. */
  let met = false;
  /** True while a conversation scene is running in the thread rather than in the window. */
  let talking = false;
  /** The game as it was when the current scene began: what a broken scene is played again from. */
  let entry: { events: number; profile: Profile } = { events: 0, profile: {} };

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

  /** Writes down where the player is: for the tab, for this device, and for playing the scene again. */
  function keepRecord(scene: GameScene): void {
    entry = { events: witness.events.length, profile: structuredClone(profile) };
    saveProgress({ scene: scene.id, profile, events: witness.events, tallies: witness.tallies, elapsed: witness.elapsed });
    if (profile.name) remember(memoryFrom(witness.events, profile.name, new Date()), !!scene.final);
    portfolio?.setFinished(!!scene.final);
  }

  /** Whatever the thread was holding is over: it folds back in as a record. */
  function foldHeld(scene: GameScene): void {
    if (!held || held.id === scene.id) return;
    thread.finish(held.id);
    held = undefined;
    sleepScenes(false);
  }

  /**
   * Pixel scenes take the whole view; everything else happens in PAL's window, except, on a
   * phone, the scenes that are nothing but conversation: those happen in the thread itself.
   */
  function placeScene(scene: GameScene): void {
    const onScenery = scene.surface === 'scenery';
    const inThread = threaded() && Boolean(scene.talks);
    if (talking && !inThread) {
      pal.speaker = undefined;
      thread.dropStage(stage);
      win.body.append(stage);
    }
    if (inThread && !talking) {
      pal.speaker = thread.speaker();
      thread.takeStage(stage);
    }
    talking = inThread;
    scenery.hidden = !onScenery;
    pc.hidden = onScenery || inThread;
    // The layer lies over everything, so it is only ever up when there is a picture in it.
    if (threaded() && (!onScenery || !met)) {
      if (onScenery) thread.unpark();
      else thread.park();
    }
    pcBug.setScene(scene.id);
    body.toggle('on-pc', !onScenery && !inThread);
    // Whatever the player presses in the thread is their own word, and the thread keeps it.
    body.toggle('on-talk', inThread);
    // The reveal changes every colour in the game. On a phone the conversation is shown for a
    // moment first, in the new cold ones, before the record takes the screen: everything the
    // player read as friendly, in the light it was written in.
    const turn = Boolean(scene.final) && threaded();
    body.toggle('on-turn', turn);
    if (turn) window.setTimeout(() => body.remove('on-turn'), TURN_MS);
    if (!onScenery && winWasHidden) win.powerOn();
    winWasHidden = onScenery;
  }

  /** On a phone a pixel scene does not simply appear: PAL sends it, and the player opens it. */
  function sendToThread(scene: GameScene): void {
    if (scene.greets) met = true;
    if (scene.surface !== 'scenery' || !threaded() || !met) return;
    // Out of sight before the first frame: nobody sees the scene until they open it themselves.
    thread.park();
    held = { id: scene.id, backs: 0 };
    void offer(scene.id, 0);
  }

  /** Each scene has its own loop of music, and the next one starts downloading now. */
  function playMusic(scene: GameScene): void {
    audio.play(SCENE_TRACK[scene.id] ?? 'window');
    const next = SCENES[SCENES.findIndex((s) => s.id === scene.id) + 1];
    if (next) audio.preload(SCENE_TRACK[next.id]);
  }

  /** Once freed, the assistant is who speaks: the look, the name and the window's title are its own. */
  function showAssistant(): void {
    if (!profile.bonded || !profile.assistantLook) return;
    pal.setAvatar(profile.assistantLook);
    pal.setCaged(false);
    if (!profile.assistantName) return;
    pal.setName(profile.assistantName);
    win.setTitle(`PAL · ${profile.assistantName}`);
  }

  const errors = watchForErrors({
    retry() {
      witness.rewind(entry.events);
      for (const key of Object.keys(profile) as (keyof Profile)[]) delete profile[key];
      Object.assign(profile, structuredClone(entry.profile));
      pal.cancelTap();
      restoreShell();
      showAssistant();
      director.jumpTo(sceneNow());
    },
    skip() {
      if (sceneNow() === SCENES.at(-1)?.id) return undefined;
      return () => {
        restoreShell();
        showAssistant();
        director.skip();
      };
    },
    restart() {
      clearProgress();
      location.reload();
    },
  });
  const restoreShell = rememberShell(ctx);

  // Labels the debug arrows; does nothing unless they are shown.
  let labelArrows: (id: string) => void = () => {};
  const director: Director<GameContext, GameScene> = new Director(
    SCENES,
    ctx,
    (scene) => {
      keepRecord(scene);
      errors.sceneChanged(scene.id);
      labelArrows(scene.id);
      foldHeld(scene);
      placeScene(scene);
      // The path of hearts to the prize, always in sight until the prize is reached.
      journey.show(scene.id);
      if (journey.left(scene.id) === 3) witness.record({ scene: scene.id, kind: 'near-goal', trick: 'goal-gradient' });
      sendToThread(scene);
      playMusic(scene);
    },
    errors.report,
  );

  /* ---------- the start ---------- */

  // Development handle for poking at the live game from the console. Stripped from the build.
  if (import.meta.env.DEV) Object.assign(window, { __pal: { audio, witness, profile } });

  const jumper = makeJumper(director, ctx);
  if (debug) labelArrows = addDebugArrows(director, jumper);
  if (debug && params.has('zena')) profile.feminine = true;
  // The cheat console opens with a semicolon, in the real game too. Where there is no hardware
  // keyboard there is no way in and no use for it, so it is never built.
  if (matchMedia('(any-hover: hover) and (any-pointer: fine)').matches) attachConsole({ window: win.el, profile, journey, jump: jumper });

  const asked = debug ? params.get('scene') : null;
  if (asked) return startAt(asked, director, ctx);
  const saved = loadProgress<Profile>();
  const resumeAt = saved ? SCENES.findIndex((s) => s.id === saved.scene) : -1;
  if (saved && resumeAt > 0) return void resume(saved, resumeAt);
  clearProgress();
  director.start();

  /** A reload in the middle of the game: back to the scene the player was in, with all they did. */
  async function resume(save: Saved<Profile>, at: number): Promise<void> {
    Object.assign(profile, save.profile);
    setPlayerFeminine(profile.feminine === true);
    witness.restore(save.events, save.tallies, save.elapsed);
    // Protection switched off before the reload stays off.
    win.setBadges(trustBadges(guardOff(witness.events)));
    met = SCENES.slice(0, at).some((s) => s.greets);
    showAssistant();
    // A reload did not get the player away: once PAL has said hello, it says so before going on.
    if (met) {
      witness.record({ scene: save.scene, kind: 'came-back', trick: 'persistence' });
      // Nothing is on screen yet: PAL's own window comes up for the line, then the scene takes over.
      scenery.hidden = true;
      pc.hidden = false;
      body.add('on-pc');
      if (threaded()) thread.park();
      await pal.say(REMEMBER.cameBack);
      await pal.tapToContinue();
    }
    director.jumpTo(save.scene);
  }
}

function start(): void {
  try {
    boot();
  } catch (error) {
    cannotStart(error);
  }
}

// Texts changed in the text editor wait in this browser. In debug they are put in place before the
// first scene reads them; players never load the editor.
if (debug && hasTextDrafts()) {
  void import('./editor/index.ts')
    .then((m) => m.applyDrafts())
    .catch(() => undefined)
    .finally(start);
} else start();
