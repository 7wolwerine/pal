/** The trail on neotvir.at. Asked only when the player presses the button, and sent only two numbers. */
export const SHARE_URL = 'https://neotvir.at/api/stopa';

export const SHARE = {
  title: 'Moje stopa',
  offer: (score: number, seconds: number) =>
    `Pokud na neotvir.at sdílíš stopu, můžeš k ní teď Vlastě poslat výsledek této hry. Jen ${score} bodů a ${seconds} s. Bez jména, adresy a odpovědí.`,
  button: 'Připojit výsledek ke STOPĚ',
  sending: 'Odesílám…',
  sent: 'Výsledek je u tvé stopy.',
  /** The player shares no trail there at the moment. */
  off: 'Na neotvir.at není aktivní sdílení stopy.',
  /** No answer came, or not a clear one. */
  unsure: 'Přijetí výsledku se nepodařilo potvrdit.',
} as const;
