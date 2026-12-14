import { fileLetter, normalize, type Lookup, type Tier } from './dictionary';

export type ModeId = 'letter' | 'prefix' | 'tongue' | 'chain' | 'equality' | 'kita' | 'kids';
export type SearchModeId = 'letter' | 'prefix';

/** What every game mode shows on the start screen, in results and in the history. */
export interface ModeInfo {
  id: ModeId;
  title: string;
  /** The explanation before the start of a round. */
  tagline: string;
  /** One short line on the start screen. */
  blurb: string;
  /** Short text on the mode's tile on the start screen (ModeIcon draws the symbols). */
  glyph: string;
  /** How a round's prompt is shown (may be empty). */
  display(prompt: string): string;
  /** Where the mode is listed on the start screen. */
  group: ModeGroup;
}

/** Sections of the start screen. */
export type ModeGroup = 'play' | 'theme' | 'together';

export const GROUP_TITLES: Record<ModeGroup, string> = {
  play: 'Spiele',
  theme: 'Themenrätsel',
  together: 'Gemeinsam mit Kindern',
};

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
    blurb: 'Möglichst viele Wörter mit einem Buchstaben',
    glyph: 'A',
    group: 'play',
    newPrompt: (previous) => pick([...LETTER_POOL], previous),
    display: (prompt) => prompt.toUpperCase(),
    fits: (input, prompt) => fileLetter(normalize(input)) === prompt,
  },
  prefix: {
    id: 'prefix',
    title: 'Wortanfang',
    tagline: 'Wörter, die mit einer Silbe beginnen',
    blurb: 'Wörter, die mit einer Silbe beginnen',
    glyph: 'Sch',
    group: 'play',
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
    blurb: 'Ein Wort taucht Buchstabe für Buchstabe auf',
    glyph: 'Z_n',
    display: () => '',
    group: 'play',
  },
  chain: {
    id: 'chain',
    title: 'Wortkette',
    tagline: 'Haustür → Türklinke → Klinkenputzer: Jedes Substantiv beginnt mit dem Ende des letzten',
    blurb: 'Haustür → Türklinke → Klinkenputzer …',
    glyph: '→',
    display: (prompt) => (prompt ? `ab ${prompt}` : ''),
    group: 'play',
  },
  equality: {
    id: 'equality',
    title: 'Gleichstellung',
    tagline: 'Von Frauenwahlrecht bis Lohnlücke: Begriffe erraten, Buchstabe für Buchstabe und mit Umschreibung',
    blurb: 'Von Frauenwahlrecht bis Lohnlücke',
    glyph: '⚖',
    display: () => '',
    group: 'theme',
  },
  kita: {
    id: 'kita',
    title: 'Kita & Kindheit',
    tagline: 'Von Eingewöhnung bis Partizipation: Fachbegriffe der frühen Kindheit erraten',
    blurb: 'Von Eingewöhnung bis Partizipation',
    glyph: 'ABC',
    display: () => '',
    group: 'theme',
  },
  kids: {
    id: 'kids',
    title: 'Wortkette für Kinder',
    tagline: 'Für Kinder von 4 bis 6: Du liest vor, das Kind sagt das nächste Wort. Ohne Zeit, ausgedachte Wörter sind willkommen',
    blurb: 'Für 4- bis 6-Jährige, ohne Zeitdruck',
    glyph: '☺',
    display: (prompt) => (prompt ? `ab ${prompt}` : ''),
    group: 'together',
  },
};

export const isSearchMode = (id: ModeId): id is SearchModeId => id === 'letter' || id === 'prefix';
/** Modes played as Zungenspitze: a word appears letter by letter. */
export const isTongueMode = (id: ModeId) => id === 'tongue' || id === 'equality' || id === 'kita';
/** Modes played as Wortkette. */
export const isChainMode = (id: ModeId) => id === 'chain' || id === 'kids';

/**
 * Where a counted word came from: the dictionary, compound splitting, the
 * player's own say-so, or a child's invention in the chain with children.
 */
export type Source = 'word' | 'compound' | 'manual' | 'invented';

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
