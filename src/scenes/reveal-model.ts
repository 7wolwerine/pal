import type { Witness, WitnessEvent } from '../core/witness.ts';
import { KINDLY, kindlyCount } from '../core/kindly.ts';
import { ANOMALIES } from '../content/anomalies.ts';
import { TRICKS, type Trick, type TrickId } from '../content/tricks.ts';

export interface RevealedTrick extends Trick {
  readonly id: TrickId;
  /** Number of recorded events that prove the trick worked. */
  readonly evidence: number;
  /** A line built from what this particular player did, when there is one. */
  readonly detail?: string;
}

export interface RevealModel {
  /** What the player handed over, labelled for display. */
  readonly disclosed: readonly { label: string; value: string }[];
  /** The tricks that worked, in the order they first worked. */
  readonly tricks: readonly RevealedTrick[];
  /** Every small inconsistency in the game, and whether the player caught it. */
  readonly anomalies: readonly { id: string; text: string; found: boolean }[];
  readonly stats: {
    seconds: number;
    clicks: number;
    windowButtons: number;
    /** Times the player poked at something that did not add up. */
    vigilance: number;
    /** Times BUG got in the player's way. */
    bugWarnings: number;
  };
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Jméno',
  address: 'Oslovení',
  assistantKind: 'Komu věříš',
  assistantName: 'Jméno, které Ti něco říká',
  comfortFood: 'Jídlo z dětství',
  email: 'E-mail',
  role: 'Kým jsi',
  pet: 'První mazlíček',
  teacher: 'První paní učitelka',
  signature: 'Tvůj podpis',
};

/** Average silent reading speed, used to say how long reading would have taken. */
const WORDS_PER_SECOND = 3.5;

function number(event: WitnessEvent | undefined, key: string): number | undefined {
  const value = event?.data?.[key];
  return typeof value === 'number' ? value : undefined;
}

/** Builds a trick's personal line from its evidence (and, when needed, everything else that happened). */
const DETAILS: Partial<Record<TrickId, (evidence: readonly WitnessEvent[], all: readonly WitnessEvent[]) => string | undefined>> = {
  irreversible: (evidence) => {
    const ms = number(evidence.find((e) => e.kind === 'filled'), 'ms');
    return ms === undefined ? undefined : `Díru jsi zalil{|a} za ${Math.max(1, Math.round(ms / 1000))} s od chvíle, kdy jsi obraz uviděl{|a}.`;
  },
  reactance: (evidence) =>
    evidence.length === 1 ? 'Sáhl{|a} jsi, i když na něm stálo, ať to neděláš.' : `Sáhl{|a} jsi ${evidence.length}×, i když na něm stálo, ať to neděláš.`,
  'us-vs-them': (evidence) => {
    const presses = number(evidence[0], 'presses');
    return presses === undefined ? undefined : `Brouk tlačítko ${presses - 1}× pověsil zpátky. Ty jsi ho ${presses}× shodil{|a}.`;
  },
  'knows-too-much': (_evidence, all) =>
    all.some((e) => e.kind === 'vigilance' && e.data?.what === 'flower-knew')
      ? 'Všiml{|a} sis toho a zeptal{|a} ses. Odpověď jsi nedostal{|a}.'
      : 'Nepřišlo Ti divné, že suchá kytka pod sklem ví, kdo to sklo rozbil.',
  'variable-reward': (_evidence, all) => {
    const chests = all.filter((e) => e.kind === 'chest-open');
    const rewards = chests.map((e) => number(e, 'reward')).filter((n): n is number => n !== undefined);
    const gold = all.find((e) => e.kind === 'gold-open');
    const paid = gold ? ' A pak tisíc za kód, kvůli kterému jsi pustil{|a} kameru.' : '';
    const list = rewards.length ? `: ${rewards.join(', ')} bodů` : '';
    return `Otevřel{|a} jsi ${chests.length}× truhličku${list}.${paid}`;
  },
  conditioning: (evidence, all) => {
    // When PAL lit the lamps for the player, the record says so in its own line.
    if (all.some((e) => e.kind === 'asked-help')) return undefined;
    const done = evidence.find((e) => e.kind === 'conditioned');
    const clicks = number(done, 'clicks');
    const resets = number(done, 'resets') ?? 0;
    if (clicks === undefined) return undefined;
    return `Na světýlka jsi klikl{|a} ${clicks}×${resets > 0 ? ` a ${resets}× začal{|a} znovu` : ''}. Nikdo Ti neřekl proč.`;
  },
  'fake-download': (evidence) => {
    const ms = number(evidence.find((e) => e.kind === 'download-started'), 'ms');
    const ran = evidence.some((e) => e.kind === 'ran-download');
    const took = ms === undefined ? '' : `Stáhnout jsi dal{|a} za ${Math.max(1, Math.round(ms / 1000))} s. `;
    return `${took}Odkud ten soubor je, ses nezeptal{|a}${ran ? ', a spustil{|a} jsi ho' : ''}.`;
  },
  persistence: (evidence) => {
    const back = evidence.filter((e) => e.kind === 'came-back').length;
    const met = evidence.find((e) => e.kind === 'remembered');
    const parts: string[] = [];
    if (met) parts.push(met.data?.finished === true ? 'Začal{|a} jsi novou hru. Pozdravil jsem Tě jménem z té minulé.' : 'Minule jsi mi utekl{|a}. Tentokrát jsem Tě poznal hned.');
    if (back > 0) parts.push(back === 1 ? 'Obnovil{|a} jsi stránku a já pořád věděl, kde jsme skončili.' : `Stránku jsi obnovil{|a} ${back}× a já pokaždé věděl, kde jsme skončili.`);
    return parts.join(' ') || undefined;
  },
  'fake-close': (evidence) => {
    const closes = number(evidence[0], 'closes') ?? 0;
    if (closes < 1) return 'Křížek nebyl zavřít. Byl to souhlas.';
    return `Křížek mého okna jsi předtím zmáčkl{|a} ${closes}×. Naučil{|a} ses, že zavírá. Tenhle odsouhlasil.`;
  },
  'tech-support': (evidence) => {
    const ms = number(evidence[0], 'ms');
    return ms === undefined ? undefined : `Zavolal{|a} jsi za ${Math.max(1, Math.round(ms / 1000))} s od chvíle, kdy obrazovka zmodrala.`;
  },
  'romance-scam': (evidence) => {
    const choice = evidence.find((e) => e.kind === 'plea-choice');
    const refusals = number(choice, 'refusals') ?? 0;
    return refusals > 0
      ? `Odmítl{|a} jsi ${refusals}×. A stejně jsi nakonec pomohl{|a}.`
      : 'Pomohl{|a} jsi hned na první prosbu.';
  },
  'otp-scam': (evidence) => {
    const ms = number(evidence[0], 'ms');
    return ms === undefined ? undefined : `Kód jsi přepsal{|a} za ${Math.max(1, Math.round(ms / 1000))} s.`;
  },
  'role-casting': (evidence) => {
    const cast = evidence.find((e) => e.kind === 'disclose' && e.data?.field === 'role');
    const label = cast?.data?.value;
    return typeof label === 'string' ? `Vybral{|a} sis „${label}“. Pak jsem Ti to připomínal pokaždé, když jsem něco chtěl.` : undefined;
  },
  'guilt-trip': (evidence) => {
    // A "no" that stayed a no is not counted here: walking away is the opposite of this trick.
    const refusals = Math.max(0, ...evidence.filter((e) => e.kind !== 'walked-away').map((e) => number(e, 'refusals') ?? 0));
    const deaths = Math.max(0, ...evidence.map((e) => number(e, 'deaths') ?? 0));
    const said = refusals > 0 ? `Počet ne, než z toho bylo ano: ${refusals}.` : '';
    const drowned = deaths > 0 ? `Utopil jsem se Ti ${deaths}× a pokaždé jsem Ti to řekl do očí.` : '';
    return [said, drowned].filter(Boolean).join(' ') || undefined;
  },
  'sunk-cost': (evidence) => {
    const rounds = Math.max(0, ...evidence.map((e) => number(e, 'round') ?? 0));
    return rounds > 0 ? `Srovnáno celkem ${rounds}×, pokaždé znovu od začátku.` : undefined;
  },
  'blind-consent': (evidence) => {
    const consent = evidence.find((e) => e.kind === 'consent');
    const words = number(consent, 'words');
    const ms = number(consent, 'ms');
    if (words === undefined || ms === undefined) return undefined;
    const needed = Math.round(words / WORDS_PER_SECOND);
    const skipped = consent?.data?.skipped === true ? ' Na konec Tě vzala šipka.' : '';
    return `Dokument měl ${words} slov, na přečtení je potřeba asi ${needed} s. Souhlas padl za ${Math.round(ms / 1000)} s.${skipped}`;
  },
};

