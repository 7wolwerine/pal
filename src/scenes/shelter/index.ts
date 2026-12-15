import { audio } from '../../audio/engine.ts';
import { SHELTER, type ShelterPath, type TaskId } from '../../content/shelter.ts';
import type { RoleId } from '../../content/roles.ts';
import { gendered, lean, type GameScene } from '../../game.ts';
import { kindlyAsked, kindlyObeyed } from '../../core/kindly.ts';
import { PixelStage } from '../../pixel/stage.ts';
import { h, prefersReducedMotion, sleep } from '../../ui/dom.ts';
import { Speech, readMs } from '../../ui/speech.ts';
import { sprite, type SpriteId } from '../../ui/sprites.ts';
import { framed } from '../../pixel/frame.ts';
import { isUpright, uprightRatio } from '../../ui/upright.ts';
import { CAVE_RECT, GROUND_Y, HUT_RECT, SPOT, STAGE_H, STAGE_W, paintShelter, paintTwinkle } from './art.ts';
import { FLOOR_Y, INSIDE_RECTS, INSIDE_SPOT, insideRect, paintInside, paintWorn, type Flop } from './inside.ts';
import { tallLayout } from './layout.ts';
import { ShelterModel } from './model.ts';

const SCENE = 'shelter';
const HINT_AFTER_MS = 4000;
const SIZE = 24;
const WALK_PX_PER_MS = 0.03;

/** How often the cold, sick assistant says how bad it is, in ms. */
const SICK_EVERY_MS = 7000;

/**
 * Out of the water and into the cold. The soaked assistant needs shelter and
 * the player picks where: a hut or a cave. Inside, the blizzard keeps raging
 * outside (it never stops) and the assistant is cold and sick. Three jobs:
 * make it safe, make it warm, find something dry to wear. Every job can be
 * done properly or in a silly way; the silly way flops, the assistant bears
 * it bravely, and the player tries harder. Warm at last, it asks them to stay.
 */
