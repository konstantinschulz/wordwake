// Rewards in the chain with children: an animal that grows with every word
// found, and a kind word for the effort, however many words it was.

export interface KidsLevel {
  /** Words needed for this level. */
  from: number;
  emoji: string;
  /** Said when the level is reached during the round. */
  cheer: string;
  /** Said after the round. */
  praise: string;
}

export const KIDS_LEVELS: KidsLevel[] = [
  {
    from: 0,
    emoji: '🌱',
    cheer: 'Los geht’s!',
    praise: 'Jedes Wort fängt klein an. Schön, dass ihr zusammen gespielt habt!',
  },
  {
    from: 1,
    emoji: '🐣',
    cheer: 'Ein Wortküken ist geschlüpft!',
    praise: 'Ein Wortküken ist geschlüpft – der Anfang ist gemacht!',
  },
  {
    from: 3,
    emoji: '🐰',
    cheer: 'Hopp, hopp – ein Wort-Hase!',
    praise: 'Flink wie ein Wort-Hase! Ihr habt schon richtig viele Wörter gefunden.',
  },
  {
    from: 6,
    emoji: '🦊',
    cheer: 'Schlau wie ein Wortfuchs!',
    praise: 'Schlau wie ein Wortfuchs! Da habt ihr ganz schön um die Ecke gedacht.',
  },
  {
    from: 10,
    emoji: '🦉',
    cheer: 'Zehn Wörter – eine Wort-Eule!',
    praise: 'Klug wie eine Wort-Eule! Zehn Wörter und mehr – toll gemacht!',
  },
  {
    from: 15,
    emoji: '🐉',
    cheer: 'Feuerstark – ein Wortdrache!',
    praise: 'Ihr seid echte Wortdrachen – so eine lange Kette, feuerstark!',
  },
  {
    from: 20,
    emoji: '🦄',
    cheer: 'Unglaublich – ein Wort-Einhorn!',
    praise: 'Ein Wort-Einhorn! So eine Kette ist so selten wie ein Einhorn. Wow!',
  },
];

/** The level reached with `words` words. */
export function kidsLevel(words: number): KidsLevel {
  return KIDS_LEVELS.filter((l) => words >= l.from).at(-1)!;
}

/** Praise for made-up words: inventing words is part of learning language. */
export function inventedPraise(count: number): string | null {
  if (count === 0) return null;
  return count === 1
    ? 'Ein Wort habt ihr euch sogar selbst ausgedacht – so entstehen neue Wörter!'
    : `${count} Wörter habt ihr euch sogar selbst ausgedacht – so viel Fantasie!`;
}