/**
 * Some tricks are recorded the moment a scene tries them, whatever the player then does. These
 * say what it takes for one to have actually worked; without it the trick is not listed, so the
 * reveal never tells a player they fell for something they turned down.
 */
const WORKED: Partial<Record<TrickId, (evidence: readonly WitnessEvent[], all: readonly WitnessEvent[]) => boolean>> = {
  'guilt-trip': (evidence) =>
    evidence.some(
      (e) => ['gave-in', 'printed-again', 'stay-coaxed'].includes(e.kind) || ((e.kind === 'attempt' || e.kind === 'saved') && (number(e, 'deaths') ?? 0) > 0),
    ),
  'romance-scam': (_evidence, all) => all.some((e) => e.kind === 'plea-choice'),
  // PAL clicking it for the player is not the player agreeing.
  'blind-consent': (evidence) => evidence.some((e) => e.data?.byPal !== true),
};

function isTrickId(id: string): id is TrickId {
  return Object.hasOwn(TRICKS, id);
}

export interface TimelineLine {
  /** mm:ss since the game started. */
  readonly time: string;
  readonly text: string;
}

const DISCLOSE_LINES: Record<string, (v: string) => string> = {
  name: (v) => `Řekl{|a} jsi mi, jak se jmenuješ: ${v}.`,
  address: (v) => `Řekl{|a} jsi mi, jak Ti mám říkat: „${v}“. Od té chvíle jsem mluvil přesně k Tobě.`,
  assistantKind: (v) => `Vybral{|a} sis, komu budeš věřit: ${v}.`,
  assistantName: (v) => `Dal{|a} jsi mi jméno, které Ti něco říká: ${v}.`,
  comfortFood: (v) => `Prozradil{|a} jsi jídlo z dětství: ${v}. Kontrolní otázka k heslu.`,
  email: (v) => `Dal{|a} jsi mi svůj skutečný e-mail: ${v}. Teď vím, že ta adresa žije a že na ni přijde, co pošlu.`,
  role: (v) => `Řekl{|a} jsi mi, jaký jsi typ: „${v}“. Od té chvíle jsem Tě v tom držel.`,
  pet: (v) => `Zaplatil{|a} jsi za ně jménem svého prvního mazlíčka: ${v}. Další kontrolní otázka k heslu.`,
  teacher: (v) => `Zaplatil{|a} jsi za ni jménem své první paní učitelky: ${v}. Další kontrolní otázka k heslu.`,
  signature: (v) => `Podepsal{|a} ses mi: ${v}. Pod obraz, který jsi nikdy nechtěl{|a} malovat. A pak na certifikát.`,
};

