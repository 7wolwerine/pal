import { audio } from '../../audio/engine.ts';
import { MAILBOX } from '../../content/intro.ts';
import type { GameScene } from '../../game.ts';

import { HERO_HEIGHT, HERO_WIDTH, heroHands, paintHero, type HeroPose } from '../../pixel/hero.ts';
import { framed } from '../../pixel/frame.ts';
import { PixelStage, progress, px } from '../../pixel/stage.ts';
import { h, prefersReducedMotion, sleep } from '../../ui/dom.ts';
import { isUpright, uprightRatio } from '../../ui/upright.ts';
import { Speech } from '../../ui/speech.ts';
import {
  APPLES,
  BUSH_RECT,
  behindTree,
  CHARACTER_AT_DOOR,
  layoutMailbox,
  gardenView,
  paintTreeOver,
  CHARACTER_AT_MAILBOX,
  CHARACTER_HOME,
  CHIMNEY_RECT,
  CRITTER_ORDER,
  DOOR_RECT,
  ENVELOPE,
  FEET_MAX_Y,
  FEET_MIN_Y,
  FEET_Y,
  GROUND_RECT,
  MAILBOX_RECT,
  MAIL_SLOT,
  POT_RECT,
  ROOF_SPOT,
  SEAL_RECT,
  SENDER_RECT,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TREE_RECT,
  paintAlert,
  paintApple,
  paintBackdrop,
  paintBirds,
  paintBush,
  paintCloseUp,
  paintCritter,
  paintDriveOut,
  paintLeaves,
  paintMailbox,
  paintPlant,
  paintPuff,
  paintSmallEnvelope,
  paintSparkles,
  type Critter,
} from './art.ts';

/** The garden across, as drawn: what a computer's frame is fitted round. */
const STAGE_WIDTH_WIDE = 160;
const STAGE_HEIGHT_WIDE = 100;
const SCENE = 'mailbox';

type Phase =
  | 'quiet'
  | 'arriving'
  | 'waiting'
  | 'walking'
  | 'sealed'
  | 'opening'
  | 'reading'
  | 'gift'
  | 'garden'
  | 'home'
  | 'entering';

const QUIET_MS = 1500;
const ARRIVING_MS = 1300;
const FLAP_MS = 650;
/** Walking speed in picture pixels per millisecond. */
const WALK_SPEED = 0.034;
/** Every this many pokes something runs out of the bush. */
const BUSH_EVERY = 3;
/** How many apples the tree is willing to lose. */
const APPLES_TO_DROP = 3;

interface Walk {
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly at: number;
  readonly ms: number;
  readonly then?: () => void;
}

/**
 * The opening scene. A letter from "grandma" lands in the mailbox, with a
 * present inside: a flash drive. A loving note, a familiar name and a heart
 * seal make it feel safe to plug in. This is the bait. The garden around it
 * answers to every poke, which is the habit the rest of the game feeds on.
 */
