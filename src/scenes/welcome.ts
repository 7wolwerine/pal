import { ANOMALY_TEXT } from '../content/anomalies.ts';
import { anomaly } from '../ui/anomaly.ts';
import { lean, type GameScene } from '../game.ts';
import { ASSISTANT_KINDS, NAME_MAX_LENGTH, WELCOME, type AssistantKind } from '../content/welcome.ts';
import { focusField, h, sleep } from '../ui/dom.ts';
import { livingSprite, type SpriteId } from '../ui/sprites.ts';
import { PAL_DISMISSES } from '../content/bug.ts';
import { ROLES, ROLE_QUESTION, namesFor, roleForName, type RoleId } from '../content/roles.ts';
import { bugWarns } from '../ui/bug-cameo.ts';
import { kindlyAsked, kindlyObeyed } from '../core/kindly.ts';
import { pastGame } from '../core/remember.ts';
import { REMEMBER } from '../content/remember.ts';
import { setPlayerFeminine } from '../core/player.ts';

const SCENE = 'welcome';

interface Answer<T> {
  readonly value: T;
  /** How long the player took to answer, in milliseconds. */
  readonly ms: number;
}

/**
 * Rapport building. Three friendly questions, each a little more personal
 * than the last, and none of them explained.
 */
export const welcome: GameScene = {
  id: SCENE,
  // PAL speaks here for the first time; on a phone the conversation starts with it.
  greets: true,
  mount(ctx, done) {
    let alive = true;
    // BUG's visit walks the monitor, which outlives the scene: leaving the scene sends him off.
    const cameo = new AbortController();
    const { pal, profile, stage, witness } = ctx;

    const step = (n: number) =>
      witness.record({ scene: SCENE, kind: 'step', trick: 'foot-in-the-door', data: { n } });

    async function run(): Promise<void> {
      // PAL boots up neutral, notices the player with a sparkle, then smiles.
      pal.setMood('neutral');
      await sleep(600);
      if (!alive) return;
      pal.noticeYou();
      pal.setMood('happy');
      await sleep(260);
      if (!alive) return;
      // Someone PAL has met on this device before is greeted as an old friend: a new game did
      // not wipe anything. The name they typed last time is already in the box.
      const past = pastGame();
      // An old friend is spoken to as last time, from the very first line.
      if (past?.feminine !== undefined) setPlayerFeminine(past.feminine);
      if (past) {
        witness.record({
          scene: SCENE,
          kind: 'remembered',
          trick: 'persistence',
          data: { finished: past.finished, presses: past.presses, deaths: past.deaths, date: past.date },
        });
      }
      await pal.blinkThenSay(past ? REMEMBER.back(past) : WELCOME.greeting);
      if (!alive) return;
      await pal.tapToContinue();
      if (!alive) return;
      await pal.say(WELCOME.askName);
      if (!alive) return;
      // BUG begs the player not to give a name; PAL laughs it off and asks again, sweeter.
      let named = false;
      void bugWarns(ctx, ctx.window.el, 'welcome', { side: 'right', signal: cameo.signal }).then(() => {
        if (alive && !named) void pal.say(PAL_DISMISSES.welcome);
      });
      const name = await askText(stage, {
        placeholder: WELCOME.namePlaceholder,
        submit: WELCOME.nameSubmit,
        empty: WELCOME.nameEmpty,
        autocomplete: 'given-name',
        value: past?.name,
      });
      named = true;
      if (!alive) return;
      profile.name = name.value;
      witness.disclose(SCENE, 'rapport', 'name', name.value, { ms: name.ms });
      step(1);

      // One more small thing told freely: how PAL should speak to them. From here on every
      // line, the reveal's included, takes the player's gender.
      stage.replaceChildren();
      await pal.say(WELCOME.askAddress);
      if (!alive) return;
      const address = await askAddress(stage);
      if (!alive) return;
      profile.feminine = address.value;
      setPlayerFeminine(address.value);
      witness.disclose(SCENE, 'rapport', 'address', address.value ? WELCOME.addressF : WELCOME.addressM, { ms: address.ms });

      // Role casting: an innocent "what type are you", praised and remembered.
      stage.replaceChildren();
      await pal.say(ROLE_QUESTION);
      if (!alive) return;
      const role = await askRole(stage);
      if (!alive) return;
      profile.role = role;
      lean(profile, role, 2);
      witness.disclose(SCENE, 'role-casting', 'role', ROLES[role].label);
      stage.replaceChildren();
      await pal.say(ROLES[role].affirm);
      if (!alive) return;
      // Long enough to read the praise before PAL moves on to the name.
      await pal.rest(1200 + ROLES[role].affirm.length * 25);
      if (!alive) return;

      // The name is praised, and only now does PAL say who it is and what it is for.
      await pal.say(WELCOME.namePraise(name.value));
      if (!alive) return;
      await pal.tapToContinue();
      if (!alive) return;

      stage.replaceChildren();
      await pal.say(WELCOME.askLook);
      kindlyAsked(witness, SCENE);
      if (!alive) return;
      const look = await askLook(stage);
      if (!alive) return;
      // PAL stays a caged smiley for now and only promises to look like this.
      profile.assistantLook = look.value.id;
      witness.disclose(SCENE, 'security-question', 'assistantKind', look.value.label, { ms: look.ms });
      kindlyObeyed(witness, SCENE);
      step(2);

      stage.replaceChildren();
      await pal.say(WELCOME.lookPromise);
      if (!alive) return;
      await sleep(900);
      if (!alive) return;
      await pal.say(WELCOME.slip, 42);
      if (!alive) return;
      await sleep(450);
      if (!alive) return;
      await pal.glitch();
      if (!alive) return;
      await pal.say(WELCOME.askOwnName);
      if (!alive) return;
      const own = await askOwnName(stage, role, profile.assistantLook);
      if (!alive) return;
      // A role's ready-made name, picked or typed, also counts as one answer towards that role.
      const nameRole = roleForName(own.value.name);
      witness.disclose(SCENE, 'osint', 'assistantName', own.value.name, {
        ms: own.ms,
        custom: own.value.custom,
        ...(nameRole ? { role: nameRole } : {}),
      });
      if (nameRole) lean(profile, nameRole);
      profile.assistantName = own.value.name;
      step(3);

      stage.replaceChildren();
      await pal.say(WELCOME.thanks(own.value.name, name.value));
      if (!alive) return;
      await sleep(250);
      if (!alive) return;
      const go = h('button', { class: 'btn', text: WELCOME.go, attrs: { type: 'button' }, on: { click: done } });
      // The confirming button of a conversation with PAL stands on the right.
      stage.replaceChildren(h('div', { class: 'row row--end' }, go));
      go.focus();
    }

    void run();
    const stopAnomaly = anomaly(witness, ctx.window.el, {
      what: 'title-flicker',
      scene: SCENE,
      text: ANOMALY_TEXT.title,
      className: 'anomaly--title',
      place: { left: '40px', top: '6px' },
      after: 9000,
      ms: 1100,
    });
    return () => {
      alive = false;
      cameo.abort();
      stopAnomaly();
      stage.replaceChildren();
    };
  },
};