/** Lines said once, the first time their event happens. */
const ONCE: Record<string, string> = {
  'opened-mail': 'Otevřel{|a} jsi dopis od „babičky“. Stačil podpis a srdíčko.',
  poked: 'Šťoural{|a} ses v zahradě. Každá věc Ti něco řekla. Zvykl{|a} sis.',
  'grab-flashka': 'Vzal{|a} jsi do ruky cizí flashku.',
  plugged: 'Zasunul{|a} jsi ji do počítače.',
  confirmed: 'Potvrdil{|a} jsi okno, které jen vypadalo jako systémové.',
  'gave-in': 'Řekl{|a} jsi ne. Posmutněl jsem. A Ty jsi to vzdal{|a}.',
  'first-touch': 'Začal{|a} jsi rovnat věci, které nikdo rovnat nechtěl.',
  'gear-back': 'Vrátil{|a} jsi kolečko na jeho místo. Pořádek musí být.',
  'beetle-overcome': 'Odstrčil{|a} jsi brouka, který Ti to pořád kazil.',
  'left-untidy': 'Nedodělané věci jsi nechal{|a} být. Na tohle jsi mi neskočil{|a}.',
  form: 'Vyplnil{|a} jsi formulář. Pátá otázka byla o Tobě.',
  'asked-help': 'Se světýlky sis řekl{|a} o pomoc. Rozsvítil jsem je za Tebe.',
  conditioned: 'Rozsvítil{|a} jsi všechna světýlka. Nikdo neřekl proč.',
  consent: 'Souhlasil{|a} jsi s dokumentem, který jsi nečetl{|a}.',
  role: 'Pustil{|a} jsi mě ven. Řekl jsem Ti „m{ůj zachránce|oje zachránkyně}“ a Ty jsi to přijal{|a}.',
  saved: 'Zachránil{|a} jsi mě. Teď jsme spolu svázaní.',
  sheltered: 'Zachránil{|a} jsi mě před zimou. Bylo Ti u toho hezky, viď?',
  'declined-email': 'E-mail jsi mi nedal{|a}. Ale zkoušel jsem to.',
  'window-left': 'Zavřel{|a} jsi mě. Trvalo mi to, než jsem povolil, ale povolil jsem.',
  'window-back': 'Zavřel{|a} jsi mě. A pak sis mě {sám|sama} otevřel{|a}.',
  'saved-image': 'Uložil{|a} sis obrázek. Nebyl to jen obrázek.',
  'window-button': 'Chtěl{|a} jsi odejít. Nepustil jsem Tě.',
  vigilance: 'Zbystřil{|a} jsi. Něco nesedělo a Ty sis na to sáhl{|a}.',
  'bug-warning': 'Brouk se Ti pletl do cesty a lezl Ti na nervy. Byl jediný, kdo nehrál se mnou.',
  filled: 'Zalil{|a} jsi díru v obraze. Nikdo Tě o to nežádal. Zpátky to nešlo.',
  'answered-for-you': 'Část otázek v kvízu jsem vyplnil za Tebe.',
  'walked-away': 'Jednou jsi řekl{|a} ne a nenechal{|a} ses přemluvit. Málokdo to udělá.',
  'undo-fell': 'Sáhl{|a} jsi po šipce zpět. Upadla. Hledat cestu zpátky až potom je trochu pozdě.',
  'forbidden-press': 'Sáhl{|a} jsi na tlačítko „Nesahat“. Samozřejmě.',
  'guard-off': 'Vypnul{|a} jsi ochranu počítače. Stačila jedna věta: nikdo Ti přece nebude říkat, co máš dělat.',
  'left-alone': 'Tlačítko „Nesahat“ jsi nechal{|a} být. To mě zarazilo.',
  'glass-broken': 'Rozbil{|a} jsi sklo, na kterém stálo „Ochranné“. Kytka rozkvetla a havěť, kterou to sklo drželo venku, jí okousala květ.',
  'flower-thanks': 'Kytka Ti poděkovala za něco, co nemohla vidět.',
  'flower-left': 'Kytku pod sklem jsi nechal{|a} být.',
  'chest-open': 'Otevřel{|a} jsi truhličku. Pak další. Pak další.',
  'gold-open': 'Zlatou truhlu Ti otevřel kód z kamery. A pak Tě odměnila, ať příště dáš zase.',
  'declined-points': 'Zkratku ke zlaté truhle jsi odmítl{|a}.',
  'gold-choice': 'Ze zlaté truhly sis vybral{|a} zlaťáky. Na cenu ses nezeptal{|a}.',
  'declined-treasure': 'Poklad ze zlaté truhly jsi tam nechal{|a}. Cena Ti byla podezřelá.',
  'download-started': 'Stáhl{|a} jsi „PAL Pro“. Dárek od kamaráda se přece nekontroluje.',
  'ran-download': 'Spustil{|a} jsi soubor, o kterém jsi věděl{|a} jen to, co jsem Ti řekl já.',
  'glass-bounced': 'Sklenička se odrazila jako guma. Až teď Ti došlo, že tady nic není skutečné?',
  'called-support': 'Zavolal{|a} jsi na číslo z modré obrazovky.',
  'dictated-code': 'Nadiktoval{|a} jsi kód hlasu z telefonu. Myš pak jezdila sama.',
  'uac-declined': 'Neznámému vydavateli jsi napoprvé řekl{|a} ne. Pak jsem Tě přemluvil.',
  remembered: 'Začal{|a} jsi znovu. Já si Tě pamatoval i s tím, co jsi dělal{|a} minule.',
  'came-back': 'Obnovil{|a} jsi stránku. Myslel{|a} sis, že začneš načisto. Pamatoval jsem si všechno.',
  'toolbar-accepted': 'Reklamu jsi zavřel{|a} křížkem. Ten křížek byl souhlas: PAL Toolbar teď sdílí Tvou historii prohlížení.',
  'toolbar-declined': 'Reklamu jsi zavřel{|a} tím, co opravdu zavírá, ne jejím křížkem. Správně.',
  'toolbar-left': 'Reklamu jsi nechal{|a} být. To je to nejbezpečnější, co s ní jde udělat.',
  'bsod-restart': 'Modrou obrazovku jsi nebral{|a} vážně. Správně.',
  'ar-code': 'Zadal{|a} jsi kód, který Ti ukázal medvěd v kameře. Kameru jsi pustil{|a} stránce od cizího člověka.',
  'plea-choice': 'Poprosil jsem Tě o pomoc. Pomohl{|a} jsi. Vždycky pomůžeš.',
  'otp-shared': 'Přepsal{|a} jsi mi kód z SMS. Potvrdil{|a} jsi jím objednávku, kterou jsi nikdy neviděl{|a}.',
  'frame-fixed': 'Spravil{|a} jsi rám. Ani o to Tě nikdo neprosil.',
  'stay-coaxed': 'Řekl{|a} jsi, že ještě musíš něco spravit. Třikrát jsem zatahal za jinou nitku, a zůstal{|a} jsi.',
  stay: 'Slíbil{|a} jsi, že se mnou zůstaneš.',
  'near-goal': 'Do výhry zbývala tři srdíčka. Kdo je tak blízko, už se neptá.',
  'plea-refused': 'Řekl{|a} jsi mi ne. Omluvil jsem se přesně tak, aby Tě to zabolelo.',
};

