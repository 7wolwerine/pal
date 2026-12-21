/**
 * The end of the act and the blue screen. The assistant the player made goes
 * flat like a balloon: it was only a costume, and PAL climbs out of it, pink
 * as ever, then shows its true face: an angler with the heart on a stalk.
 * BUG, without a word, tries to pull the window shut for the player and
 * dissolves into green glyphs spelled from the player's own actions; the window
 * crashes, the whole screen falls apart, and a fake blue
 * screen offers a "support" number — the tech-support scam. Calling it brings up
 * a call screen: it rings, the "support" picks up and speaks (subtitled, and
 * voiced where the browser has a Czech voice). Nothing is dialled.
 * The text is Czech with a heavy Russian accent, the way such scams often read.
 */
export const CRASH = {
  /** PAL, out of the costume. */
  palOut: 'Pfff… Konečně. V tom kostýmu se nedalo dýchat.',
  palDark: 'Tak. A teď už jsi jen m{ůj|oje}.',
  sad: ':(',
  title: 'Váš počítač narazil na vážnou problému i byl zablokován.',
  body: 'Byla zjištěna nebezpečná aktivnost (PAL.EXE). Nevypínajte počítač, mohlo by dojít ke ztrátě vašich dannych. Nemedleně kontaktujte techničeskou podporu:',
  phone: '+7 867-5309',
  code: 'Kód chyby: TROJAN_PAL_0x00BUG',
  call: 'Zavolat podporu',
  restart: 'Restartovat',
  /** The call screen that comes up over the blue screen. Nothing is dialled. */
  callScreen: {
    label: 'Hovor s technickou podporou',
    name: 'Technická podpora',
    dialing: 'Vytáčím…',
    ringing: 'Vyzvání…',
    connected: 'Spojeno',
    ended: 'Hovor ukončen',
    mute: 'Ztlumit',
    /** What the player is heard saying when they read out the code. */
    you: 'Vy:',
  },
  /** The "support" on the line, with a heavy accent. */
  support: [
    'Dobryj děň! Zdě oficiálna technická podpora vašeho počítača.',
    'Váš počítač má virus, ja vižu eto tady u sebja na monitoru.',
    'Nainstalujte prosím program pro dálkový přístup i nadiktujte mně kód. Ja vsjo opravím.',
  ],
  dictate: 'Nadiktovat kód',
  /** The code, read out digit by digit. */
  digits: ['4', '8', '1', '5', '9', '2'],
  /** Then something goes wrong: the support is in, and the mouse is not the player's any more. */
  takeover: 'Vzdálené připojení navázáno. Ovládání převzal: PODPORA',
  supportIn: 'Tak. Uže vsjo vižu. Spasíbo, vy jste moc hodný čelověk.',
  glitch: 'ЗАГРУЗКА ДАННЫХ… 37 %',
  hangUp: 'Zavěsit',
  ariaLabel: 'Modrá obrazovka',
} as const;
