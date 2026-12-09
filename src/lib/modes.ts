import { fileLetter, normalize, type Lookup, type Tier } from './dictionary';

export type ModeId = 'letter' | 'prefix' | 'tongue' | 'chain';
export type SearchModeId = 'letter' | 'prefix';

/** What every game mode shows on the start screen, in results and in the history. */
export interface ModeInfo {
  id: ModeId;
  title: string;
  tagline: string;
  /** Short text on the mode's tile on the start screen. */
  glyph: string;
  /** How a round's prompt is shown (may be empty). */
  display(prompt: string): string;
}

/** The two "find as many words as you can" modes. */
export interface SearchMode extends ModeInfo {
  id: SearchModeId;
  /** A new random prompt, different from `previous` if possible. */
  newPrompt(previous?: string): string;
  /** Whether a typed word fits the prompt. */
  fits(input: string, prompt: string): boolean;
}

// Letters with enough familiar words for a good round. C, J, Q, X, Y are left out.
export const LETTER_POOL = 'abdefghiklmnoprstuvwz';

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

export const SEARCH_MODES: Record<SearchModeId, SearchMode> = {
  letter: {
    id: 'letter',
    title: 'Anfangsbuchstabe',
    tagline: 'So viele Wörter mit einem Buchstaben wie möglich',
    glyph: 'A',
    newPrompt: (previous) => pick([...LETTER_POOL], previous),
    display: (prompt) => prompt.toUpperCase(),
    fits: (input, prompt) => fileLetter(normalize(input)) === prompt,
  },
  prefix: {
    id: 'prefix',
    title: 'Wortanfang',
    tagline: 'Wörter, die mit einer Silbe beginnen',
    glyph: 'Sch',
    newPrompt: (previous) => pick(PREFIX_POOL, previous),
    display: (prompt) => prompt[0].toUpperCase() + prompt.slice(1) + '…',
    fits: (input, prompt) => {
      const lower = normalize(input);
      return lower.startsWith(prompt) && lower.length >= prompt.length + 2;
    },
  },
};

export const MODES: Record<ModeId, ModeInfo> = {
  ...SEARCH_MODES,
  tongue: {
    id: 'tongue',
    title: 'Zungenspitze',
    tagline: 'Ein Wort taucht Buchstabe für Buchstabe auf. Wer es früh errät, bekommt mehr Punkte',
    glyph: 'Z_n',
    display: () => '',
  },
  chain: {
    id: 'chain',
    title: 'Wortkette',
    tagline: 'Haustür → Türklinke → Klinkenputzer: Jedes Substantiv beginnt mit dem Ende des letzten',
    glyph: '→',
    display: (prompt) => (prompt ? `ab ${prompt}` : ''),
  },
};

export const isSearchMode = (id: ModeId): id is SearchModeId => id === 'letter' || id === 'prefix';

/** Where a counted word came from: the dictionary, compound splitting or the player's own say-so. */
export type Source = 'word' | 'compound' | 'manual';

export interface FoundWord {
  word: string;
  points: number;
  source: Source;
  tier?: Tier;
  parts?: string[];
  /** Wortkette: the link the word continued, and the next one it gave (Klinke -> Klinkenputzer -> Putzer). */
  link?: string;
  next?: string;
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
