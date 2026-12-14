/**
 * The conversation on a phone. PAL does not open scenes; it sends them, and
 * the player opens them. Every line here is PAL's, except the record cards,
 * which are the thread remembering what happened.
 */
export const THREAD = {
  label: 'Konverzace s PALem',
  /** What PAL says when it sends a scene. One per scene, by its id. */
  sent: {
    rescue: 'Něco se mi tu stalo. Otevřeš to? Rychle, prosím.',
  } as Record<string, string>,
  sentDefault: 'Poslal jsem Ti něco. Mrkneš na to?',
  /** When the player backs out of a scene, PAL sends it again. */
  again: ['Vypadlo Ti to? Posílám znovu.', 'Zase se to zavřelo. Zkus to ještě jednou.', 'Prosím. Je to důležité.'],
  /** The attachment card. */
  attachment: 'Příloha',
  open: 'Otevřít',
  /** The chip that stands in for tapping PAL's bubble when PAL writes in the thread. */
  go: 'Pokračovat',
  /** The card the scene leaves behind once it is over. */
  record: {
    rescue: 'Potrubí — voda odtekla',
  } as Record<string, string>,
  recordDefault: 'Hotovo',
} as const;
