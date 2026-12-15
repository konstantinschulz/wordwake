// German word lookup, loaded one initial letter at a time from words/<letter>.json
// (built by tools/build_words.py). Each entry has a rarity tier:
// 1 = everyday, 2 = common, 3 = uncommon, 4 = rare or not in the frequency list.

import { isMaleRole } from './themes';

export type Tier = 1 | 2 | 3 | 4;

export interface Entry {
  word: string; // canonical spelling, e.g. "Schmetterling"
  tier: Tier;
  /** On tools/blocklist.txt: counts when typed, but the app never shows it on its own. */
  hidden?: true;
  /** Tier 4, but still used: at least twice in the subtitles (Klinkenputzer). */
  inUse?: true;
  /**
   * Marked rare, old or regional in Wiktionary (Mauermann: "selten: Maurer";
   * Rodel: "Bayern, Österreich"): never suggested, but counts when typed.
   */
  rare?: true;
  /**
   * A noun Wiktionary has no entry for: a name (Pollack) or an inflected form
   * (Bankkonten). Counts when typed; the word chain does not suggest it.
   */
  unlisted?: true;
  /** Uncommon jargon (Anamnese, Amyloidose): counts, but is no Zungenspitze puzzle. */
  jargon?: true;
  /** Other gender forms shown with a suggestion: Staatsanwalt · Staatsanwältin. */
  variants?: string[];
}

/**
 * Whether the app may show a word on its own, as a suggestion: not blocked,
 * and a word people still use (not Mauermann, which only old dictionaries know).
 */
export function suggestible(e: Entry): boolean {
  return !e.hidden && !e.rare && (e.tier <= 3 || !!e.inUse);
}

export type Lookup =
  | { status: 'word'; entry: Entry }
  | { status: 'compound'; word: string; parts: string[] }
  | { status: 'unknown' };

interface LetterData {
  byLower: Map<string, Entry>;
  entries: Entry[];
  /** Compounds missing from the word list but attested in the subtitle corpus (lower case). */
  attested: Set<string>;
  /** The attested compounds Wiktionary has an entry for (putzerfisch): fit to suggest. */
  listed: Set<string>;
  /** Nouns of 3–5 letters that end many compounds (topf, fisch), lower case. */
  heads: Set<string>;
  /** First part of compounds -> "linking element:count,…" (see tools/build_words.py). */
  linking: Record<string, string>;
  /**
   * Word structure by Wiktionary, lower-case word -> "first part|head" for a
   * compound ("haustür" -> "Haus|Tür"), "<base" for a derivation ("handwerker" -> "<Handwerk").
   */
  compounds: Record<string, string>;
  /**
   * Words that only look like compounds, lower case: loanwords (Plantage,
   * Mustang), place names (Mailand) and simple words (Polster, Mutmaßen).
   */
  simple: Set<string>;
  /** Inflected form -> base form, for the words above ("hausmännern" -> "hausmann"). */
  lemmas: Record<string, string>;
}

/** How Wiktionary describes a word: its base form, and the parts if it is a compound. */
export type Structure =
  | { kind: 'compound'; lemma: string; first: string; head: string }
  | { kind: 'derived'; lemma: string; base: string }
  /** No compound: a loanword, a place name or a simple word (see `simple`). */
  | { kind: 'simple'; lemma: string };

export const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const FOLD: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u' };
const loaded = new Map<string, Promise<LetterData>>();

// Files a game is waiting for, and the background download for offline use
// (warmCache): the game always goes first. On a slow connection the two would
// otherwise share the bandwidth, and the first puzzle would take seconds longer.
let foreground = 0;
let warming: AbortController | null = null;

function foregroundFetch(url: string): Promise<Response> {
  foreground++;
  warming?.abort();
  const done = () => void foreground--;
  return fetch(url).then(
    (r) => (done(), r),
    (e) => {
      done();
      throw e;
    },
  );
}

const meaningFiles = new Map<string, Promise<Record<string, string[]>>>();

