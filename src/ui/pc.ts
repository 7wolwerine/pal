import { audio } from '../audio/engine.ts';
import { DESK } from '../content/intro.ts';
import { px } from '../pixel/stage.ts';
import { desktop, paintWallpaper, pokeWallpaper, wallClock, type WallpaperHit } from '../pixel/wallpaper.ts';
import {
  CASE_AT,
  CASE_SIZE,
  CAGE_SIZE,
  KEYBOARD_SIZE,
  MUG_SIZE,
  KEY_COLUMNS,
  KEY_ROWS,
  keyAt,
  paintCase,
  paintDriveSide,
  paintFan,
  paintHamsterCage,
  paintKeyboard,
  paintMouse,
  paintMug,
  paintNote,
  paintTuneNote,
  type HamsterMood,
} from '../scenes/desk/art.ts';
import { TunePlayer, type Tune } from '../scenes/desk/model.ts';
import { h, prefersReducedMotion } from './dom.ts';
import { PC_BIG } from './pc-layout.ts';
import { GUTTER, layoutPc, type Box, type PcLayout } from './pc-layout.ts';
import { Speech } from './speech.ts';

/** The desk scene's own colours. */
const ROOM = {
  wall: '#f3e3c7',
  stripe: '#ecd8b8',
  desk: '#b98556',
  deskLight: '#cf9a6a',
  deskDark: '#a06f44',
  bezel: '#3b3a44',
  bezelDark: '#2f2e37',
  glass: '#101016',
  yellow: '#ffd23f',
} as const;
const LAMPS = ['#5dcaa5', '#ffd23f', '#ed93b1', '#7fb2e5'] as const;
const NOTE_COLOURS = ['#ed93b1', '#7fb2e5', '#5dcaa5', '#ffd23f'] as const;
/** The keyboard's tune, the same as at the desk. */
const TUNE: Tune = [72, 76, 79, 76, 81, 79, 76, 74, 72, 74, 77, 81, 79, 76, 74, 72];
const HAMSTER_MOODS: readonly HamsterMood[] = ['look', 'cheeks', 'fast', 'run'];
/** About twelve pictures a second is plenty for drifting clouds and a turning fan. */
const FRAME_MS = 80;
const ERROR_MS = 2800;

/** In the desk scene the drive sits in the upper port of a case standing at `CASE_AT`; these are from there. */
const DRIVE_IN_PORT = { x: 116, y: 55 };
const PORT_EDGE = 131;
const POWER = { x: 8, y: 19, w: 13, h: 13 };
const TRAY = { x: 3, y: 3, w: 24, h: 9 };
const VENT = { x: 3, y: 53, w: 24, h: 10 };

interface FloatingNote {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly kind: number;
}

interface Hotspot {
  readonly el: HTMLButtonElement;
  /** Where it goes in this layout, or nothing when the thing is not on the desk (a phone). */
  readonly rect: (L: PcLayout) => Box | undefined;
}

/**
 * The computer the player plugged the drive into. Every scene that happens in
 * PAL's window happens on this computer's screen, and it is the very desk of
 * the desk scene, in the same pixels: the striped wall, the monitor with the
 * living desktop (the same `desktop`, so day or night carries over), the case
 * with the pink drive still in its port and the hamster on top, keyboard,
 * mouse, fan and mug. It all still answers clicks, and the computer still
 * cannot be switched off. Only the glass is bigger, so the window fits in it,
 * and its size depends on the page alone: the window never makes it grow.
 */