export const mailbox: GameScene = {
  id: SCENE,
  surface: 'scenery',
  mount(ctx, done) {
    const motion = !prefersReducedMotion();
    // Across or down the slope: chosen once, before anything is measured from it.
    // In a computer's frame the garden goes on round the cottage: more sky, hills, fence and grass.
    const frame = isUpright() ? undefined : framed(STAGE_WIDTH_WIDE, STAGE_HEIGHT_WIDE, 0.45);
    layoutMailbox(isUpright(), isUpright() ? uprightRatio() : undefined, frame?.view);
    const canvasW = frame?.w ?? STAGE_WIDTH;
    const canvasH = frame?.h ?? STAGE_HEIGHT;
    const origin = frame?.origin ?? { x: 0, y: 0 };
    const view = gardenView();
    const stage = new PixelStage(canvasW, canvasH, MAILBOX.sceneLabel, frame?.k, origin);
    ctx.scenery.replaceChildren(stage.el);
    const speech = new Speech(stage.el, canvasW, canvasH, { origin });

    let phase: Phase = 'quiet';
    let phaseAt = 0;
    let now = 0;
    let arrivedAt = 0;
    let pose: HeroPose = 'stand';
    let facing: -1 | 0 | 1 = 0;
    let alive = true;
    const holdingPhases: readonly Phase[] = ['garden', 'home', 'walking', 'entering'];
    const free = (): boolean => phase === 'quiet' || phase === 'waiting' || phase === 'home';

    let charX: number = CHARACTER_HOME.x;
    let charY: number = CHARACTER_HOME.y;
    let walk: Walk | null = null;
    const head = (): { x: number; y: number } => ({ x: charX + HERO_WIDTH / 2, y: charY - HERO_HEIGHT - 1 });

    // Little things the garden does when poked.
    let bushPokes = 0;
    let bushAt = -9999;
    let critter: { kind: Critter; at: number } | null = null;
    let critters = 0;
    let treePokes = 0;
    const fallen: { index: number; at: number }[] = [];
    let blooms = 0;
    let puffAt = -9999;
    let selfPokes = 0;
    /** Whoever ended up on the roof instead of running away. */
    let onRoof: Critter | null = null;

    let phaseAtGift = false;
    const enter = (next: Phase): void => {
      if (next === 'gift') phaseAtGift = true;
      phase = next;
      phaseAt = now;
    };

    const walkTo = (toX: number, toY: number, then?: () => void): void => {
      const dist = Math.hypot(toX - charX, toY - charY);
      const sideways = Math.abs(toX - charX) >= 2;
      facing = !sideways ? 0 : toX > charX ? 1 : -1;
      walk = { fromX: charX, fromY: charY, toX, toY, at: now, ms: Math.max(1, dist / WALK_SPEED), then };
    };

    const say = (text: string, tap = false, below = false): Promise<void> => speech.say(text, head, { who: 'hero', tap, below });
    const poke = (what: string): void => void ctx.witness.record({ scene: SCENE, kind: 'poked', data: { what } });

    // The whole garden floor: a click anywhere on it sends the character there, on the path or off it.
    const ground = stage.hotspot(GROUND_RECT, MAILBOX.groundLabel, (event) => {
      if (!free()) return;
      const box = stage.el.getBoundingClientRect();
      const keyboard = event.detail === 0 || box.width === 0;
      const x = keyboard ? STAGE_WIDTH / 2 : ((event.clientX - box.left) / box.width) * canvasW - origin.x;
      const y = keyboard ? FEET_Y : ((event.clientY - box.top) / box.height) * canvasH - origin.y;
      const minX = view.x;
      const maxX = view.x + view.w - HERO_WIDTH;
      let toX = Math.round(Math.min(maxX, Math.max(minX, x - HERO_WIDTH / 2)));
      const toY = Math.round(Math.min(FEET_MAX_Y, Math.max(FEET_MIN_Y, y)));
      // The mailbox is a thing in the garden, not a hole in it: stand beside it, never inside.
      const post = { x: MAILBOX_RECT.x + 4, w: MAILBOX_RECT.w - 8 };
      if (toY > MAILBOX_RECT.y && toX + HERO_WIDTH > post.x && toX < post.x + post.w) {
        const left = post.x - HERO_WIDTH - 1;
        const right = post.x + post.w + 1;
        toX = toX + HERO_WIDTH / 2 < post.x + post.w / 2 ? Math.max(minX, left) : Math.min(maxX, right);
      }
      walkTo(toX, toY);
    });
    ground.classList.add('scene__hotspot--walk');

    const mailboxSpot = stage.hotspot(MAILBOX_RECT, MAILBOX.mailboxLabel, () => {
      if (phase !== 'waiting') return;
      mailboxSpot.hidden = true;
      speech.hide();
      ctx.witness.record({ scene: SCENE, kind: 'opened-mail', trick: 'baiting', data: { ms: Math.round(now - arrivedAt) } });
      enter('walking');
      walkTo(CHARACTER_AT_MAILBOX.x, CHARACTER_AT_MAILBOX.y, () => {
        facing = 0;
        enter('sealed');
        sealSpot.hidden = false;
        sealSpot.focus();
      });
    });
    mailboxSpot.hidden = true;

    /* Set when the seal was broken with the keyboard (a click with no pointer behind it carries
     * detail 0). Only then does the letter take focus: a pointer user who has just tapped it
     * does not need a focus ring drawn around the paper. */
    let byKeys = false;
    // The close-up only opens when the player breaks the seal.
    const sealSpot = stage.hotspot(SEAL_RECT, MAILBOX.sealLabel, (event) => {
      if (phase !== 'sealed') return;
      byKeys = event.detail === 0;
      sealSpot.hidden = true;
      audio.click(76, 0.4);
      enter('opening');
    });
    sealSpot.hidden = true;

    // Grandma's letter: real text on paper, sliding up out of the envelope.
    // Her address sits in the bottom right corner of the envelope's back, well clear of the edge.
    const sender = stage.overlay(SENDER_RECT, 'mb-sender');
    sender.append(...MAILBOX.sender.map((line) => h('span', { text: line })));
    sender.hidden = true;
    const slot = stage.overlay({ x: ENVELOPE.x - 6, y: view.y, w: ENVELOPE.w + 12, h: ENVELOPE.y + 4 - view.y }, 'mb-slot');
    const paper = h(
      'div',
      { class: 'mb-letter', attrs: { role: 'document', 'aria-label': MAILBOX.letterLabel } },
      h('p', { class: 'mb-letter__hi', text: MAILBOX.letter.greeting }),
      h('p', { text: MAILBOX.letter.body }),
      h('p', { class: 'mb-letter__sig', text: MAILBOX.letter.signature }),
    );
    slot.append(paper);
    let letterRead: (() => void) | undefined;
    paper.addEventListener('click', () => letterRead?.());
    // While the scene waits on the letter it is also a button: Enter or Space puts it
    // away, like a click. Without this the very first scene cannot be finished at all
    // by someone who does not use a mouse.
    paper.addEventListener('keydown', (event) => {
      if (!letterRead || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      letterRead();
    });
    slot.hidden = true;

    const doorSpot = stage.hotspot(DOOR_RECT, MAILBOX.doorLabel, () => {
      if (phase !== 'home') return;
      doorSpot.hidden = true;
      speech.hide();
      enter('walking');
      // Along the path to the doorstep, then up to the door.
      walkTo(CHARACTER_AT_DOOR.x + 1, CHARACTER_AT_DOOR.y, () =>
        walkTo(CHARACTER_AT_DOOR.x + 1, DOOR_RECT.y + DOOR_RECT.h - 4, () => {
          facing = 0;
          enter('entering');
          window.setTimeout(() => {
            if (alive) done();
          }, 700);
        }),
      );
    });
    doorSpot.hidden = true;

    // Clickable bits of the garden. The character comments, things rustle and
    // bloom; nothing more. The reward-for-poking-around habit the game later
    // turns against the player.
    const C = MAILBOX.comments;
    const nosey: { rect: { x: number; y: number; w: number; h: number }; text: string; label: string }[] = [
      { rect: { x: 0, y: 0, w: 60, h: 14 }, text: C.sky.text, label: C.sky.label },
      { rect: { x: 44, y: 38, w: 14, h: 8 }, text: C.heart.text, label: C.heart.label },
      { rect: { x: 22, y: 42, w: 16, h: 16 }, text: C.window.text, label: C.window.label },
    ];
    for (const item of nosey) {
      stage.hotspot(item.rect, item.label, () => {
        if (!free()) return;
        void say(item.text);
        poke(item.label);
      });
    }

    // The apple tree: every other shake an apple lets go.
    stage.hotspot(TREE_RECT, C.tree.label, () => {
      if (!free()) return;
      treePokes++;
      poke(C.tree.label);
      if (treePokes % 2 === 0 && fallen.length < APPLES_TO_DROP) {
        fallen.push({ index: fallen.length, at: now });
        audio.click(60, 0.25);
        window.setTimeout(() => alive && audio.knock(), 520);
        void say(C.apple);
      } else void say(C.tree.text);
    });

    // The bush: it rustles, and every third poke something bolts out of it.
    stage.hotspot(BUSH_RECT, C.bush.label, () => {
      if (!free() || critter) return;
      bushPokes++;
      bushAt = now;
      poke(C.bush.label);
      audio.crunch();
      if (bushPokes % BUSH_EVERY === 0) {
        const kind = CRITTER_ORDER[critters % CRITTER_ORDER.length] ?? 'bunny';
        critters++;
        // Once every animal has had its run, the next one turns up somewhere it has no business being.
        if (critters === CRITTER_ORDER.length + 1 && !onRoof) {
          audio.boing(0.3);
          window.setTimeout(() => {
            if (!alive) return;
            onRoof = kind;
            roofSpot.hidden = false;
            void say(C.roof.up);
          }, 700);
          return;
        }
        critter = { kind, at: now + 260 };
        audio.boing(0.3);
        void say(C.bush.out[kind]);
      } else void say(C.bush.rustle[(bushPokes % BUSH_EVERY) - 1] ?? '');
    });

    const roofSpot = stage.hotspot({ x: ROOF_SPOT.x - 3, y: ROOF_SPOT.y - 10, w: 15, h: 11 }, C.roof.label, () => {
      if (!free()) return;
      void say(C.roof.poke);
      poke(C.roof.label);
    });
    roofSpot.hidden = true;

    // The character itself: poke it often enough and it gets short with you.
    const selfSpot = stage.hotspot({ x: 0, y: 0, w: HERO_WIDTH, h: HERO_HEIGHT }, C.self.label, () => {
      if (!free()) return;
      void say(C.self.lines[Math.min(selfPokes, C.self.lines.length - 1)] ?? '');
      selfPokes++;
      poke(C.self.label);
    });

    stage.hotspot(POT_RECT, C.pot.label, () => {
      if (!free()) return;
      void say(C.pot.lines[Math.min(blooms, C.pot.lines.length - 1)] ?? '');
      if (blooms < 4) {
        blooms++;
        audio.click(88, 0.3);
      }
      poke(C.pot.label);
    });

    stage.hotspot(CHIMNEY_RECT, C.chimney.label, () => {
      if (!free()) return;
      puffAt = now;
      audio.click(52, 0.2);
      void say(C.chimney.text);
      poke(C.chimney.label);
    });

    async function readLetter(): Promise<void> {
      sender.hidden = true;
      slot.hidden = false;
      // The player reads at their own pace; a click on the letter puts it away.
      paper.tabIndex = 0;
      paper.setAttribute('aria-label', MAILBOX.letterGo);
      if (byKeys) paper.focus({ preventScroll: true });
      await new Promise<void>((resolve) => {
        letterRead = resolve;
      });
      letterRead = undefined;
      paper.removeAttribute('tabindex');
      paper.setAttribute('aria-label', MAILBOX.letterLabel);
      if (!alive) return;
      slot.classList.add('mb-slot--away');
      audio.click(70, 0.3);
      await sleep(500);
      if (!alive) return;
      slot.hidden = true;
      // The present slides out of the envelope.
      enter('gift');
      audio.treasure();
      await sleep(2000);
      if (!alive) return;
      enter('garden');
      pose = 'hold';
      await sleep(450);
      if (!alive) return;
      await say(MAILBOX.fromGrandma, true);
      if (!alive) return;
      pose = 'happy';
      await say(MAILBOX.curious);
      if (!alive) return;
      enter('home');
      doorSpot.hidden = false;
      await sleep(900);
      if (alive && phase === 'home') pose = 'hold';
    }

    stage.run((g, t) => {
      now = t;
      const since = t - phaseAt;

      if (phase === 'quiet' && since >= QUIET_MS) enter('arriving');
      if (phase === 'arriving' && since >= ARRIVING_MS) {
        enter('waiting');
        arrivedAt = t;
        mailboxSpot.hidden = false;
        audio.click(84, 0.3);
        void say(MAILBOX.post);
      }
      if (phase === 'sealed' && since > 500) sender.hidden = false;
      if (phase === 'opening' && since >= FLAP_MS) {
        enter('reading');
        void readLetter();
      }

      // Advance any walk in progress.
      let walking = false;
      if (walk) {
        const u = Math.min(1, (t - walk.at) / walk.ms);
        charX = walk.fromX + (walk.toX - walk.fromX) * u;
        charY = walk.fromY + (walk.toY - walk.fromY) * u;
        walking = u < 1;
        if (!walking) {
          const then = walk.then;
          walk = null;
          then?.();
          walking = walk !== null;
        }
      }

      // The click area on the character follows it around.
      selfSpot.style.left = `${((charX + origin.x) / canvasW) * 100}%`;
      selfSpot.style.top = `${((charY - HERO_HEIGHT + origin.y) / canvasH) * 100}%`;
      selfSpot.hidden = !free();

      paintBackdrop(g, t, motion, fallen.length);
      if (onRoof) paintCritter(g, onRoof, ROOF_SPOT.x, ROOF_SPOT.y, 0);
      if (motion) paintBirds(g, t);
      if (t - puffAt < 1400) paintPuff(g, (t - puffAt) / 1400);

      // Apples that let go: they drop, bounce once and stay in the grass.
      for (const apple of fallen) {
        const from = APPLES[apple.index];
        if (!from) continue;
        const u = Math.min(1, (t - apple.at) / 520);
        const land = 80 + (apple.index % 2);
        const bounce = u < 1 ? 0 : Math.max(0, Math.sin(Math.min(1, (t - apple.at - 520) / 260) * Math.PI)) * 3;
        paintApple(g, from[0] - apple.index, from[1] + (land - from[1]) * u * u - bounce);
      }

      // Everything that stands on the grass, drawn from the back to the front.
      const sinceArrived = t - arrivedAt;
      const rattle = motion && phase === 'waiting' && sinceArrived < 600 ? Math.round(Math.sin(t / 45) * 2) : 0;
      const holding = holdingPhases.includes(phase) && phaseAtGift;
      const sinceBush = t - bushAt;
      const things: { y: number; paint: () => void }[] = [
        {
          y: 85,
          paint: () => {
            g.save();
            g.translate(rattle, 0);
            paintMailbox(g, phase !== 'quiet' && phase !== 'arriving');
            g.restore();
          },
        },
        { y: 92, paint: () => paintPlant(g, blooms) },
        {
          y: BUSH_RECT.y + BUSH_RECT.h,
          paint: () => {
            paintBush(g, motion && sinceBush < 420 ? Math.round(Math.sin(sinceBush / 28)) : 0);
            if (sinceBush < 520) paintLeaves(g, sinceBush / 520);
          },
        },
        {
          y: charY,
          paint: () => {
            if (phase === 'entering' && since >= 350) return;
            if (phase === 'entering') g.globalAlpha = 1 - since / 350;
            // Sideways it is the walk cycle; straight up or down the front view bobs along.
            const sideways = walking && facing !== 0;
            const shown: HeroPose = sideways ? 'walk' : walking && pose === 'happy' ? 'stand' : pose;
            const bob = walking && !sideways && motion ? Math.floor(t / 125) % 2 : 0;
            paintHero(g, charX, charY - bob, { pose: shown, facing: sideways ? facing : 0, t, motion });
            if (holding && !sideways && shown === 'hold') {
              const hand = heroHands(charX, charY - bob);
              // The little pink drive lies across both palms.
              px(g, '#c9c9d1', hand.x + 3, hand.y - 1, 2, 2);
              px(g, '#d4537e', hand.x - 4, hand.y - 2, 7, 4);
              px(g, '#ed93b1', hand.x - 4, hand.y - 2, 6, 3);
              px(g, '#ffffff', hand.x - 3, hand.y - 1, 2, 1);
            }
            g.globalAlpha = 1;
          },
        },
      ];
      things.sort((a, b) => a.y - b.y);
      for (const thing of things) thing.paint();

      // Walked up the garden past the tree: it stands between them and us, so it goes on last.
      if (behindTree(charY, charX, HERO_WIDTH)) paintTreeOver(g, t, motion, fallen.length);

      // Whatever ran out of the bush dashes off across the garden and is gone. It leaves by
      // whichever side it has room for: upright the bush is on the left, and running left put
      // it off the picture before anyone saw it.
      if (critter && t >= critter.at) {
        const mid = BUSH_RECT.x + BUSH_RECT.w / 2;
        const away = mid < view.x + view.w / 2 ? 1 : -1;
        const x = mid + away * (t - critter.at) * 0.085;
        if (x < view.x - 12 || x > view.x + view.w + 12) critter = null;
        else paintCritter(g, critter.kind, x, BUSH_RECT.y + BUSH_RECT.h - 1, motion ? t : 0);
      }

      if (phase === 'arriving') {
        // The letter sails in from the right in an arc and drops into the slot.
        const u = progress(since, 0, ARRIVING_MS);
        const fromX = view.x + view.w + 10;
        paintSmallEnvelope(g, fromX + (MAIL_SLOT.x - fromX) * u, 14 + (MAIL_SLOT.y - 14) * u - Math.sin(u * Math.PI) * 18);
      }

      // A small "!" over the mailbox says there is something in it; sparkles by the door say "this way".
      if (phase === 'waiting') paintAlert(g, MAILBOX_RECT.x + 12, MAILBOX_RECT.y - 6, motion ? t : 0);
      if (phase === 'home' && motion) paintSparkles(g, DOOR_RECT, t);

      // The close-up of the envelope, the letter and the gift.
      if (phase === 'sealed') paintCloseUp(g, t, progress(since, 0, 300) * 0.6, 0, motion);
      if (phase === 'opening') paintCloseUp(g, t, 0.6, progress(since, 0, FLAP_MS), false);
      if (phase === 'reading') paintCloseUp(g, t, 0.6, 1, false);
      if (phase === 'gift') {
        paintCloseUp(g, t, 0.6, 1, false);
        paintDriveOut(g, progress(since, 200, 1200), t);
      }
      if (phase === 'garden' && since < 400) {
        // The close-up fades back into the garden.
        g.globalAlpha = 1 - since / 400;
        paintCloseUp(g, t, 0.6, 1, false);
        paintDriveOut(g, 1, t);
        g.globalAlpha = 1;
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