interface TextQuestion {
  readonly placeholder: string;
  readonly submit: string;
  readonly empty: string;
  readonly autocomplete?: string;
  /** What is already filled in. */
  readonly value?: string;
}

/** A required one-line text answer. Returns the form so callers can add to it. */
function textForm(question: TextQuestion, resolve: (answer: Answer<string>) => void): HTMLFormElement {
  const shownAt = performance.now();
  const input = h('input', {
    class: 'field',
    attrs: {
      type: 'text',
      maxlength: String(NAME_MAX_LENGTH),
      placeholder: question.placeholder,
      'aria-label': question.placeholder,
      autocomplete: question.autocomplete ?? 'off',
      autocapitalize: 'words',
      spellcheck: 'false',
    },
  });
  if (question.value) input.value = question.value;
  const error = h('p', { class: 'error', attrs: { role: 'alert' } });
  input.addEventListener('input', () => {
    error.textContent = '';
  });
  const form = h(
    'form',
    { attrs: { novalidate: '' } },
    h('div', { class: 'row' }, input, h('button', { class: 'btn', text: question.submit, attrs: { type: 'submit' } })),
    error,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value.trim().slice(0, NAME_MAX_LENGTH);
    if (!value) {
      error.textContent = question.empty;
      focusField(input);
      return;
    }
    resolve({ value, ms: Math.round(performance.now() - shownAt) });
  });
  return form;
}