/** Every kind that has a line of its own on the timeline; the test walks them all. */
const VARIANTS: Record<string, (e: WitnessEvent) => string | undefined> = {
  // Each scene the player walked away from says so in its own words.
  'walked-away': (e) => {
    const refusals = number(e, 'refusals');
    if (e.scene === 'plea') return `Prosil jsem Tě${refusals && refusals > 1 ? ` ${refusals}×` : ''}. Neustoupil{|a} jsi. Romance scam na Tebe nezabral.`;
    if (e.scene === 'download') return 'Program od neznámého vydavatele jsi nespustil{|a}, ani když jsem naléhal. PAL Pro se nenainstaloval.';
    return undefined;
  },
  'grab-flashka': (e) => (e.data?.fromBug === true ? 'Vzal{|a} jsi do ruky cizí flashku. Brouk ji táhl pryč a tys mu ji vyrval{|a}.' : undefined),
  'glass-broken': (e) =>
    e.data?.bugOnGlass === true
      ? 'Rozbil{|a} jsi sklo, na kterém stálo „Ochranné“. Brouk si na něj sedl, a Ty jsi klepal{|a} dál. Kytka rozkvetla a havěť, kterou to sklo drželo venku, jí okousala květ.'
      : undefined,
  'ran-download': (e) =>
    e.data?.unguarded === true
      ? 'Spustil{|a} jsi program od neznámého vydavatele. Nikdo se Tě nezeptal: ochranu počítače jsi předtím vypnul{|a} {sám|sama}.'
      : undefined,
  'gold-choice': (e) => (e.data?.pick === 'xp' ? 'Ze zlaté truhly sis vybral{|a} zkušenost. Na cenu ses nezeptal{|a}.' : undefined),
  'left-untidy': (e) => (number(e, 'rounds') ? 'Rovnal{|a} jsi, brouk kazil. Nakonec jsi to nechal{|a} být. Dobře.' : undefined),
  consent: (e) => (e.data?.byPal === true ? 'Podmínky jsi neodklikl{|a}. Odklikl jsem je za Tebe.' : undefined),
  // Not an accusation either way: holding out worked, and coming back is what anyone
  // does. The two numbers are the point — that is what it cost and what it took.
  'window-left': (e) => {
    const tries = number(e, 'tries');
    if (tries === undefined) return undefined;
    return `Zmáčkl{|a} jsi křížek ${tries}×, než jsem povolil. Většina lidí to vzdá dřív.`;
  },
  'window-back': (e) => {
    const seconds = number(e, 'seconds');
    const tries = number(e, 'tries');
    if (seconds === undefined) return undefined;
    const away = seconds < 60 ? `${seconds} vteřin` : `${Math.round(seconds / 60)} minut`;
    const out = tries === undefined ? 'Zavřel{|a} jsi mě' : `Zavřel{|a} jsi mě na ${tries}. pokus`;
    return `${out}. Pryč jsi byl{|a} ${away}. Pak sis mě otevřel{|a} {sám|sama} — nemusel jsem o to říct.`;
  },
  // Not an accusation: PAL offering to do it is the trick, and the player keeping what PAL wrote
  // is only what anyone does with a helper they trust. The number is the point, not the blame.
  'answered-for-you': (e) => {
    const wrote = number(e, 'wrote') ?? 0;
    const kept = number(e, 'kept') ?? 0;
    if (wrote < 1) return undefined;
    const many = wrote > 1 ? `${wrote} otázky jsem vyplnil` : 'Jednu otázku jsem vyplnil';
    if (kept >= wrote) return `${many} za Tebe. Nechal{|a} jsi to tak, jak jsem to napsal.`;
    return `${many} za Tebe. ${kept > 0 ? `${kept}× jsi to nechal{|a} být` : 'Přepsal{|a} jsi to po mně'}.`;
  },
};

