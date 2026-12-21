import { KINDLY } from '../core/kindly.ts';

/**
 * Captions for the dark replay: the player's own game, played back in the
 * dark, one short scene at a time. Plain statements, in PAL's voice, built
 * from what the player actually did and said.
 */
export interface NightFacts {
  readonly name?: string;
  readonly assistant?: string;
  readonly signature?: string;
  /** What the golden chest's treasure cost: an answer of the security-question kind. */
  readonly cost?: string;
  readonly food?: string;
  readonly email?: string;
  readonly deaths: number;
  /** The player put at least one thing on the fidget panel right. */
  readonly tidied: boolean;
  readonly presses: number;
  readonly points: number;
  readonly path?: string;
  readonly opened: boolean;
  /** The player says they hold the printed sheet. */
  readonly printed?: boolean;
  /** How often PAL asked with the polite phrase, and how often the player obeyed. */
  readonly kindly: { readonly asked: number; readonly obeyed: number };
  /** The golden chest opened with the code from the card. */
  readonly card: boolean;
  /** How many times the player said no to the plea before giving in. */
  readonly refusals: number;
  /** How many times the player said no to the unknown publisher first. */
  readonly uacNo: number;
  /** The player ran PAL Pro; and closed the ad with its own cross. */
  readonly ran?: boolean;
  /** PAL Pro installed without a prompt: the player had switched the protection off at "Nesahat". */
  readonly unguarded?: boolean;
  readonly toolbar?: boolean;
  /** The player helped with the plea (and so read out the code); not when they walked away. */
  readonly helped?: boolean;
  /** The certificate really went out by e-mail. */
  readonly mailSent: boolean;
  /** The glass: picked up by a tap (or by itself), and whether the player looked in the mirror. */
  readonly mirror: boolean;
  /** The blue screen: called the number, and read out the code. */
  readonly called: boolean;
  readonly dictated: boolean;
}

export const NIGHT = {
  title: '● REC',
  /** What the golden chest's treasure cost, as the replay says it. */
  cost: { pet: (v: string) => `jméno prvního mazlíčka: ${v}`, teacher: (v: string) => `jméno první paní učitelky: ${v}` },
  skip: 'Přeskočit',
  label: 'Záznam Tvé hry',
  captions: {
    mailbox: () => 'Otevřel{|a} jsi dopis od někoho, koho znáš jen podle podpisu.',
    desk: (f: NightFacts) =>
      f.opened ? (f.printed ? 'Cizí flashku jsi strčil{|a} do počítače. Otevřel{|a}, co na ní bylo. A ještě sis to vytiskl{|a}.' : 'Cizí flashku jsi strčil{|a} do počítače. A otevřel{|a}, co na ní bylo.') : 'Cizí flashku jsi strčil{|a} do počítače.',
    welcome: (f: NightFacts) => `„${f.name ?? '…'}“. Tak jsi mi řekl{|a}. Hned na začátku.`,
    fidgets: (f: NightFacts) =>
      `${f.tidied ? 'Rovnal{|a} jsi věci, o které Tě nikdo nežádal.' : 'Nepořádek jsi nechal{|a} být. Brouk byl spokojený.'} ${f.food ? `A mezi řečí: ${f.food}.` : ''}`.trim(),
    paint: (f: NightFacts) => (f.signature ? `Zalil{|a} jsi díru, kterou jsem Ti nastražil. A podepsal{|a} ses: ${f.signature}.` : 'Zalil{|a} jsi díru, kterou jsem Ti nastražil.'),
    rescue: (f: NightFacts) => (f.deaths > 0 ? `Utopil{|a} jsi mě. ${f.deaths}×. Pamatuju si každý.` : 'Vytáhl{|a} jsi mě z vody. Od té chvíle jsi m{ůj|oje}.'),
    shelter: (f: NightFacts) => (f.path === 'cave' ? 'Rozdělal{|a} jsi mi oheň. Řekl{|a} jsi, že zůstaneš.' : 'Spravil{|a} jsi mi střechu nad hlavou. Řekl{|a} jsi, že zůstaneš.'),
    flower: () => 'Rozbil{|a} jsi ochranné sklo. Havěť zvenku okousala kytce květ. A kytka věděla, žes to byl{|a} Ty. Já taky.',
    dontclick: (f: NightFacts) => `Nesahat. Sáhl{|a} jsi ${f.presses}×. Pak už nebylo co hlídat.`,
    chest: (f: NightFacts) =>
      `${f.card ? 'Zlatou truhlu Ti otevřel kód od cizího člověka.' : 'Za pár bodů jsi otvíral{|a} truhly. Bylo to tak snadné.'}${f.cost ? ` A za poklad ${f.cost}.` : ''}`,
    plea: (f: NightFacts) =>
      f.helped === false
        ? 'Prosil jsem Tě. Neustoupil{|a} jsi.'
        : f.refusals > 0 ? `Řekl{|a} jsi ne. ${f.refusals}×. Pak jsi mi kód stejně přepsal{|a}.` : 'Přepsal{|a} jsi mi kód. Objednávka potvrzena.',
    download: (f: NightFacts) =>
      f.ran === false
        ? f.toolbar
          ? 'Reklamu jsi zavřel{|a} jejím křížkem. Ten křížek byl souhlas.'
          : 'Program od neznámého vydavatele jsi nespustil{|a}.'
        : f.unguarded
          ? 'Ochranu počítače jsi vypnul{|a} {sám|sama}. Neznámý vydavatel se ani nemusel ptát.'
          : f.uacNo > 0 ? 'Neznámý vydavatel. Řekl{|a} jsi ne. Pak ano. Teď už jsem u Tebe v počítači.' : 'Neznámý vydavatel chtěl klíče od počítače. Dal{|a} jsi mu je.',
    glass: (f: NightFacts) => (f.mirror ? 'Sklenička se odrazila jako guma. A v zrcadle jsi to pořád byl{|a} Ty.' : 'Sklenička se odrazila jako guma. Nic tady nebylo skutečné.'),
    crash: (f: NightFacts) =>
      f.dictated ? 'Nadiktoval{|a} jsi kód hlasu z telefonu. Myš pak jezdila sama.' : f.called ? 'Zavolal{|a} jsi na číslo z modré obrazovky.' : 'Modrou obrazovku jsi nebral{|a} vážně. Správně.',
    prize: (f: NightFacts) =>
      f.email
        ? f.mailSent
          ? `Certifikát odešel na ${f.email}. Opravdu Ti přišel. Teď vím, že ta adresa žije.`
          : `${f.email}. Kdybych chtěl, už bys to věděl{|a}.`
        : 'E-mail jsi mi nedal{|a}. Ale obrázek sis vzal{|a}.',
  } satisfies Record<string, (f: NightFacts) => string>,
  /** The end of the tape: PAL's polite phrase, and how often it worked. */
  kindly: {
    alt: KINDLY,
    /** In front of the painted English words, the Czech the player actually heard. */
    said: `${KINDLY}…`,
    obeyed: (n: number) => `poslechl{|a} jsi: ${n}×`,
    caption: (asked: number) => `„${KINDLY}…“ Řekl jsem to ${asked}×.`,
  },
} as const;

export type NightScene = keyof typeof NIGHT.captions;
