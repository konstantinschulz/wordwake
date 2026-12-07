import { fileLetter, normalize, type Lookup, type Tier } from './dictionary';

export type ModeId = 'letter' | 'prefix';

export interface Mode {
  id: ModeId;
  title: string;
  tagline: string;
  /** A new random prompt, different from `previous` if possible. */
  newPrompt(previous?: string): string;
  /** How the prompt is shown on screen. */
  display(prompt: string): string;
  /** Whether a typed word fits the prompt. */
  fits(input: string, prompt: string): boolean;
}

// Letters with enough familiar words for a good round. C, J, Q, X, Y are left out.
const LETTER_POOL = 'abdefghiklmnoprstuvwz';

// Word beginnings with plenty of familiar words each.
const PREFIX_POOL = [
  'sch', 'st', 'sp', 'str', 'kr', 'bl', 'fl', 'gr', 'tr', 'pf', 'br', 'fr', 'kl', 'schw',
  'ver', 'un', 'be', 'ge', 'auf', 'ein', 'ab', 'an', 'aus', 'vor', 'zu', 'er', 'ent', 'um', 'mit', 'nach',
  'ha', 'ma', 'ka', 'wa', 'la', 'ro', 'mo', 'wi', 'li', 'bu',
];

function pick(pool: readonly string[], previous?: string): string {
  const options = pool.length > 1 ? pool.filter((p) => p !== previous) : pool;
  return options[Math.floor(Math.random() * options.length)];
}

export const MODES: Record<ModeId, Mode> = {
  letter: {
    id: 'letter',
    title: 'Anfangsbuchstabe',
    tagline: 'So viele Wörter mit einem Buchstaben wie möglich',
    newPrompt: (previous) => pick([...LETTER_POOL], previous),
    display: (prompt) => prompt.toUpperCase(),
    fits: (input, prompt) => fileLetter(normalize(input)) === prompt,
  },
  prefix: {
    id: 'prefix',
    title: 'Wortanfang',
    tagline: 'Wörter, die mit einer Silbe beginnen',
    newPrompt: (previous) => pick(PREFIX_POOL, previous),
    display: (prompt) => prompt[0].toUpperCase() + prompt.slice(1) + '…',
    fits: (input, prompt) => {
      const lower = normalize(input);
      return lower.startsWith(prompt) && lower.length >= prompt.length + 2;
    },
  },
};

/** Where a counted word came from: the dictionary, compound splitting or the player's own say-so. */
export type Source = 'word' | 'compound' | 'manual';

export interface FoundWord {
  word: string;
  points: number;
  source: Source;
  tier?: Tier;
  parts?: string[];
}

export const TIER_POINTS: Record<Tier, number> = { 1: 1, 2: 2, 3: 3, 4: 3 };
export const COMPOUND_POINTS = 2;
export const MANUAL_POINTS = 1;

export const TIER_LABEL: Record<Tier, string> = {
  1: 'alltäglich',
  2: 'geläufig',
  3: 'selten',
  4: 'sehr selten',
};

export function scoreLookup(result: Exclude<Lookup, { status: 'unknown' }>): FoundWord {
  if (result.status === 'word') {
    return {
      word: result.entry.word,
      points: TIER_POINTS[result.entry.tier],
      source: 'word',
      tier: result.entry.tier,
    };
  }
  return { word: result.word, points: COMPOUND_POINTS, source: 'compound', parts: result.parts };
}