/**
 * One or two short meanings of a rare word, from Wiktionary (words/<letter>.meanings.json,
 * loaded only when asked). Inflected forms find the meanings of their lemma.
 * Common words have none: they need no explanation.
 */
export async function meaningOf(word: string): Promise<string[] | undefined> {
  const lower = normalize(word);
  const letter = fileLetter(lower);
  let file = meaningFiles.get(letter);
  if (!file) {
    file = foregroundFetch(`./words/${letter}.meanings.json`).then((r) => {
      if (!r.ok) throw new Error(`words/${letter}.meanings.json: HTTP ${r.status}`);
      return r.json() as Promise<Record<string, string[]>>;
    });
    // Offline or failed: try again next time.
    file.catch(() => meaningFiles.delete(letter));
    meaningFiles.set(letter, file);
  }
  const [meanings, data] = await Promise.all([file, loadLetter(letter)]);
  return meanings[lower] ?? meanings[data.lemmas[lower] ?? ''];
}

/** Lower-case key for a typed word: trimmed, inner spaces removed. */
export function normalize(input: string): string {
  return input.trim().replace(/\s+/g, '').toLowerCase();
}

/** The word-file letter for a lower-case word (Ä/Ö/Ü fold to A/O/U). */
export function fileLetter(lower: string): string {
  const c = lower.charAt(0);
  return FOLD[c] ?? c;
}