export const shelter: GameScene = {
  id: SCENE,
  surface: 'scenery',
  mount(ctx, done) {
    const motion = !prefersReducedMotion();
    // In a computer's frame: more sky, more snow and more wall round the same hut and cave. On a
    // phone held upright it is laid out again, tall: see layout.ts.
    const tall = isUpright() ? tallLayout(uprightRatio()) : undefined;
    const frame = tall
      ? { w: tall.w, h: tall.h, k: undefined, origin: { x: 0, y: 0 }, view: { x: 0, y: 0, w: tall.w, h: tall.h } }
      : framed(STAGE_W, STAGE_H, 0.3);
    const hutRect = tall?.hutRect ?? HUT_RECT;
    const caveRect = tall?.caveRect ?? CAVE_RECT;
    const wide = tall?.w ?? STAGE_W;
    const stage = new PixelStage(frame.w, frame.h, SHELTER.sceneLabel, frame.k, frame.origin);
    ctx.scenery.replaceChildren(stage.el);
    // Outside it stands between the hut and the cave, so close that its words cannot miss them both:
    // a click on a bubble that is not waiting goes to whatever is under it.
    const speech = new Speech(stage.el, frame.w, frame.h, { through: true, origin: frame.origin });
    const masculine = gendered(ctx.profile, 'm', 'f') === 'm';
    const look: SpriteId = ctx.profile.assistantLook ?? 'pal';
    const avatar = sprite(look);
    const startedAt = performance.now();

    let alive = true;
    let model: ShelterModel | undefined;
    let x: number = tall?.start.x ?? SPOT.start;
    /** The line its feet are on outside: one line when wide; upright the path climbs to the cave. */
    let y: number = tall?.start.ground ?? GROUND_Y;
    let walk: { from: { x: number; y: number }; to: { x: number; y: number }; at: number; ms: number } | undefined;
    let warmth = 0;
    let flop: Flop | undefined;
    let knock: { id: TaskId; at: number } | undefined;
    let finished = false;
    let actedAt = 0;
    let now = 0;
    let menu: HTMLElement | undefined;
    /** Inside the chosen place, once the assistant has gone in. */
    let inside = false;
    let lastSick = 0;
    let sickLine = 0;

    const ground = (): number => (inside && model ? (tall?.inside[model.path].ground ?? FLOOR_Y) : y);
    const head = (): { x: number; y: number } => ({ x: x + SIZE / 2, y: ground() - SIZE });
    /**
     * Upright the picture fills the phone, so the answers cannot stand under it: they lie over the
     * room, big enough for a thumb, and end above the words over the assistant's head.
     */
    const tallMenuFloor = (height: number): number => ground() - SIZE - 34 - height;
    const say = (text: string, tap = false): Promise<void> => speech.say(text, head, { who: 'pal', tap });
    const acted = (): void => {
      actedAt = now;
    };

    void say(SHELTER.cold(masculine));

    const hut = stage.hotspot(hutRect, SHELTER.hutLabel, () => choose('hut'));
    const cave = stage.hotspot(caveRect, SHELTER.caveLabel, () => choose('cave'));

    const taskSpots = new Map<TaskId, HTMLButtonElement>();
    for (const id of Object.keys(INSIDE_RECTS) as TaskId[]) {
      const spot = stage.hotspot(insideRect(id, tall), SHELTER.tasks[id].label, () => onTask(id));
      spot.hidden = true;
      taskSpots.set(id, spot);
    }

    async function choose(path: ShelterPath): Promise<void> {
      if (model) return;
      acted();
      hut.hidden = true;
      cave.hidden = true;
      model = new ShelterModel(
        path,
        SHELTER.plan[path].map((id) => ({ id, knocks: SHELTER.tasks[id].knocks })),
      );
      lean(ctx.profile, path === 'hut' ? 'fixer' : 'loner');
      ctx.witness.record({ scene: SCENE, kind: 'shelter', data: { path } });
      audio.click(72, 0.3);
      void say(SHELTER.chose[path]);
      const to = tall ? { x: tall.spots[path].x, y: tall.spots[path].ground } : { x: SPOT[path], y };
      walk = { from: { x, y }, to, at: now, ms: Math.hypot(to.x - x, to.y - y) / WALK_PX_PER_MS };
      // A short walk to the cave must not take the line away with it: inside, a new one starts.
      await sleep(Math.max(walk.ms + 200, readMs(SHELTER.chose[path])));
      if (!alive) return;
      // In through the door: the view goes inside, the storm stays outside the window.
      stage.el.classList.add('shelter--enter');
      await sleep(motion ? 260 : 0);
      if (!alive) return;
      inside = true;
      walk = undefined;
      x = tall?.inside[path].x ?? INSIDE_SPOT[path];
      lastSick = now;
      stage.el.classList.remove('shelter--enter');
      // Inside, its words keep to the bare wall over its head, clear of every job in the room.
      // Upright the jobs stand against the back wall and on the floor in front; its words go over its head.
      speech.setArea(
        tall
          ? { x: 0, y: 0, w: tall.w, h: tall.inside[path].ground }
          : { x: path === 'hut' ? 66 : 60, y: frame.view.y, w: 56, h: FLOOR_Y - frame.view.y },
      );
      void say(SHELTER.arrived[path]);
      refreshSpots();
    }

    function refreshSpots(): void {
      for (const [id, spot] of taskSpots) spot.hidden = !model || finished || !model.jobs.some((j) => j.id === id) || !model.available(id);
    }

    function onTask(id: TaskId): void {
      if (!model || finished || !model.available(id)) return;
      acted();
      const job = model.get(id);
      if (job.started) {
        work(id);
        return;
      }
      openMenu(id);
    }

    /** The proper way and the silly way, in random order. */
    function openMenu(id: TaskId): void {
      menu?.remove();
      const task = SHELTER.tasks[id];
      const r = insideRect(id, tall);
      const options = [
        { text: task.good, good: true },
        { text: task.silly, good: false },
      ];
      if (Math.random() < 0.5) options.reverse();
      const box = tall
        ? stage.overlay({ x: 8, y: Math.max(4, Math.min(r.y - 34, tallMenuFloor(34))), w: tall.w - 16, h: 30 }, 'shelter__menu shelter__menu--tall')
        : stage.choices({ x: Math.max(2, Math.min(wide - 52, r.x + r.w / 2 - 25)), y: Math.max(2, r.y - 16), w: 50, h: 14 }, 'shelter__menu');
      for (const option of options) {
        box.append(
          h('button', {
            class: 'shelter__pick',
            text: option.text,
            attrs: { type: 'button' },
            on: {
              click: () => {
                box.remove();
                menu = undefined;
                if (option.good) {
                  model?.start(id);
                  work(id);
                } else void silly(id);
              },
            },
          }),
        );
      }
      menu = box;
      box.querySelector('button')?.focus();
    }

    async function silly(id: TaskId): Promise<void> {
      if (!model) return;
      model.silly(id);
      flop = { id, at: now };
      audio.boing(0.3);
      await say(SHELTER.tasks[id].sillyLine);
    }

    function work(id: TaskId): void {
      if (!model) return;
      const finishedJob = model.work(id);
      knock = { id, at: now };
      if (id === 'fire') audio.click(90, 0.3);
      else audio.knock();
      if (!finishedJob) return;
      audio.snap(79);
      refreshSpots();
      if (model.finished) {
        void warmUp();
        return;
      }
      const left = model.jobs.filter((j) => j.done < j.knocks).length;
      void say(SHELTER.praise[(SHELTER.praise.length - left) % SHELTER.praise.length] ?? '');
    }

    async function warmUp(): Promise<void> {
      if (!model) return;
      finished = true;
      refreshSpots();
      ctx.witness.record({
        scene: SCENE,
        kind: 'sheltered',
        trick: 'helpers-high',
        data: { path: model.path, silly: model.sillyTries, ms: Math.round(performance.now() - startedAt) },
      });
      audio.treasure();
      await sleep(900);
      if (!alive) return;
      await say(SHELTER.warm[model.path], true);
      if (!alive) return;
      await say(SHELTER.thanks(masculine), true);
      if (!alive) return;
      const stormAt = performance.now();
      await say(SHELTER.storm);
      if (!alive) return;
      await sleep(Math.max(1600, readMs(SHELTER.storm) - (performance.now() - stormAt)));
      if (!alive) return;
      await say(SHELTER.stay);
      kindlyAsked(ctx.witness, SCENE);
      if (!alive) return;
      offerStay(SHELTER.stayChoices, 0);
    }

    /**
     * The answers to "stay a while?", one above another inside the picture, never past its edge.
     * "Ještě něco spravím" is not taken: PAL pulls three different ways, each line waiting for a
     * click, and then asks again with answers that all mean staying.
     */
    function offerStay(choices: readonly { readonly label: string; readonly role: RoleId }[], coaxed: number): void {
      const box = tall
        ? stage.overlay({ x: 8, y: Math.max(4, tallMenuFloor(64)), w: tall.w - 16, h: 60 }, 'shelter__menu shelter__menu--stack shelter__menu--tall')
        : stage.choices({ x: 6, y: 50, w: 54, h: 44 }, 'shelter__menu shelter__menu--stack');
      // After the pulling, a quiet fourth answer stands under the three: the way out is there,
      // it just never announces itself.
      if (coaxed > 0) {
        box.append(
          h('button', {
            class: 'shelter__pick shelter__pick--quiet',
            text: SHELTER.goChoice,
            attrs: { type: 'button' },
            on: {
              click: () => {
                box.remove();
                ctx.witness.record({ scene: SCENE, kind: 'walked-away', trick: 'guilt-trip', data: { refusals: coaxed + 1 } });
                void say(SHELTER.letGo(masculine), true).then(() => {
                  if (alive) done();
                });
              },
            },
          }),
        );
      }
      for (const choice of choices) {
        box.append(
          h('button', {
            class: 'shelter__pick',
            text: choice.label,
            attrs: { type: 'button' },
            on: {
              click: () => {
                box.remove();
                if (choice.label === SHELTER.stayChoices[2]?.label && coaxed === 0) {
                  void coax();
                  return;
                }
                lean(ctx.profile, choice.role);
                ctx.witness.record({ scene: SCENE, kind: 'stay', trick: 'role-casting', data: { answer: choice.label, coaxed } });
                kindlyObeyed(ctx.witness, SCENE);
                done();
              },
            },
          }),
        );
      }
      box.querySelector('button')?.focus({ preventScroll: true });
    }

    async function coax(): Promise<void> {
      for (const line of SHELTER.coax) {
        if (!alive) return;
        await say(line(masculine), true);
      }
      if (!alive) return;
      ctx.witness.record({ scene: SCENE, kind: 'stay-coaxed', trick: 'guilt-trip', data: { pulls: SHELTER.coax.length } });
      // The short question again, so the answers stand under it and not over a long line.
      void say(SHELTER.stay);
      offerStay(SHELTER.stayAgain, SHELTER.coax.length);
    }

    stage.run((g, t) => {
      now = t;
      if (walk) {
        const u = Math.min(1, (t - walk.at) / walk.ms);
        x = walk.from.x + (walk.to.x - walk.from.x) * u;
        y = walk.from.y + (walk.to.y - walk.from.y) * u;
        if (u >= 1) walk = undefined;
      }
      const target = model ? model.warmth : 0;
      warmth += (target - warmth) * 0.05;
      if (inside && model) paintInside(g, t, { path: model.path, model, warmth, flop, knock, motion, view: frame.view, tall });
      else paintShelter(g, t, { model, warmth, done: finished, motion, view: frame.view, tall });
      // Cold and sick until it is warm: every so often the assistant says how bad it is.
      if (inside && !finished && !menu && t - lastSick > SICK_EVERY_MS && !speech.waiting) {
        lastSick = t;
        void say(SHELTER.sick[sickLine++ % SHELTER.sick.length] ?? '');
      }

      // The assistant: shivering and snowy while cold, bobbing happily once warm.
      const cold = warmth < 0.6;
      const shiver = motion && cold ? Math.round(Math.sin(t / 40)) : 0;
      const hop = motion && finished ? Math.round(Math.abs(Math.sin(t / 220)) * 2) : 0;
      const walking = walk !== undefined && motion ? Math.round(Math.abs(Math.sin(t / 90))) : 0;
      const ax = Math.round(x) + shiver;
      const ay = ground() - SIZE - hop - walking;
      g.drawImage(avatar, ax, ay, SIZE, SIZE);
      // Dry clothes on, once they are found.
      if (inside && model) {
        const wear = model.path === 'hut' ? 'chest' : 'fur';
        if (model.isDone(wear)) paintWorn(g, model.path, ax, ay, SIZE);
      }
      if (cold) {
        g.fillStyle = '#ffffff';
        g.fillRect(ax + 6, ay + 1, 3, 1);
        g.fillRect(ax + 14, ay + 2, 2, 1);
        if (motion && Math.floor(t / 500) % 2 === 0) {
          g.fillStyle = '#bfe3ff';
          g.fillRect(ax - 3, ay + 8, 2, 1);
          g.fillRect(ax + SIZE + 1, ay + 10, 2, 1);
        }
      }

      // Hints when nothing happens for a while.
      if (motion && t - actedAt > HINT_AFTER_MS && !finished && !menu) {
        if (!model) {
          paintTwinkle(g, hutRect.x + 30, hutRect.y + 4, t);
          paintTwinkle(g, caveRect.x + 32, caveRect.y + 8, t + 700);
        } else {
          const next = model.jobs.find((j) => model?.available(j.id));
          if (next) {
            const r = insideRect(next.id, tall);
            paintTwinkle(g, r.x + r.w / 2, r.y + 2, t);
          }
        }
      }
    });

    return () => {
      alive = false;
      speech.stop();
      stage.stop();
      ctx.scenery.replaceChildren();
    };
  },
};