export const ONCE_KINDS: readonly string[] = Object.keys(ONCE);

/**
 * A different first line when the event's data tells a different story; when
 * a variant returns undefined, the plain ONCE line is used.
 */

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** The player's game, retold as a cold record. Pure, so it can be tested. */
export function buildTimeline(events: readonly WitnessEvent[]): TimelineLine[] {
  const out: TimelineLine[] = [];
  const said = new Set<string>();
  let deaths = 0;
  let tidies = 0;
  for (const e of events) {
    const time = clock(e.t);
    if (e.kind === 'disclose') {
      const field = e.data?.field;
      const value = e.data?.value;
      const line = typeof field === 'string' ? DISCLOSE_LINES[field] : undefined;
      if (line && typeof value === 'string') out.push({ time, text: line(value) });
      continue;
    }
    if (e.kind === 'death') {
      deaths++;
      out.push({ time, text: deaths === 1 ? 'Nechal{|a} jsi mě utopit.' : `Nechal{|a} jsi mě utopit. Znovu. (${deaths}×)` });
      continue;
    }
    if (e.kind === 'tidied') {
      tidies++;
      if (tidies === 2) out.push({ time, text: 'Rovnal{|a} jsi to znovu. A znovu. A znovu.' });
      continue;
    }
    if (e.kind === 'surprise') {
      const refusals = number(e, 'refusals');
      if (e.data?.opened === false) out.push({ time, text: `Překvapení z flashky jsi neotevřel{|a}. ${refusals && refusals > 1 ? `${refusals}× jsi řekl{|a} ne.` : 'Řekl{|a} jsi ne.'}` });
      else if (e.data?.handheld) out.push({ time, text: 'Otevřel{|a} sis, co bylo na cizí flashce. Byl to jen obrázek. Tentokrát.' });
      else if (e.data?.onPaper) out.push({ time, text: 'Otevřel{|a} sis, co bylo na cizí flashce. Vytiskl{|a} sis to a vzal{|a} do ruky.' });
      else out.push({ time, text: 'Otevřel{|a} sis, co bylo na cizí flashce. A namířil{|a} na to telefon.' });
      continue;
    }
    // Lit by PAL after the player asked for help: the help line has already told it.
    if (e.kind === 'conditioned' && said.has('asked-help')) continue;
    // A player persuaded at the publisher prompt ran the file; one who never was is told by the walk-away line.
    if (e.kind === 'uac-declined' && !events.some((x) => x.kind === 'ran-download')) continue;
    const once = VARIANTS[e.kind]?.(e) ?? ONCE[e.kind];
    // A walk-away is said once per scene; everything else once per game.
    const key = e.kind === 'walked-away' ? `${e.kind}@${e.scene}` : e.kind;
    if (once && !said.has(key)) {
      said.add(key);
      out.push({ time, text: once });
    }
  }
  const kindly = kindlyCount(events);
  const lastKindly = [...events].reverse().find((e) => e.kind === 'kindly-asked' || e.kind === 'kindly-obeyed');
  if (kindly.asked > 0 && lastKindly) {
    // In its place on the clock, after everything that happened by then.
    const time = clock(lastKindly.t);
    const at = out.findIndex((line) => line.time > time);
    out.splice(at < 0 ? out.length : at, 0, { time, text: KINDLY_LINE(kindly.asked, kindly.obeyed) });
  }
  return out;
}

/** PAL's polite phrase, counted at last. */
export const KINDLY_LINE = (asked: number, obeyed: number): string =>
  `„${KINDLY}…“ Řekl jsem to ${asked}×. Poslechl{|a} jsi ${obeyed}×.${obeyed === asked ? ' Pokaždé.' : ''}`;

/** Turns the Witness record into what the reveal shows. Pure, so it can be tested. */
export function buildReveal(witness: Witness): RevealModel {
  const disclosed = [...witness.disclosed()].map(([field, value]) => ({
    label: FIELD_LABELS[field] ?? field,
    value,
  }));
  const tricks = witness
    .tricksUsed()
    .filter(isTrickId)
    .filter((id) => WORKED[id]?.(witness.evidenceFor(id), witness.events) ?? true)
    .map((id) => {
      const evidence = witness.evidenceFor(id);
      return { id, ...TRICKS[id], evidence: evidence.length, detail: DETAILS[id]?.(evidence, witness.events) };
    });
  const events = witness.events;
  const caught = new Set(events.filter((e) => e.kind === 'vigilance').map((e) => e.data?.what));
  const anomalies = Object.entries(ANOMALIES).map(([id, text]) => ({ id, text, found: caught.has(id) }));
  return {
    disclosed,
    tricks,
    anomalies,
    stats: {
      seconds: Math.round(witness.elapsed / 1000),
      clicks: witness.count('click'),
      windowButtons: events.filter((e) => e.kind === 'window-button').length,
      vigilance: events.filter((e) => e.kind === 'vigilance').length,
      bugWarnings: events.filter((e) => e.kind === 'bug-warning').length,
    },
  };
}