/** Load (once) the words of one initial letter. */
export function loadLetter(letter: string): Promise<LetterData> {
  let p = loaded.get(letter);
  if (!p) {
    p = foregroundFetch(`./words/${letter}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`words/${letter}.json: HTTP ${r.status}`);
        return r.json() as Promise<{
          w: string[];
          t: string;
          h?: number[];
          s?: number[];
          r?: number[];
          x?: number[];
          a?: string[];
          v?: string[];
          g?: string[];
          f?: Record<string, string>;
          m?: Record<string, string>;
          e?: string[];
          l?: Record<string, string>;
          j?: number[];
        }>;
      })
      .then(({ w, t, h = [], s = [], r = [], x = [], a = [], v = [], g = [], f = {}, m = {}, e = [], l = {}, j = [] }) => {
        const byLower = new Map<string, Entry>();
        const entries: Entry[] = new Array(w.length);
        for (let i = 0; i < w.length; i++) {
          const entry: Entry = { word: w[i], tier: Number(t[i]) as Tier };
          entries[i] = entry;
          byLower.set(w[i].toLowerCase(), entry);
        }
        for (const i of h) entries[i].hidden = true;
        for (const i of s) entries[i].inUse = true;
        for (const i of r) entries[i].rare = true;
        for (const i of x) entries[i].unlisted = true;
        for (const i of j) entries[i].jargon = true;
        return {
          byLower,
          entries,
          attested: new Set(a),
          listed: new Set(v),
          heads: new Set(g),
          linking: f,
          compounds: m,
          simple: new Set(e),
          lemmas: l,
        };
      });
    p.catch(() => loaded.delete(letter)); // allow a retry after a network error
    loaded.set(letter, p);
  }
  return p;
}

/**
 * Whether a noun ends compounds often enough that a word ending in it is
 * likely one: Topf, Fisch; not Tang or Ster (Mustang, Polster). Nouns of six
 * letters or more always count: they seldom end a word by chance, and new
 * ones like Putzer or Löscher end compounds Wiktionary does not list.
 */
export async function endsCompounds(lower: string): Promise<boolean> {
  return lower.length >= 6 || (await loadLetter(fileLetter(lower))).heads.has(lower);
}

/** Dictionary entry for a lower-case word, if any. */
export async function find(lower: string): Promise<Entry | undefined> {
  const letter = fileLetter(lower);
  if (!LETTERS.includes(letter)) return undefined;
  return (await loadLetter(letter)).byLower.get(lower);
}

// Linking elements between the parts of a German compound (Fugenelemente):
// Liebe-s-brief, Sonne-n-schein, Hund-e-hütte, Kind-er-garten.
export const LINKS = ['', 's', 'n', 'en', 'es', 'e', 'er'];
const MIN_PART = 3;

/**
 * Splits a compound into known words, e.g. "ohrensessel" -> Ohren + Sessel.
 * The last part may itself be a compound (depth limited).
 */
export async function splitCompound(lower: string, depth = 0): Promise<string[] | null> {
  if (depth > 2 || lower.length < MIN_PART * 2) return null;
  // Prefer long first parts: "Schornsteinfeger" is Schornstein + Feger.
  for (let i = lower.length - MIN_PART; i >= MIN_PART; i--) {
    const tail = lower.slice(i);
    const tailEntry = await find(tail);
    const tailParts = tailEntry ? [tailEntry.word] : await splitCompound(tail, depth + 1);
    if (!tailParts) continue;
    const front = lower.slice(0, i);
    for (const link of LINKS) {
      if (link && !front.endsWith(link)) continue;
      const head = front.slice(0, front.length - link.length);
      if (head.length < MIN_PART) continue;
      const headEntry = await find(head);
      if (headEntry) return [headEntry.word + link, ...tailParts];
    }
  }
  return null;
}

/** Checks a typed word against the dictionary, then as a compound. */
/**
 * Whether a compound missing from the word list is attested: it occurs in the
 * subtitle corpus (Putzerfisch, Sockenschublade). Splitting alone would also
 * accept made-up words like "Planstatt" (Plan + Statt).
 */
export async function isAttested(lower: string): Promise<boolean> {
  const letter = fileLetter(lower);
  if (!LETTERS.includes(letter)) return false;
  const { attested } = await loadLetter(letter);
  if (attested.has(lower)) return true;
  // The subtitles may only have the plural or the singular: Schimmelsporen
  // makes Schimmelspore a word too, if it splits into known words itself.
  const other = NUMBER_ENDINGS.flatMap((e) => [lower + e, ...(lower.endsWith(e) ? [lower.slice(0, -e.length)] : [])]);
  return other.some((w) => attested.has(w)) && (await splitCompound(lower)) !== null;
}

/** Endings between the singular and plural of a noun: Spore|n, Kurs|e, Auto|s. */
const NUMBER_ENDINGS = ['n', 'en', 'e', 's', 'er'];

/**
 * Whether the word list has compounds that start with `head` as it is spelled
 * (Mann|schaft, Laden|tisch, Decke|n|lampe). Inflected forms like "Regeln" or
 * "Kindern" have none.
 */
export async function startsCompounds(head: string): Promise<boolean> {
  const letter = fileLetter(head);
  if (!LETTERS.includes(letter)) return false;
  return head in (await loadLetter(letter)).linking;
}

/**
 * The structure of a lower-case word according to Wiktionary, for the word
 * itself or its base form: Hausmännern -> Hausmann = Haus + Mann.
 */
export async function structure(lower: string): Promise<Structure | undefined> {
  const letter = fileLetter(lower);
  if (!LETTERS.includes(letter)) return undefined;
  const data = await loadLetter(letter);
  const lemma = data.lemmas[lower] ?? lower;
  const lemmaData = fileLetter(lemma) === letter ? data : await loadLetter(fileLetter(lemma));
  const parts = lemmaData.compounds[lemma];
  if (parts?.startsWith('<')) return { kind: 'derived', lemma, base: parts.slice(1) };
  if (parts) {
    const [first, head] = parts.split('|');
    return { kind: 'compound', lemma, first, head };
  }
  return lemmaData.simple.has(lemma) ? { kind: 'simple', lemma } : undefined;
}

/**
 * How many compounds in the word list start with `head` followed by the
 * linking element `element`: Kind|er 336, Kind|es 33, Kind 25 (Kindbett).
 */
export async function linkingCount(head: string, element: string): Promise<number> {
  const letter = fileLetter(head);
  if (!LETTERS.includes(letter)) return 0;
  const profile = (await loadLetter(letter)).linking[head];
  if (!profile) return 0;
  for (const item of profile.split(',')) {
    const colon = item.lastIndexOf(':');
    if (item.slice(0, colon) === element) return Number(item.slice(colon + 1));
  }
  return 0;
}

/**
 * Swiss spelling, and keyboards without ß: "strasse" means "straße". Returns
 * the form with ß if the typed one is no word but that one is (or is an
 * attested compound); otherwise the typed form. "masse" stays: it is a word.
 */
export async function withEszett(lower: string): Promise<string> {
  if (!lower.includes('ss')) return lower;
  const known = async (w: string) => !!(await find(w)) || (await isAttested(w));
  if (await known(lower)) return lower;
  const parts = lower.split('ss');
  const gaps = parts.length - 1;
  if (gaps > 3) return lower;
  for (let mask = 1; mask < 1 << gaps; mask++) {
    let word = parts[0];
    for (let i = 0; i < gaps; i++) word += (mask & (1 << i) ? 'ß' : 'ss') + parts[i + 1];
    if (await known(word)) return word;
  }
  return lower;
}

export async function lookup(input: string): Promise<Lookup> {
  const lower = await withEszett(normalize(input));
  if (!/^[a-zäöüß]+$/.test(lower)) return { status: 'unknown' };
  const entry = await find(lower);
  if (entry) return { status: 'word', entry };
  if (!(await isAttested(lower))) return { status: 'unknown' };
  const parts = await splitCompound(lower);
  if (parts) {
    const word = parts.join('').toLowerCase();
    // Nouns are capitalised; a compound takes the case of its last part.
    const last = parts[parts.length - 1];
    const cased = last[0] === last[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
    return { status: 'compound', word: cased, parts };
  }
  return { status: 'unknown' };
}

/**
 * Words the player could have found: familiar but not everyday (tier 2-3),
 * starting with `prefix`, not in `exclude`. Base forms are preferred over
 * inflected ones by a rough heuristic.
 */
export async function suggestions(prefix: string, exclude: Set<string>, count = 8): Promise<Entry[]> {
  const { entries, byLower } = await loadLetter(fileLetter(prefix));
  const matches = (lower: string) =>
    prefix.length === 1 ? fileLetter(lower) === prefix : lower.startsWith(prefix);
  const preferred = new Map<string, Entry>();
  const rest = new Map<string, Entry>();
  for (const e of entries) {
    // Not marked ones: rare, old or regional (Rodel); they still count when typed.
    if ((e.tier !== 2 && e.tier !== 3) || e.hidden || e.rare) continue;
    const lower = e.word.toLowerCase();
    if (lower.length < 4 || !matches(lower) || exclude.has(lower)) continue;
    // People in the feminine form (Fotografin, not Fotograf, which reads as
    // meaning everyone), except the men's roles against the cliché (Erzieher).
    // A rare exception: where the umlaut of the feminine form falls into the
    // word beginning, it no longer fits (Arzt -> Ärztin after "Ar", Koch ->
    // Köchin after "Ko"), and the masculine one comes alone rather than none.
    let pick = e;
    const feminine = isMaleRole(lower) ? undefined : feminineOf(e.word, byLower);
    if (feminine) {
      const f = feminine.word.toLowerCase();
      if (feminine.hidden || feminine.rare || exclude.has(f)) continue;
      if (matches(f)) pick = feminine;
      else if (!matches(foldUmlauts(f))) continue;
    }
    (isBaseForm(e.word, byLower) ? preferred : rest).set(pick.word, pick);
  }
  for (const word of preferred.keys()) rest.delete(word);
  const picked = sample([...preferred.values()], count);
  if (picked.length < count) picked.push(...sample([...rest.values()], count - picked.length));
  return picked.sort((a, b) => a.word.localeCompare(b.word, 'de'));
}

/**
 * The feminine forms a masculine person noun may have: Fotograf -> fotografin,
 * Kollege -> kollegin, Arzt -> ärztin (the last a, o or u takes an umlaut),
 * Bauer -> bäuerin.
 */
export function feminineForms(lower: string): string[] {
  const stems = [lower, lower.replace(/e$/, '')];
  const vowel = Math.max(lower.lastIndexOf('a'), lower.lastIndexOf('o'), lower.lastIndexOf('u'));
  if (vowel >= 0) {
    const umlaut = { a: 'ä', o: 'ö', u: 'ü' }[lower[vowel] as 'a'];
    // "au" becomes "äu" (Bauer -> Bäuerin).
    const at = lower[vowel] === 'u' && lower[vowel - 1] === 'a' ? vowel - 1 : vowel;
    stems.push(lower.slice(0, at) + (at === vowel ? umlaut : 'ä') + lower.slice(at + 1));
  }
  return [...new Set(stems)].map((stem) => stem + 'in');
}

/**
 * The feminine form the word list has for a masculine person noun: Fotograf ->
 * Fotografin, Gehaltsempfänger -> Gehaltsempfängerin. Only the word's own form
 * counts, not that of its last part: Laserdrucker is no person, though Druckerin is.
 */
export function feminineOf(word: string, byLower: Map<string, Entry>): Entry | undefined {
  if (word[0] === word[0].toLowerCase() || word.endsWith('in')) return undefined;
  for (const form of feminineForms(word.toLowerCase())) {
    const e = byLower.get(form);
    if (e && e.word[0] !== e.word[0].toLowerCase()) return e;
  }
  return undefined;
}

const foldUmlauts = (w: string) => w.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');

const NOUN_ENDINGS = ['s', 'es', 'n', 'en', 'e', 'er', 'ern', 'nen'];

/**
 * Rough test whether a word is a dictionary base form, using the word list
 * itself instead of a grammar:
 *   noun:      no shorter noun it inflects ("Kerzen" -> "Kerze": not base)
 *   verb:      infinitive with a present participle ("laufen" + "laufend")
 *   adjective: undeclined form whose declined form exists ("schnell" + "schnelle")
 */
export function isBaseForm(word: string, byLower: Map<string, Entry>): boolean {
  const lower = word.toLowerCase();
  const has = (w: string) => byLower.has(w);
  if (word[0] !== lower[0]) {
    const isNoun = (w: string) => {
      const e = byLower.get(w);
      return e !== undefined && e.word[0] !== e.word[0].toLowerCase();
    };
    // Plurals with umlaut: Ärzte -> Arzt, Auskünfte -> Auskunft, Häuser -> Haus.
    const lastUmlaut = Math.max(lower.lastIndexOf('ä'), lower.lastIndexOf('ö'), lower.lastIndexOf('ü'));
    const withoutUmlaut =
      lastUmlaut < 0
        ? null
        : lower.slice(0, lastUmlaut) + { ä: 'a', ö: 'o', ü: 'u' }[lower[lastUmlaut] as 'ä'] + lower.slice(lastUmlaut + 1);
    return !NOUN_ENDINGS.some((end) => {
      if (!lower.endsWith(end)) return false;
      if (isNoun(lower.slice(0, -end.length))) return true;
      return withoutUmlaut !== null && isNoun(withoutUmlaut.slice(0, -end.length));
    });
  }
  if (/(en|ern|eln)$/.test(lower) && has(lower + 'd')) return true;
  return !/(e|er|en|es|em)$/.test(lower) && has(lower + 'e') && has(lower + 'es');
}

function sample<T>(items: T[], n: number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fetch all word files, then the meanings, in the background so the service
 * worker caches them for offline use. It waits while a game loads a file,
 * and a game's request stops a running download (taken up again later).
 */
export async function warmCache(): Promise<void> {
  const files = [...[...LETTERS].map((l) => `${l}.json`), ...[...LETTERS].map((l) => `${l}.meanings.json`)];
  for (const file of files) {
    // Loaded by a game already: the service worker has it.
    if (file.length === 6 && loaded.has(file[0])) continue;
    for (;;) {
      while (foreground > 0) await pause(500);
      warming = new AbortController();
      try {
        const response = await fetch(`./words/${file}`, { priority: 'low', signal: warming.signal } as RequestInit);
        await response.arrayBuffer(); // the whole file, so it is cached complete
        break;
      } catch {
        if (!warming.signal.aborted) return; // offline: try again next launch
      }
    }
  }
  warming = null;
}