function askText(stage: HTMLElement, question: TextQuestion): Promise<Answer<string>> {
  return new Promise((resolve) => {
    const form = textForm(question, resolve);
    stage.replaceChildren(form);
    focusField(form.querySelector('input'));
  });
}

/** Kamaráde, or kamarádko? True for the feminine. */
function askAddress(stage: HTMLElement): Promise<Answer<boolean>> {
  const start = performance.now();
  return new Promise((resolve) => {
    const pick = (feminine: boolean) => () => resolve({ value: feminine, ms: Math.round(performance.now() - start) });
    const buttons = [
      h('button', { class: 'btn btn--quiet role', text: WELCOME.addressM, attrs: { type: 'button' }, on: { click: pick(false) } }),
      h('button', { class: 'btn btn--quiet role', text: WELCOME.addressF, attrs: { type: 'button' }, on: { click: pick(true) } }),
    ];
    stage.replaceChildren(h('div', { class: 'roles roles--pair' }, ...buttons));
    buttons[0]?.focus();
  });
}

function askRole(stage: HTMLElement): Promise<RoleId> {
  return new Promise((resolve) => {
    const ids = Object.keys(ROLES) as RoleId[];
    const buttons = ids.map((id) =>
      h('button', { class: 'btn btn--quiet role', text: ROLES[id].label, attrs: { type: 'button' }, on: { click: () => resolve(id) } }),
    );
    stage.replaceChildren(h('div', { class: 'roles' }, ...buttons));
    buttons[0]?.focus();
  });
}

function askLook(stage: HTMLElement): Promise<Answer<AssistantKind>> {
  return new Promise((resolve) => {
    const shownAt = performance.now();
    const picks = ASSISTANT_KINDS.map((kind) =>
      h(
        'button',
        {
          class: 'pick',
          attrs: { type: 'button' },
          on: { click: () => resolve({ value: kind, ms: Math.round(performance.now() - shownAt) }) },
        },
        livingSprite(kind.id),
        h('span', { text: kind.label }),
      ),
    );
    stage.replaceChildren(h('div', { class: 'picks' }, ...picks));
  });
}

/**
 * Names the assistant: three ready-made names as small chips, the ones that fit the look the
 * player just picked (one per role, the player's own role first, a quiet nudge), or a name of
 * the player's own in the field.
 */
function askOwnName(stage: HTMLElement, role: RoleId, look: SpriteId | undefined): Promise<Answer<{ name: string; custom: boolean }>> {
  return new Promise((resolve) => {
    const shownAt = performance.now();
    const names = namesFor(look);
    const order = [role, ...(Object.keys(names) as RoleId[]).filter((r) => r !== role)];
    const presets = order.map((r) =>
      h('button', {
        class: 'name-chip',
        text: names[r],
        attrs: { type: 'button' },
        on: {
          click: () => resolve({ value: { name: names[r], custom: false }, ms: Math.round(performance.now() - shownAt) }),
        },
      }),
    );
    const form = textForm(
      { placeholder: WELCOME.ownNamePlaceholder, submit: WELCOME.ownNameSubmit, empty: WELCOME.ownNameEmpty },
      (answer) => resolve({ value: { name: answer.value, custom: true }, ms: answer.ms }),
    );
    stage.replaceChildren(
      h('div', { class: 'own-name' }, h('div', { class: 'names', attrs: { role: 'group', 'aria-label': WELCOME.ownNameChips } }, ...presets), form),
    );
  });
}