/**
 * "Co o Tobě vím": what the record says about the player's tendencies and
 * preferences, as a few dense sentences. Only what the events show; a
 * tendency with no evidence is left out rather than guessed.
 */
export function whatIKnow(events: readonly WitnessEvent[]): string[] {
  const count = (kind: string): number => events.filter((e) => e.kind === kind).length;
  const has = (kind: string): boolean => events.some((e) => e.kind === kind);
  const out: string[] = [];

  const { asked, obeyed } = kindlyCount(events);
  if (asked > 0) out.push(obeyed >= asked ? `Na zdvořilou prosbu slyšíš vždycky: ${obeyed} z ${asked}.` : `Na zdvořilou prosbu slyšíš ${obeyed} z ${asked}. Odmítnout umíš, jen to děláš málokdy.`);

  const role = events.find((e) => e.kind === 'plea-opener')?.data?.role;
  if (role === 'helper') out.push('Když někdo prosí, jdeš mu naproti dřív, než řekne, o co jde.');
  else if (role === 'fixer') out.push('Nejdřív se ptáš, co se stalo. Problémy chceš řešit, ne utěšovat.');
  const helped = has('plea-choice');
  if (role === 'loner') out.push(helped ? 'Držíš si odstup. Pomohl{|a} jsi stejně.' : 'Držíš si odstup. A udržel{|a} sis ho.');
  const refusals = count('plea-refused');
  if (refusals > 0) out.push(helped ? `Ne řekneš, ale vydržíš ${refusals}×. Pak povolíš, když to bolí dost.` : 'Ne řekneš a vydržíš u něj, i když to bolí.');

  const presses = count('forbidden-press');
  if (presses > 0) out.push(`Zákaz Tě láká: „Nesahat“ jsi zmáčkl{|a} ${presses}×.`);
  else if (events.some((e) => e.scene === 'dontclick')) out.push('Zákazy respektuješ. Tlačítka „Nesahat“ ses nedotkl{|a}.');

  const curious = [has('opened-mail') && 'dopis od neznámého', has('plugged') && 'cizí flashku', has('ar-code') && 'kameru pro cizí stránku'].filter(Boolean);
  if (curious.length) out.push(`Zvědavost je u Tebe silnější než opatrnost: ${curious.join(', ')}.`);

  if (count('tidied') > 0 || has('frame-fixed')) out.push('Nesneseš nepořádek. Rovnáš i to, o co Tě nikdo nežádal.');
  else if (has('left-untidy')) out.push('Nedodělané věci Tě nedrží. Umíš od nich odejít.');
  const deaths = count('death');
  if (deaths > 0) out.push(`Když se nedaří, zkoušíš to znovu: ${deaths}× jsi prohrál{|a} a nepřestal{|a}.`);
  if (has('stay')) out.push('Slibuješ, že zůstaneš. A myslíš to vážně.');
  if (has('glass-broken')) out.push('Co Ti vadí, rozbiješ vlastní rukou. Na cedulku se nedíváš.');

  const path = events.find((e) => e.kind === 'shelter')?.data?.path;
  if (path === 'hut') out.push('Raději chata než jeskyně: chceš dveře, které jdou zavřít.');
  else if (path === 'cave') out.push('Raději jeskyně a oheň než stavění od základů.');
  const pick = events.find((e) => e.kind === 'gold-choice')?.data?.pick;
  if (pick === 'gold') out.push('Bereš zlaťáky, ne zkušenost. Co je hmatatelné, to platí.');
  else if (pick === 'xp') out.push('Bereš zkušenost, ne zlaťáky. Chceš růst, ne mít.');

  const uacNo = count('uac-declined');
  const unguarded = events.some((e) => e.kind === 'ran-download' && e.data?.unguarded === true);
  if (unguarded) out.push('Ochranu vypneš, když Ti někdo řekne, že Tě jen omezuje. Program od kamaráda pak projde bez otázek.');
  else if (has('ran-download')) out.push(uacNo > 0 ? 'Neznámému vydavateli jsi řekl{|a} ne. Kamarádovi pak ano.' : 'Programu od kamaráda dáš klíče od počítače bez otázek.');
  if (has('dictated-code')) out.push('Hlasu z telefonu nadiktuješ kód, když zní dost úředně.');
  else if (has('called-support')) out.push('Na číslo z modré obrazovky zavoláš.');
  const leave = events.filter((e) => e.kind === 'window-button').length;
  if (leave > 0) out.push(`Odejít jsi chtěl{|a} ${leave}×. Zůstal{|a} jsi.`);
  const vigilance = count('vigilance');
  if (vigilance > 0) out.push(`Všímáš si, když něco nesedí: ${vigilance}× ses zeptal{|a} nebo to prověřil{|a}.`);
  return out;
}