export function createPc(win: HTMLElement): HTMLElement {
  const motion = !prefersReducedMotion();
  const room = h('canvas', { class: 'pc__room', attrs: { 'aria-hidden': 'true' } });
  const paper = h('canvas', { class: 'pc__wallpaper', attrs: { 'aria-hidden': 'true' } });
  const glass = h('button', { class: 'pc__glass', attrs: { type: 'button', 'aria-label': DESK.glassLabel } }, paper);
  // The taskbar is painted with the wallpaper; this only holds the minimised window's button over it.
  const taskbar = h('div', { class: 'pc__taskbar' }, h('span', { class: 'pc__start' }));
  const errors = h('div', { class: 'pc__errors' });
  const screen = h('div', { class: 'pc__screen' }, glass, win, taskbar, errors);
  const monitor = h('div', { class: 'pc__monitor' }, screen);
  const tower = h('div', { class: 'pc__tower', attrs: { 'aria-hidden': 'true' } });
  const pc = h('div', { class: 'pc' }, room, monitor, tower);

  const roomG = room.getContext('2d');
  const paperG = paper.getContext('2d');

  let L = layoutPc(viewW(), viewH());
  const started = performance.now();
  const now = (): number => performance.now() - started;

  /* ---------- little thoughts and system errors ---------- */

  let speech: Speech | undefined;
  let speechTimer = 0;
  /** A thought in a bubble over `at` (picture pixels of the desk). */
  function think(text: string, at: { x: number; y: number; w: number }): void {
    if (!text) return;
    speech?.stop();
    window.clearTimeout(speechTimer);
    const mine = new Speech(pc, L.w, L.h);
    speech = mine;
    void mine.say(text, () => ({ x: at.x + at.w / 2, y: at.y }), { who: 'hero' });
    // The bubble fades by itself; then its follower is stopped too, so nothing runs for nothing.
    speechTimer = window.setTimeout(() => {
      mine.stop();
      if (speech === mine) speech = undefined;
    }, 2600 + text.length * 85);
  }

  const counters = new Map<string, number>();
  const count = (key: string): number => {
    const n = counters.get(key) ?? 0;
    counters.set(key, n + 1);
    return n;
  };
  const next = (key: string, lines: readonly string[]): string => lines[count(key) % lines.length] ?? '';

  let errorTimer = 0;
  function systemError(text: string): void {
    const toast = h('p', { class: 'desk__error', attrs: { role: 'status' } }, h('span', { class: 'desk__error-x', text: '×', attrs: { 'aria-hidden': 'true' } }), h('span', { text }));
    errors.replaceChildren(toast);
    window.clearTimeout(errorTimer);
    errorTimer = window.setTimeout(() => toast.remove(), ERROR_MS);
  }

  /* ---------- the desktop on the glass ---------- */

  glass.addEventListener('click', (event) => {
    const box = paper.getBoundingClientRect();
    const keyboardClick = event.clientX === 0 && event.clientY === 0;
    const fx = keyboardClick || !box.width ? 0.5 : (event.clientX - box.left) / box.width;
    const fy = keyboardClick || !box.height ? 0.5 : (event.clientY - box.top) / box.height;
    const wasNight = desktop.night;
    const hit = pokeWallpaper(desktop, fx, fy, now(), { drive: true, bar: L.paper.bar });
    answer(hit, wasNight, { x: L.glass.x + fx * L.glass.w, y: L.glass.y + fy * L.glass.h, w: 0 });
    redraw();
  });

  /** The sound for what was hit on the desktop, and now and then a thought about it (as at the desk). */
  function answer(hit: WallpaperHit, wasNight: boolean, at: { x: number; y: number; w: number }): void {
    if (!hit) return;
    const lines = DESK.thoughts.desktop;
    const muse = (key: string, pool: readonly string[]): void => {
      const n = count(`desktop:${key}`);
      if (n % 4 === 0) think(pool[(n / 4) % pool.length] ?? '', at);
    };
    const g = L.glass;
    if (hit === 'clock' || hit === 'start') at = { x: at.x, y: g.y + g.h - L.bar - 1, w: 0 };
    if (hit === 'tree') at = { x: at.x, y: g.y + Math.round(g.h * 0.26), w: 0 };
    switch (hit) {
      case 'sun':
      case 'moon':
        audio.click(84, 0.3);
        window.setTimeout(() => audio.click(88, 0.3), 110);
        at = { x: at.x, y: g.y + 3, w: 0 };
        return muse(hit, lines[hit]);
      case 'water':
        audio.click(62, 0.25);
        window.setTimeout(() => audio.click(69, 0.15), 70);
        return;
      case 'fish':
        audio.boing(0.3);
        return think(next('desktop:fish', lines.fish), at);
      case 'sky':
        audio.click(wasNight ? 96 : 76, 0.25);
        return wasNight ? muse('star', lines.star) : muse('sky', lines.sky);
      case 'mountain':
        audio.click(57, 0.35);
        window.setTimeout(() => audio.click(57, 0.18), 260);
        window.setTimeout(() => audio.click(57, 0.08), 520);
        return muse('mountain', lines.mountain);
      case 'tree':
        audio.click(50, 0.25);
        return wasNight ? muse('owl', lines.owl) : muse('tree', lines.tree);
      case 'meadow':
        audio.click(88, 0.22);
        return muse('meadow', lines.meadow);
      case 'folder':
        audio.click(72, 0.35);
        return muse('folder', lines.folder);
      case 'bin':
        audio.crunch();
        return muse('bin', lines.bin);
      case 'drive':
        audio.click(91, 0.3);
        return muse('drive', lines.drive);
      case 'pal':
        audio.click(84, 0.3);
        return muse('pal', lines.pal);
      case 'switch':
        audio.click(desktop.night ? 67 : 79, 0.35);
        return think(DESK.thoughts.night[desktop.night ? 0 : 1], at);
      case 'start':
        audio.click(64, 0.35);
        return muse('start', lines.start);
      case 'clock':
        audio.click(96, 0.2);
        return muse('clock', lines.clock);
      default:
        // one of the old programs: it only complains
        audio.click(40, 0.5);
        window.setTimeout(() => audio.click(38, 0.4), 120);
        systemError(DESK.retro[hit]);
    }
  }

  /* ---------- the things on the desk ---------- */

  const spots: Hotspot[] = [];
  function spot(label: string, rect: Hotspot['rect'], onClick: (event: MouseEvent, el: HTMLButtonElement) => void): HTMLButtonElement {
    const el = h('button', { class: 'scene__hotspot pc__spot', attrs: { type: 'button', 'aria-label': label } });
    el.addEventListener('click', (event) => {
      onClick(event, el);
      redraw();
    });
    spots.push({ el, rect });
    pc.append(el);
    return el;
  }
  const rectOf = (el: HTMLElement): Box => {
    const found = spots.find((s) => s.el === el)?.rect(L);
    return found ?? { x: 0, y: 0, w: 0, h: 0 };
  };
  const up = (n: number): number => Math.round(n * PC_BIG);
  const caseBox = (r: Box) => (l: PcLayout): Box | undefined =>
    l.tower ? { x: l.tower.x + up(r.x), y: l.tower.y + up(r.y), w: up(r.w), h: up(r.h) } : undefined;

  // The power button: it reacts, but the computer is busy with something and will not switch off.
  const power = spot(DESK.powerLabel, caseBox(POWER), () => {
    audio.click(50, 0.3);
    think(DESK.thoughts.stuck, rectOf(power));
  });

  let trayOpen = false;
  let trayAt: number | undefined;
  const tray = spot(DESK.trayLabel, caseBox(TRAY), () => {
    trayOpen = !trayOpen;
    trayAt = now();
    audio.latch();
    think(next('tray', DESK.thoughts.tray), rectOf(tray));
  });

  let dustAt: number | undefined;
  const vent = spot(DESK.ventLabel, caseBox(VENT), () => {
    dustAt = now();
    audio.click(43, 0.3);
    think(next('vent', DESK.thoughts.vent), rectOf(vent));
  });

  // Boo the hamster: stops and looks, stuffs his cheeks, sprints, and goes back to his round.
  let hamster: HamsterMood = 'run';
  let hamsterAt = 0;
  let wheel = 0;
  let wheelSpeed = 1;
  const cage = spot(DESK.cageLabel, (l) => (l.cage ? { x: l.cage.x, y: l.cage.y, w: up(CAGE_SIZE.w), h: up(CAGE_SIZE.h) } : undefined), () => {
    hamster = HAMSTER_MOODS[count('hamster') % HAMSTER_MOODS.length] ?? 'run';
    hamsterAt = now();
    audio.click(hamster === 'fast' ? 98 : 94, 0.2);
    if (hamster === 'cheeks') window.setTimeout(() => audio.click(60, 0.15), 200);
    const r = rectOf(cage);
    // Under the cage, so the bubble does not hide him.
    think(next(`hamster:${hamster}`, DESK.thoughts.hamster[hamster]), { x: r.x - 6, y: r.y + r.h + 2, w: r.w });
  });

  // The keyboard plays a tune, one note for every click.
  const tune = new TunePlayer(TUNE);
  const pressed = new Set<number>();
  const floating: FloatingNote[] = [];
  const keyboard = spot(DESK.keyboardLabel, (l) => (l.keyboard ? { x: l.keyboard.x, y: l.keyboard.y, w: KEYBOARD_SIZE.w, h: KEYBOARD_SIZE.h } : undefined), (event, el) => {
    const box = el.getBoundingClientRect();
    const random = (event.clientX === 0 && event.clientY === 0) || !box.width;
    const fx = random ? Math.random() : (event.clientX - box.left) / box.width;
    const fy = random ? Math.random() : (event.clientY - box.top) / box.height;
    const key = keyAt(fx, fy);
    const note = tune.next();
    // the key under the finger and two more, as if a whole hand had landed
    const all = KEY_COLUMNS * KEY_ROWS;
    const hand = [key, (key + 2 + (note % 3)) % all, (key + KEY_COLUMNS - 1) % all];
    for (const k of hand) pressed.add(k);
    window.setTimeout(() => {
      for (const k of hand) pressed.delete(k);
      redraw();
    }, 170);
    audio.click(note, 0.5);
    window.setTimeout(() => audio.click(note + 12, 0.18), 60);
    const r = rectOf(keyboard);
    floating.push({ x: r.x + fx * r.w - 2, y: r.y - 3, at: now(), kind: tune.played });
    if (floating.length > 8) floating.shift();
    if (tune.played % TUNE.length === 0) think(next('keyboard', DESK.thoughts.keyboard), r);
  });

  let mouseAt: number | undefined;
  const mouse = spot(DESK.mouseLabel, (l) => (l.mouse ? { x: l.mouse.x - 2, y: l.mouse.y - 2, w: 10, h: 10 } : undefined), () => {
    mouseAt = now();
    audio.click(93, 0.25);
    think(next('mouse', DESK.thoughts.mouse), rectOf(mouse));
  });

  let lamp = 0;
  const led = spot(DESK.lampLabel, (l) => ({ x: l.lamp.x - 3, y: l.lamp.y - 2, w: 8, h: 6 }), () => {
    lamp = (lamp + 1) % LAMPS.length;
    audio.click(81 + lamp * 2, 0.25);
    think(DESK.thoughts.lamp[lamp] ?? '', rectOf(led));
  });

  let fanTurn = 0.4;
  let fanSpeed = 1;
  let fanBoostAt: number | undefined;
  const fan = spot(DESK.fanLabel, (l) => (l.fan ? { x: Math.max(0, l.fan.x), y: l.fan.y, w: 19 - Math.max(0, -l.fan.x), h: 30 } : undefined), () => {
    fanBoostAt = now();
    audio.click(55, 0.2);
    think(next('fan', DESK.thoughts.fan), rectOf(fan));
  });

  // The mug: its words are too small to read, so a click (or the mouse over it) holds them up.
  let mugTimer = 0;
  const mug = spot(DESK.mugLabel, (l) => (l.mug ? { x: l.mug.x - 1, y: l.mug.y - 1, w: up(MUG_SIZE.w) + 2, h: up(MUG_SIZE.h) + 2 } : undefined), (_event, el) => {
    el.classList.add('is-read');
    audio.click(70, 0.25);
    think(DESK.thoughts.mug, rectOf(mug));
    window.clearTimeout(mugTimer);
    mugTimer = window.setTimeout(() => el.classList.remove('is-read'), 6000);
  });
  mug.classList.add('desk__mug');
  mug.append(h('span', { class: 'desk__mugtag', text: DESK.mugWords, attrs: { 'aria-hidden': 'true' } }));

  const note = spot(DESK.noteLabel, (l) => ({ x: l.note.x - 2, y: Math.max(0, l.note.y - 1), w: 13, h: 11 }), () => {
    audio.click(86, 0.2);
    const r = rectOf(note);
    think(next('note', DESK.thoughts.note), { x: r.x, y: r.y + r.h + 1, w: r.w });
  });

  /* ---------- painting ---------- */

  let clock = wallClock();
  let clockAt = -Infinity;
  let last = 0;

  function paint(): void {
    const t = now();
    const dt = Math.min(200, t - last);
    last = t;
    if (t - clockAt > 1000) {
      clockAt = t;
      clock = wallClock();
    }
    // the wheel and the fan keep their own pace
    if (hamster !== 'run' && t - hamsterAt > (hamster === 'fast' ? 3200 : 2600)) hamster = 'run';
    const wheelTarget = hamster === 'fast' ? 2.6 : hamster === 'run' ? 1 : 0;
    wheelSpeed += (wheelTarget - wheelSpeed) * Math.min(1, dt / 220);
    if (motion) wheel += (dt / 160) * wheelSpeed;
    const boost = fanBoostAt !== undefined && t - fanBoostAt < 1600;
    fanSpeed += ((boost ? 2.4 : 1) - fanSpeed) * Math.min(1, dt / 500);
    if (motion) fanTurn += (dt / 40) * fanSpeed;

    if (paperG) {
      paintWallpaper(paperG, 0, 0, L.paper.w, L.paper.h, { drive: true, live: desktop, clock, t, still: !motion, bar: L.paper.bar });
    }
    if (roomG) paintRoom(roomG, t);
  }

  /**
   * Draws a desk sprite a third over size: onto its own canvas at the size it was
   * drawn, then blown up by nearest neighbour, so its pixels stay square.
   */
  const scratch = document.createElement('canvas');
  function over(g: CanvasRenderingContext2D, w: number, h: number, x: number, y: number, draw: (cg: CanvasRenderingContext2D) => void): void {
    scratch.width = w;
    scratch.height = h;
    const cg = scratch.getContext('2d');
    if (!cg) return;
    draw(cg);
    const smooth = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    g.drawImage(scratch, 0, 0, w, h, x, y, Math.round(w * PC_BIG), Math.round(h * PC_BIG));
    g.imageSmoothingEnabled = smooth;
  }

  function paintRoom(g: CanvasRenderingContext2D, t: number): void {
    const blink = motion ? Math.floor(t / 400) % 2 === 0 : true;
    const { bezel, glass: gl, deskTop, deskBack } = L;
    g.clearRect(0, 0, L.w, L.h);
    px(g, ROOM.wall, 0, 0, L.w, deskBack);
    for (let x = 4; x < L.w; x += 12) px(g, ROOM.stripe, x, 0, 2, deskBack);
    // The desk carries on behind the monitor: its back edge is level with the middle of the taskbar.
    px(g, ROOM.desk, 0, deskBack, L.w, L.h - deskBack);
    px(g, ROOM.deskLight, 0, deskBack, L.w, 1);
    if (deskTop > deskBack) px(g, ROOM.deskLight, 0, deskTop, L.w, 1);
    px(g, ROOM.deskDark, 0, L.h - 2, L.w, 2);

    // The monitor on its stand.
    const cx = Math.round(bezel.x + bezel.w / 2);
    const chin = bezel.y + bezel.h;
    px(g, ROOM.bezelDark, cx - 7, chin, 14, 6);
    px(g, ROOM.bezelDark, cx - 17, chin + 6, 34, 3);
    px(g, ROOM.bezel, bezel.x, bezel.y, bezel.w, bezel.h);
    px(g, ROOM.glass, gl.x, gl.y, gl.w, gl.h);
    px(g, LAMPS[lamp] ?? LAMPS[0], L.lamp.x, L.lamp.y, 2, 2);
    paintNote(g, L.note.x, L.note.y);

    if (L.keyboard) paintKeyboard(g, L.keyboard.x, L.keyboard.y, pressed);
    if (L.mouse) {
      const nudge = mouseAt === undefined ? 1 : Math.min(1, (t - mouseAt) / 420);
      paintMouse(g, L.mouse.x + Math.round(Math.sin(nudge * Math.PI * 2) * 2 * (1 - nudge)), L.mouse.y);
    }
    if (L.fan) paintFan(g, L.fan.x, L.fan.y, motion ? t : 0, true, fanTurn);
    if (L.mug) over(g, MUG_SIZE.w, MUG_SIZE.h, L.mug.x, L.mug.y, (cg) => paintMug(cg, 0, 0));

    if (L.tower) {
      const move = trayAt === undefined ? 1 : Math.min(1, (t - trayAt) / 320);
      over(g, CASE_SIZE.w, CASE_SIZE.h, L.tower.x, L.tower.y, (cg) => {
        paintCase(cg, 0, 0, { blink, tray: trayOpen ? move : 1 - move, dust: dustAt === undefined ? undefined : t - dustAt });
        // The drive is still in the port, as it was left: drawn where the desk scene draws it.
        cg.save();
        cg.translate(-CASE_AT.x, -CASE_AT.y);
        paintDriveSide(cg, DRIVE_IN_PORT.x, DRIVE_IN_PORT.y, PORT_EDGE);
        if (blink) px(cg, ROOM.yellow, DRIVE_IN_PORT.x + 11, DRIVE_IN_PORT.y + 2, 1, 1);
        cg.restore();
      });
    }
    if (L.cage) {
      const step = Math.floor(t / (hamster === 'fast' ? 70 : hamster === 'cheeks' ? 220 : 130));
      over(g, CAGE_SIZE.w, CAGE_SIZE.h, L.cage.x, L.cage.y, (cg) => paintHamsterCage(cg, 0, 0, { angle: wheel, mood: hamster, step }));
    }

    // notes floating up from the keyboard
    for (const n of floating) {
      const u = (t - n.at) / 1100;
      if (u >= 1 || u < 0) continue;
      g.globalAlpha = Math.min(1, (1 - u) * 1.6);
      paintTuneNote(g, n.x + Math.sin(u * 5 + n.kind) * 2, n.y - u * 16, n.kind, NOTE_COLOURS[n.kind % NOTE_COLOURS.length] ?? '#ed93b1');
      g.globalAlpha = 1;
    }
  }

  /* ---------- size ---------- */

  /**
   * The height the layout is drawn for. On a phone the on-screen keyboard makes the page
   * shorter (but not narrower) while a field is being typed in: the computer keeps its size
   * then, instead of shrinking and jumping under the player's thumb.
   */
  let laidW = 0;
  let laidH = 0;
  const typing = (): boolean => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable);
  };

  /*
   * Centring an odd height in an even one (or the other way about) puts the whole computer on
   * half a pixel, and then its window's bottom border is drawn across two rows of pixels and
   * comes out as a pale line under the frame. Nothing above can help: the half comes from the
   * centring itself. So after each layout the frame is nudged back onto the pixel grid.
   */
  function snap(): void {
    pc.style.transform = '';
    const top = pc.getBoundingClientRect().top;
    const off = top - Math.round(top);
    if (off) pc.style.transform = `translateY(${-off}px)`;
  }

  function relayout(): void {
    const w = viewW();
    const h = viewH();
    const keyboard = typing() && w === laidW && h < laidH;
    if (!keyboard) laidH = h;
    laidW = w;
    L = layoutPc(w, laidH);
    const s = L.s;
    const css = (n: number): string => `${Math.round(n * s * 100) / 100}px`;
    pc.dataset.mode = L.mode;
    const set = (name: string, value: string): void => pc.style.setProperty(name, value);
    set('--pc-s', `${s}px`);
    set('--pc-w', css(L.w));
    set('--pc-h', css(L.h));
    set('--pc-mx', css(L.bezel.x));
    set('--pc-my', css(L.bezel.y));
    set('--pc-mw', css(L.bezel.w));
    set('--pc-mh', css(L.bezel.h));
    set('--pc-gx', css(L.glass.x - L.bezel.x));
    set('--pc-gy', css(L.glass.y - L.bezel.y));
    set('--pc-gw', css(L.glass.w));
    set('--pc-gh', css(L.glass.h));
    set('--pc-bar', css(L.bar));
    set('--pc-u', css(L.u));
    set('--pc-start', css(L.start));
    set('--pc-win-left', `${L.win.left}px`);
    set('--pc-win-top', `${L.win.top}px`);
    set('--pc-win-bottom', `${L.win.bottom}px`);
    set('--pc-win-h', `${L.win.height}px`);
    set('--pc-win-w', `${L.win.width}px`);
    set('--win-zoom', String(L.win.zoom));
    // The pixel scenes take the same width, so stepping from one surface to the other is not a
    // change of size. It goes on the document, because a scenery scene is not inside the frame.
    document.documentElement.style.setProperty('--surface-w', `${L.win.width}px`);
    frameSize = { w: Math.round(L.w * s), h: Math.round(L.h * s), mode: L.mode };
    // The minimised window's tab: as tall as the painted Start button, the same gap under it.
    set('--pc-start-h', css((L.paper.bar - 3) * L.paper.zoom));
    set('--pc-start-gap', css(L.paper.zoom));
    if (L.tower && L.cage) {
      set('--pc-tx', css(L.tower.x));
      set('--pc-ty', css(L.cage.y));
      set('--pc-tw', css(CASE_SIZE.w));
      set('--pc-th', css(CASE_SIZE.h + CAGE_SIZE.h));
    }
    tower.hidden = !L.tower;
    room.width = L.w;
    room.height = L.h;
    paper.width = L.paper.w;
    paper.height = L.paper.h;
    for (const g of [roomG, paperG]) if (g) g.imageSmoothingEnabled = false;
    for (const { el, rect } of spots) {
      const r = rect(L);
      el.hidden = !r;
      if (!r) continue;
      el.style.left = `${(r.x / L.w) * 100}%`;
      el.style.top = `${(r.y / L.h) * 100}%`;
      el.style.width = `${(r.w / L.w) * 100}%`;
      el.style.height = `${(r.h / L.h) * 100}%`;
    }
    // Only while it is seen: the desktop is shared, and painting it here measures it for the PC.
    if (visible()) paint();
    requestAnimationFrame(snap);
  }

  /* ---------- running only while it can be seen ---------- */

  let frame = 0;
  let painted = 0;
  const visible = (): boolean =>
    !pc.hidden && pc.isConnected && document.visibilityState !== 'hidden' && document.documentElement.dataset.theme !== 'revealed';
  const tick = (time: number): void => {
    frame = 0;
    if (!visible()) return;
    if (time - painted >= FRAME_MS) {
      painted = time;
      paint();
    }
    frame = requestAnimationFrame(tick);
  };
  const wake = (): void => {
    if (!frame && visible()) frame = requestAnimationFrame(tick);
  };
  /** Paints at once after a click, without waiting for the next of the slow frames. */
  function redraw(): void {
    if (!visible()) return;
    painted = performance.now();
    paint();
  }

  new MutationObserver(wake).observe(pc, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(wake).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', wake);
  let resizing = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => {
      relayout();
      wake();
    });
  });
  /**
   * Once the on-screen keyboard is up, the field being typed in and its answers (the whole form:
   * send and decline too) are brought into the part of the page the keyboard leaves visible. The
   * computer keeps its size meanwhile (see `relayout`); only the page scrolls, and only as far as
   * needed. If the form is taller than what is left, the field itself goes to the top.
   */
  function showTyping(): void {
    const el = document.activeElement;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !pc.contains(el)) return;
    if (pc.dataset.mode === 'full') return;
    const view = window.visualViewport;
    const top = view ? view.offsetTop : 0;
    const height = view ? view.height : window.innerHeight;
    const margin = 12;
    const block = (el.form ?? el).getBoundingClientRect();
    const field = el.getBoundingClientRect();
    const behavior: ScrollBehavior = motion ? 'smooth' : 'auto';
    const fits = block.height <= height - margin * 2;
    const want = fits ? block : field;
    if (want.bottom > top + height - margin) window.scrollBy({ top: (fits ? want.bottom - (top + height - margin) : want.top - top - margin), behavior });
    else if (want.top < top + margin) window.scrollBy({ top: want.top - top - margin, behavior });
  }
  let typingTimer = 0;
  const soon = (ms: number): void => {
    window.clearTimeout(typingTimer);
    typingTimer = window.setTimeout(showTyping, ms);
  };
  document.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) soon(350);
  });
  // The keyboard coming up (or the browser's bars moving) changes what is visible, not the page.
  window.visualViewport?.addEventListener('resize', () => soon(60));
  relayout();
  // The frame is put on the page after this returns.
  requestAnimationFrame(wake);
  return pc;
}

