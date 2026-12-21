/**
 * The download, the last of the tricks, dressed as a reward. For all those
 * points the player gets PAL Pro: a clean, friendly download card with a
 * green "checked by antivirus" badge and a single "Run" button. Nothing hints
 * at where it comes from, which is exactly the point. Nothing is downloaded
 * or run; it is all theatre.
 */
export const DOWNLOAD = {
  palIntro: (points: string) => `Za těch ${points} bodů máš odměnu: PAL Pro! Budu s Tebou i offline.`,
  name: 'PAL Pro',
  version: 'verze 2.0 · 2,1 MB',
  badge: 'Prověřeno antivirem',
  perks: ['Bez reklam', 'Funguje i offline', 'PAL vždycky po ruce'],
  get: 'Stáhnout',
  file: 'PAL_Pro_setup.exe',
  progress: (pct: number) => `Stahování… ${pct} %`,
  downloaded: 'Staženo',
  run: 'Spustit',
  /** The permission prompt "Run" really opens: an unknown publisher asking to change the computer. */
  uac: {
    title: 'Ochrana počítače',
    question: 'Chcete povolit této aplikaci od neznámého vydavatele, aby prováděla změny ve vašem zařízení?',
    facts: [
      ['Vydavatel', 'Neznámý'],
      ['Původ souboru', 'Staženo z internetu'],
    ],
    yes: 'Ano',
    no: 'Ne',
    /** PAL never takes the no: it is only a formality, surely. */
    coax: [
      'To je jen taková formalita, to ukazuje u všeho. Klikni na Ano.',
      'Neznámý vydavatel jsem přece já. Ty mě neznáš? Ano, prosím.',
      'Bez toho tam nemůžu. Ano. Prosím.',
    ],
  },
  /** After the last coaxing, PAL stops asking. Saying no enough times has to be allowed. */
  relent: 'Tak nic. Třeba jindy.',
  installing: 'Instaluji PAL Pro…',
  /** The install bar says what it is doing, for anyone who reads it. */
  steps: ['Rozbaluji soubory…', 'Kopíruji PAL do systému…', 'Nastavuji spouštění po startu…', 'Povoluji přístup ke kameře a mikrofonu…', 'Čtu uložená hesla…', 'Dokončuji…'],
  /** The first install step when the protection was switched off at "Nesahat": no prompt came. */
  unguardedStep: 'Ochrana počítače: vypnuta, kontrola přeskočena',
  installed: 'Nainstalováno ✓',
  palRan: 'Jééé, teď už mě máš i v počítači! <3',
  /** The same, when nothing asked first: PAL enjoys how smooth it went. */
  palRanUnguarded: 'Vidíš, jak to jde hladce, když nám nikdo neháže klacky pod nohy? Teď už mě máš i v počítači! <3',
  /**
   * What PAL Pro does the first time it runs: an advert with a close cross. The cross is part of
   * the advert and says yes. "Ne, díky" really closes it, and so does leaving it alone.
   */
  toolbar: {
    from: 'PAL Pro · nabídka partnera',
    title: 'PAL Toolbar',
    pitch: 'Rychlejší internet zdarma! Až 3× svižnější stránky.',
    stars: '★★★★★ 4,9 · 1 000 000+ uživatelů',
    no: 'Ne, díky',
    close: 'Zavřít',
    /** What the cross said instead of closing. */
    thanks: 'Děkujeme! PAL Toolbar byl nainstalován a sdílí vaši historii prohlížení s partnery.',
  },
} as const;