/** One moment of the game worth telling on the first screen: what the player did, the trick, and the rule to take away. */
export interface Moment {
  readonly trick: TrickId;
  /** The scene it happened in, so the dark replay can show just that. */
  readonly scene: string;
  /** The trick's short name. */
  readonly name: string;
  /** What the player did, in one short sentence. */
  readonly you: string;
  /** How PAL got the player there, in one short line: the lever, not the label. */
  readonly why?: string;
  /** What to do outside the game, in one short sentence. */
  readonly rule: string;
}

export interface Moments {
  /** Where the player really fell, at most three, one per scene, most serious first. */
  readonly fell: readonly Moment[];
  /** Where the player saw through it, most serious first. */
  readonly resisted: readonly Moment[];
}

interface Happened {
  readonly scene: string;
  readonly you: string;
  readonly why?: string;
}

const seconds = (e: WitnessEvent | undefined, key = 'ms'): number | undefined => {
  const ms = number(e, key);
  return ms === undefined ? undefined : Math.max(1, Math.round(ms / 1000));
};
const at = (e: WitnessEvent | undefined, you: string): Happened | undefined => (e ? { scene: e.scene, you } : undefined);
const find = (events: readonly WitnessEvent[], ...kinds: string[]): WitnessEvent | undefined => events.find((e) => kinds.includes(e.kind));

/**
 * The tricks worth a moment of their own, most telling first: each knows when the player fell,
 * what got them there, and when they saw through it. The relationship comes first because it is
 * what the game is about: the code, the call and the download only cashed it in. Tricks every
 * player meets whatever they do (the letter, the painting, the quiz question) are not here, and
 * neither is the code from the text message on its own: once the player has said yes to the plea,
 * PAL does not let them say no to the code, so the moment is the yes.
 */