/** The computer's frame as last laid out, in CSS pixels inside its border. */
let frameSize: { w: number; h: number; mode: string } | undefined;

/** The size of the computer's frame: the picture scenes take the same one (src/pixel/frame.ts). */
export function pcFrame(): { w: number; h: number; mode: string } | undefined {
  return frameSize;
}

/**
 * Room the page's padding takes beyond the layout's own gutters: the safe areas of a phone with a
 * notch or a home bar (the page pads itself out of them), measured rather than guessed.
 */
function extraPadding(): { x: number; y: number } {
  const app = document.getElementById('app');
  if (!app) return { x: 0, y: 0 };
  const cs = getComputedStyle(app);
  const px = (v: string): number => Number.parseFloat(v) || 0;
  return {
    x: Math.max(0, px(cs.paddingLeft) + px(cs.paddingRight) - 2 * GUTTER),
    y: Math.max(0, px(cs.paddingTop) + px(cs.paddingBottom) - 2 * GUTTER),
  };
}

/** The page's width without its scrollbar and the safe areas at its sides. */
function viewW(): number {
  return (document.documentElement.clientWidth || window.innerWidth) - extraPadding().x;
}

/** The page's height without the safe areas at its top and bottom. */
function viewH(): number {
  return window.innerHeight - extraPadding().y;
}