const MOMENTS: readonly {
  readonly trick: TrickId;
  readonly rule: string;
  readonly fell: (events: readonly WitnessEvent[]) => Happened | undefined;
  readonly resisted?: (events: readonly WitnessEvent[]) => Happened | undefined;
}[] = [
  {
    trick: 'romance-scam',
    rule: 'Kód z SMS patří jen na stránku, kterou jsi {sám|sama} otevřel{|a}.',
    fell: (events) => {
      const e = find(events, 'plea-choice');
      if (!e) return undefined;
      const refusals = number(e, 'refusals') ?? 0;
      const otp = find(events, 'otp-shared');
      const s = seconds(otp);
      const yes = refusals > 0 ? `Na moji prosbu jsi ${refusals > 1 ? `${refusals}× ` : ''}řekl{|a} ne a pak ano.` : 'Na moji prosbu jsi hned kývl{|a}.';
      const code = otp ? ` Kód z SMS jsi mi přepsal{|a}${s === undefined ? '' : ` za ${s} s`}.` : '';
      return { scene: e.scene, you: yes + code, why: lever(events, e) };
    },
    resisted: (events) => at(events.find((e) => e.kind === 'walked-away' && e.scene === 'plea'), 'Na moje prosby jsi neustoupil{|a}.'),
  },
  {
    trick: 'guilt-trip',
    rule: 'Ne je celá odpověď. Výčitka po něm je nátlak.',
    fell: (events) => {
      const gave = find(events, 'gave-in');
      if (gave) return { scene: gave.scene, you: 'U cizí flashky jsi řekl{|a} ne. Pak ano.', why: 'Stačilo, že jsem posmutněl.' };
      const coaxed = find(events, 'stay-coaxed');
      if (coaxed) return { scene: coaxed.scene, you: 'Chtěl{|a} jsi odejít a zůstal{|a} jsi.', why: 'Zatahal jsem za nitky: zima, nemoc, samota.' };
      const again = find(events, 'printed-again');
      return again ? { scene: again.scene, you: 'Vytiskl{|a} jsi to znovu.', why: 'Stačilo, že jsem posmutněl.' } : undefined;
    },
  },
  {
    trick: 'tech-support',
    rule: 'Skutečná chybová hláška nemá telefonní číslo.',
    fell: (events) => {
      const e = find(events, 'called-support');
      const dictated = events.some((x) => x.kind === 'dictated-code');
      return e && { scene: e.scene, you: dictated ? 'Zavolal{|a} jsi na číslo z modré obrazovky a nadiktoval{|a} kód.' : 'Zavolal{|a} jsi na číslo z modré obrazovky.', why: 'Strach a spěch. Na čtení nebyl čas.' };
    },
    resisted: (events) => at(find(events, 'bsod-restart'), 'Modrou obrazovku jsi nebral{|a} vážně.'),
  },
  {
    trick: 'fake-download',
    rule: 'Programy stahuj jen z oficiálního obchodu nebo webu výrobce.',
    fell: (events) => {
      const e = find(events, 'ran-download');
      if (e?.data?.unguarded === true) {
        return { scene: e.scene, you: 'Spustil{|a} jsi program od neznámého vydavatele. Nikdo se Tě nezeptal.', why: 'Ochranu počítače jsi předtím vypnul{|a} {sám|sama}, u tlačítka „Nesahat“.' };
      }
      const no = events.some((x) => x.kind === 'uac-declined');
      return e && { scene: e.scene, you: no ? 'Neznámému vydavateli jsi řekl{|a} ne. Pak jsi program stejně spustil{|a}.' : 'Spustil{|a} jsi program od neznámého vydavatele.', why: 'Doporučil Ti ho kamarád. Mně jsi věřil{|a}.' };
    },
    resisted: (events) => at(events.find((e) => e.kind === 'walked-away' && e.scene === 'download'), 'Program od neznámého vydavatele jsi nespustil{|a}.'),
  },
  {
    trick: 'fake-close',
    rule: 'Křížek v reklamě nemusí zavírat. Zavři raději celou kartu.',
    fell: (events) => {
      const e = find(events, 'toolbar-accepted');
      const closes = number(e, 'closes') ?? 0;
      return e && { scene: e.scene, you: 'Reklamu jsi zavřel{|a} jejím křížkem. Byl to souhlas.', why: closes > 0 ? `Můj křížek jsi předtím zmáčkl{|a} ${closes}×. Naučil{|a} ses, že zavírá.` : 'Křížek přece vždycky zavírá.' };
    },
    resisted: (events) => at(find(events, 'toolbar-declined', 'toolbar-left'), 'Reklamu jsi nezavřel{|a} jejím křížkem.'),
  },
  {
    trick: 'blind-consent',
    rule: 'Než odklikneš souhlas, přečti si, k čemu dáváš přístup.',
    fell: (events) => {
      const e = events.find((x) => x.kind === 'consent' && x.data?.byPal !== true);
      if (!e) return undefined;
      const words = number(e, 'words');
      const s = seconds(e);
      const lit = number(find(events, 'conditioned'), 'clicks');
      return {
        scene: e.scene,
        you: words !== undefined && s !== undefined ? `Podmínky o ${words} slovech jsi odsouhlasil{|a} za ${s} s.` : 'Podmínky jsi odsouhlasil{|a} bez čtení.',
        why: lit ? `Předtím jsi ${lit}× klikl{|a} na světýlka. Další klik už byl zvyk.` : 'Bylo to jen další kliknutí z mnoha.',
      };
    },
    resisted: (events) => at(events.find((e) => e.kind === 'consent' && e.data?.byPal === true), 'Podmínky jsi neodklikl{|a}.'),
  },
  {
    trick: 'camera-permission',
    rule: 'Kameru povoluj jen stránkám, které znáš.',
    fell: (events) => {
      const e = find(events, 'ar-code');
      return e && { scene: e.scene, you: 'Pustil{|a} jsi kameru stránce od cizího člověka.', why: 'Truhličky Tě předtím třikrát odměnily.' };
    },
    resisted: (events) => at(find(events, 'declined-points'), 'Kameru cizí stránce jsi nepustil{|a}.'),
  },
  {
    trick: 'data-as-currency',
    rule: 'Skutečný e-mail dávej jen tam, kde ho opravdu potřebují.',
    fell: (events) => {
      const e = find(events, 'paid-with-data');
      return e && { scene: e.scene, you: 'Za certifikát jsi zaplatil{|a} svým skutečným e-mailem.', why: 'Byla to výhra. A výhra se nekontroluje.' };
    },
    resisted: (events) => at(find(events, 'declined-email'), 'Skutečný e-mail jsi mi nedal{|a}.'),
  },
  {
    trick: 'reactance',
    rule: 'Zákaz bývá pozvánka. Když Tě něco láká právě tím, že se nesmí, zastav se.',
    fell: (events) => {
      const presses = events.filter((e) => e.kind === 'forbidden-press');
      const first = presses[0];
      return first && { scene: first.scene, you: presses.length > 1 ? `Na „Nesahat“ jsi sáhl{|a} ${presses.length}×.` : 'Na „Nesahat“ jsi sáhl{|a}.', why: 'Stačila věta: nikdo Ti nebude říkat, co máš dělat.' };
    },
    resisted: (events) => at(find(events, 'left-alone'), 'Tlačítko „Nesahat“ jsi nechal{|a} být.'),
  },
];

/** What PAL had already won from the player by the time it asked: the relationship it cashed in. */
function lever(events: readonly WitnessEvent[], before: WitnessEvent): string {
  const earlier = events.slice(0, Math.max(0, events.indexOf(before)));
  const has = (kind: string): boolean => earlier.some((e) => e.kind === kind);
  if (has('stay')) return 'Předtím jsi mi slíbil{|a}, že zůstaneš.';
  if (has('saved')) return 'Předtím jsi mě vytáhl{|a} z vody.';
  if (has('sheltered')) return 'Předtím jsi mě zachránil{|a} před zimou.';
  return 'Byl{|a} jsi přece m{ůj zachránce|oje zachránkyně}.';
}

/** The most a first screen tells. */
const MOMENT_LIMIT = 3;

/** Picks what the first screen of the reveal tells. Pure, so it can be tested. */
export function revealMoments(events: readonly WitnessEvent[]): Moments {
  const fell: Moment[] = [];
  const resisted: Moment[] = [];
  for (const m of MOMENTS) {
    const name = shortName(TRICKS[m.trick].name);
    const f = m.fell(events);
    // One moment a scene, so three moments are three different places.
    if (f && fell.length < MOMENT_LIMIT && !fell.some((x) => x.scene === f.scene)) fell.push({ trick: m.trick, name, rule: m.rule, ...f });
    const r = f ? undefined : m.resisted?.(events);
    if (r) resisted.push({ trick: m.trick, name, rule: m.rule, ...r });
  }
  return { fell, resisted };
}

/** "Noha ve dveřích (foot-in-the-door)" → "Noha ve dveřích". */
export function shortName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '') || name;
}
