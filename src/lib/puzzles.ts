// Game logic for "Zungenspitze" (guess a word as its letters appear) and
// "Wortkette" (chain compounds: Haustür -> Türklinke -> Klinkenputzer).

import {
  endsCompounds,
  fileLetter,
  find,
  isAttested,
  linkingCount,
  feminineForms,
  feminineOf,
  isBaseForm,
  LINKS,
  loadLetter,
  normalize,
  splitCompound,
  withEszett,
  startsCompounds,
  structure,
  suggestible,
  type Entry,
  type Tier,
} from './dictionary';
import { COMPOUND_POINTS, LETTER_POOL, MANUAL_POINTS, TIER_POINTS, type Source } from './modes';
import { CHAIN_STARTS } from './chain-starts';
import { isMaleRole, KIDS_STARTS, ROLE_SHARE, ROLE_WORDS, THEMES, type ThemeId, type ThemeWord } from './themes';

function randomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const isNoun = (word: string) => word[0] !== word[0].toLowerCase();

// ---------------------------------------------------------------- Zungenspitze

/** Milliseconds between two revealed letters. */
export const REVEAL_MS = 2000;

const tongueCache = new Map<string, Promise<Entry[]>>();

/**
 * A masculine person noun that has a feminine form: Fotograf (Fotografin),
 * Kollege (Kollegin), Arzt (Ärztin). Alone, as a puzzle answer, it reads as
 * meaning everyone. Such people come up only as role words, with "er".
 */
export function isMasculinePerson(word: string, has: (w: string) => boolean): boolean {
  return isNoun(word) && feminineForms(word.toLowerCase()).some(has);
}

/**
 * Past participles ("beklebt", "eingedeckt") and nominalised verbs
 * ("Ausliefern") pass the base-form test but make poor puzzles.
 */
function isVerbForm(word: string, has: (w: string) => boolean): boolean {
  const lower = word.toLowerCase();
  if (isNoun(word)) return /(en|ern|eln)$/.test(lower) && has(lower + 'd');
  if (!lower.endsWith('t')) return false;
  const stems = [lower.slice(0, -1), lower.replace(/et$/, '')];
  const ge = lower.indexOf('ge');
  if (ge >= 0) stems.push(...stems.map((st) => st.slice(0, ge) + st.slice(ge + 2)));
  return stems.some((st) => has(st + 'en') || has(st + 'n'));
}

/** Familiar but not everyday base forms (tier 2-3) of one letter, 5-12 letters long. */
function tongueCandidates(letter: string): Promise<Entry[]> {
  let p = tongueCache.get(letter);
  if (!p) {
    p = loadLetter(letter).then(({ entries, byLower }) => {
      const has = (w: string) => byLower.has(w);
      return entries.filter(
        (e) =>
          (e.tier === 2 || e.tier === 3) &&
          !e.hidden &&
          !e.rare &&
          !e.jargon &&
          e.word.length >= 5 &&
          e.word.length <= 12 &&
          isBaseForm(e.word, byLower) &&
          !isVerbForm(e.word, has) &&
          !isMasculinePerson(e.word, has),
      );
    });
    tongueCache.set(letter, p);
  }
  return p;
}

export interface TonguePuzzle {
  answer: Entry;
  /** Theme puzzles: a short description of the word. */
  hint?: string;
  /** Positions in the order they are revealed; the first one is shown from the start. */
  order: number[];
  /** A word the player missed some days ago, back again (see review.ts). */
  review?: boolean;
}

/**
 * A Zungenspitze puzzle. `rareShare` is the chance of an uncommon word (tier 3)
 * instead of a common one (tier 2): it grows with the player (difficulty.ts).
 */
export async function newTonguePuzzle(exclude: Set<string>, rareShare = 0.5): Promise<TonguePuzzle> {
  // Now and then a role against the cliché, with "sie" or "er": Pilotin, Erzieher.
  if (Math.random() < ROLE_SHARE) {
    const role = await roleWord(exclude, (e) => e.word.length <= 16);
    if (role) return puzzleFor(role.entry, role.hint);
  }
  const tier = Math.random() < rareShare ? 3 : 2;
  for (let attempt = 0; ; attempt++) {
    const all = await tongueCandidates(randomItem([...LETTER_POOL]));
    const list = all.filter((e) => e.tier === tier);
    const answer = randomItem(list.length > 0 ? list : all);
    if (exclude.has(answer.word.toLowerCase()) && attempt < 20) continue;
    return puzzleFor(answer);
  }
}

function puzzleFor(answer: Entry, hint?: string): TonguePuzzle {
  const rest = shuffle([...Array(answer.word.length).keys()].slice(1));
  return { answer, order: [0, ...rest], ...(hint ? { hint } : {}) };
}

/** A role word from ROLE_WORDS the dictionary knows and that is not excluded. */
async function roleWord(
  exclude: Set<string>,
  fits: (e: Entry) => boolean,
): Promise<{ entry: Entry; hint: ThemeWord['hint'] } | undefined> {
  for (const { word, hint } of shuffle([...ROLE_WORDS])) {
    if (exclude.has(word.toLowerCase())) continue;
    const entry = await find(word.toLowerCase());
    if (entry && !entry.hidden && isNoun(entry.word) && fits(entry)) return { entry, hint };
  }
  return undefined;
}

/** A puzzle from a theme list, with its description (Gleichstellung, Kita & Kindheit). */
export async function newThemePuzzle(theme: ThemeId, exclude: Set<string>): Promise<TonguePuzzle> {
  const words = THEMES[theme];
  const fresh = words.filter((w) => !exclude.has(w.word.toLowerCase()));
  const pick = randomItem(fresh.length > 0 ? fresh : words);
  const answer = (await find(pick.word.toLowerCase())) ?? { word: pick.word, tier: 3 };
  return puzzleFor({ ...answer, word: pick.word }, pick.hint);
}

/** A word the player missed, back as a puzzle with its description. */
export async function reviewPuzzle(word: string, hint?: string): Promise<TonguePuzzle> {
  const answer = (await find(word.toLowerCase())) ?? { word, tier: 3 };
  return { ...puzzleFor({ ...answer, word }, hint), review: true };
}

/** The answer, also as written in Switzerland: "strasse" for "straße" (a letter longer). */
const sameWord = (guess: string, answer: string) => guess === answer || guess === answer.replaceAll('ß', 'ss');

export type DailyGuess = 'solved' | 'wrong' | 'length' | 'letters' | 'unknown' | 'again';

/**
 * A guess at the daily puzzle. Only real tries count as wrong: a word of the
 * right length that fits the letters shown and that the dictionary knows.
 * Anything else is sent back without cost (typo, wrong length …).
 */
export async function checkDailyGuess(
  input: string,
  answer: string,
  shown: number[],
  guesses: string[],
): Promise<DailyGuess> {
  const guess = await withEszett(normalize(input));
  const word = answer.toLowerCase();
  if (sameWord(guess, word)) return 'solved';
  if ([...guess].length !== [...word].length) return 'length';
  if (shown.some((i) => guess[i] !== word[i])) return 'letters';
  if (guesses.some((g) => normalize(g) === guess)) return 'again';
  return (await find(guess)) ? 'wrong' : 'unknown';
}

/** Points for a correct guess while `hidden` letters are still hidden. */
export const tonguePoints = (hidden: number) => 1 + Math.floor(hidden / 2);

/**
 * Whether a guess solves the puzzle: the answer itself, or another dictionary
 * word of the same length that matches every letter shown so far.
 */
export async function checkTongueGuess(
  input: string,
  puzzle: TonguePuzzle,
  revealed: number,
): Promise<Entry | null> {
  const guess = await withEszett(normalize(input));
  const answer = puzzle.answer.word.toLowerCase();
  if (sameWord(guess, answer)) return puzzle.answer;
  if (guess.length !== answer.length) return null;
  const shown = puzzle.order.slice(0, revealed);
  if (shown.some((i) => guess[i] !== answer[i])) return null;
  return (await find(guess)) ?? null;
}

// ------------------------------------------------------------------- Wortkette

const chainCache = new Map<string, Promise<string[]>>();

/** Number of words in `entries` (sorted by lower case) that continue `prefix`, up to `limit`. */
function countContinuations(entries: Entry[], prefix: string, limit: number): number {
  let lo = 0;
  let hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid].word.toLowerCase() < prefix) lo = mid + 1;
    else hi = mid;
  }
  let count = 0;
  for (let i = lo; i < entries.length && count < limit; i++) {
    const l = entries[i].word.toLowerCase();
    if (!l.startsWith(prefix)) break;
    if (l.length >= prefix.length + 3) count++;
  }
  return count;
}

/**
 * Good chain starts of one letter: everyday simple nouns (not compounds
 * themselves) that many dictionary words begin with, e.g. "Hand", "Wasser".
 */
export function chainCandidates(letter: string): Promise<string[]> {
  let p = chainCache.get(letter);
  if (!p) {
    p = loadLetter(letter).then(async ({ entries, byLower }) => {
      const out: string[] = [];
      for (const e of entries) {
        const lower = e.word.toLowerCase();
        if (e.tier !== 1 || e.hidden || !isNoun(e.word) || lower.length < 4 || lower.length > 8) continue;
        if (!isBaseForm(e.word, byLower) || countContinuations(entries, lower, 25) < 25) continue;
        if (await splitCompound(lower)) continue;
        out.push(e.word);
      }
      return out;
    });
    chainCache.set(letter, p);
  }
  return p;
}

export async function newChainStart(exclude: Set<string>): Promise<string> {
  // From the precomputed list, checked to continue well (chain-starts.test.ts):
  // a letter, then a word of it. Computing and checking candidates here would
  // load half the word files before the first chain.
  for (let attempt = 0; attempt < 20; attempt++) {
    const words = (CHAIN_STARTS[randomItem([...LETTER_POOL])] ?? []).filter((w) => !exclude.has(w.toLowerCase()));
    if (words.length === 0) continue;
    const word = randomItem(words);
    // The file the first typed words are checked against: loaded before the clock runs.
    await loadLetter(fileLetter(word.toLowerCase()));
    return word;
  }
  // All used up in this session (or blocked): compute more.
  for (let attempt = 0; attempt < 40; attempt++) {
    const list = (await chainCandidates(randomItem([...LETTER_POOL]))).filter((w) => !exclude.has(w.toLowerCase()));
    if (list.length === 0) continue;
    const word = randomItem(list);
    if (await continuesWell(word)) return word;
  }
  return 'Haus';
}

/** A start word for the chain with children: a thing they know (Haus, Ball, Sonne). */
export async function newKidsStart(exclude: Set<string>): Promise<string> {
  const fresh = KIDS_STARTS.filter((w) => !exclude.has(w.toLowerCase()));
  for (const word of shuffle(fresh.length > 0 ? fresh : [...KIDS_STARTS])) {
    if (await continuesWell(word)) return word;
  }
  return 'Haus';
}

/**
 * A step in the chain with children. Real words count as always; a word
 * the child made up from the link and a known noun counts too
 * (Sonnen|hund, Ball|auto): inventing words is part of learning language.
 */
export async function checkKidsStep(input: string, link: string, ownWords: Record<string, string> = {}): Promise<ChainStep> {
  input = await withEszett(normalize(input));
  const step = await checkChainStep(input, link, ownWords);
  if (step.ok || step.reason !== 'unknown') return step;
  const lower = normalize(input);
  for (const { head, elements } of linkForms(link)) {
    if (!lower.startsWith(head)) continue;
    for (const element of elements) {
      const tail = lower.slice(head.length).slice(element.length);
      if (!lower.slice(head.length).startsWith(element) || tail.length < 3) continue;
      const next = await find(tail);
      if (next && isNoun(next.word) && !next.hidden && next.tier <= 3) {
        const base = await baseNoun(next, false);
        const word = input.trim()[0].toUpperCase() + lower.slice(1);
        return { ok: true, word, next: base.word, points: 1, source: 'invented' };
      }
    }
  }
  return step;
}

/**
 * Familiar nouns that would have continued the chain after `link`, the most
 * common first: the solution shown after a round (Tür -> Türklinke, Türrahmen …).
 * Only base forms (Türklinke, not Türklinken), and every one passes the same
 * check as a typed word. Rare words that are still in use and compounds from
 * the subtitles come last, for links that few words continue (Putzer ->
 * Putzerfisch); words only old dictionaries know are left out (Mauer ->
 * Mauermann, "selten: Maurer").
 */
export async function chainSuggestions(link: string, exclude: Set<string>, count = 6): Promise<Entry[]> {
  // Staatsanwalt and Staatsanwältin are one word: one suggestion with both
  // forms, and none if either is in the chain already.
  // Words from one root are no new idea either: after Gedankenleser no
  // Gedankenlesen, and of Farbfernsehen and Farbfernseher only one.
  const done = new Set<string>();
  for (const word of exclude) done.add(root((await genderBase(word)) ?? word));
  const groups = new Map<string, Entry>();
  const roots = new Map<string, string>();
  for (const c of (await continuationCandidates(link, exclude)).slice(0, 200)) {
    const lower = c.word.toLowerCase();
    const key = (await genderBase(lower)) ?? lower;
    const family = root(key);
    if (done.has(family) || (roots.has(family) && roots.get(family) !== key)) continue;
    const group = groups.get(key);
    if (group && group.variants?.includes(c.word)) continue;
    if (!(await checkChainStep(c.word, link)).ok) continue;
    if (!group) {
      if (groups.size >= count) break;
      groups.set(key, { ...c });
      roots.set(family, key);
    } else if (key !== lower) {
      // The feminine form leads, the base form follows it: Staatsanwältin · Staatsanwalt.
      groups.set(key, { ...c, variants: [group.word, ...(group.variants ?? [])] });
    } else {
      groups.set(key, { ...group, variants: [...(group.variants ?? []), c.word] });
    }
  }
  const out: Entry[] = [];
  for (const group of groups.values()) out.push(await genderedSuggestion(group, link));
  return out;
}

/**
 * A person as a suggestion: the feminine form leads, with the masculine one
 * after it (Gehaltsempfängerin · Gehaltsempfänger), also where only the
 * masculine one is familiar enough to be suggested on its own. For the men's
 * roles against the cliché the masculine form leads (Kitaerzieher · Kitaerzieherin).
 */
export async function genderedSuggestion(group: Entry, link: string): Promise<Entry> {
  const words = [group.word, ...(group.variants ?? [])];
  const base = await genderBase(group.word.toLowerCase());
  let masculine = base ? words.find((w) => w.toLowerCase() === base) : undefined;
  let feminine = base ? group.word : undefined;
  if (!feminine) {
    const { byLower } = await loadLetter(fileLetter(group.word.toLowerCase()));
    const entry = feminineOf(group.word, byLower);
    if (!entry || entry.hidden || !(await checkChainStep(entry.word, link)).ok) return group;
    masculine = group.word;
    feminine = entry.word;
  }
  if (!masculine) return group;
  const others = words.filter((w) => w !== masculine && w !== feminine);
  const [first, second] = isMaleRole(masculine.toLowerCase()) ? [masculine, feminine] : [feminine, masculine];
  return { ...group, word: first, variants: [second, ...others] };
}

/**
 * A word without the endings that make a doer, an action or a verb of the
 * same root: gedankenleser, gedankenlesen -> gedankenles; farbfernseher,
 * farbfernsehen -> farbfernseh.
 */
function root(lower: string): string {
  const stem = lower.replace(/(ung|er|en|e|n)$/, '');
  return stem.length >= 4 ? stem : lower;
}

/**
 * The word a feminine form is made from: Staatsanwältin -> staatsanwalt,
 * Kollegin -> kollege, Lehrerin -> lehrer. From Wiktionary ("Movierung"), or
 * for words it does not describe, the common pattern -er|in. Not Termin
 * (no Term|in) or Benzin.
 */
async function genderBase(lower: string): Promise<string | undefined> {
  if (!lower.endsWith('in') || lower.endsWith('innen') || lower.length < 6) return undefined;
  const stem = lower.slice(0, -2);
  const known = await structure(lower);
  if (known?.kind === 'derived') {
    const base = known.base.toLowerCase();
    const fold = (w: string) => w.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
    return fold(base) === fold(stem) || base === stem + 'e' ? base : undefined;
  }
  if (known || !stem.endsWith('er')) return undefined;
  const entry = await find(stem);
  return entry && isNoun(entry.word) ? stem : undefined;
}

/** Familiar nouns that start like a continuation of `link`, the most familiar first; not checked yet. */
async function continuationCandidates(link: string, exclude: Set<string>): Promise<Entry[]> {
  const base = await genderBase(link.toLowerCase());
  if (!base) return candidatesFor(link, exclude);
  // After a feminine form also what starts with the base form (Anwältin -> Anwaltskanzlei).
  const [own, other] = await Promise.all([candidatesFor(link, exclude), candidatesFor(base, exclude)]);
  const seen = new Set(own.map((e) => e.word));
  return [...own, ...other.filter((e) => !seen.has(e.word))].sort(
    (a, b) => a.tier - b.tier || a.word.length - b.word.length,
  );
}

async function candidatesFor(link: string, exclude: Set<string>): Promise<Entry[]> {
  const lower = link.toLowerCase();
  const heads = linkForms(link).map((f) => f.head);
  const { entries, byLower, listed } = await loadLetter(fileLetter(lower));
  const fits = (l: string) => l.length >= lower.length + 3 && !exclude.has(l) && heads.some((h) => l.startsWith(h));
  // Only words Wiktionary has an entry for: the word list and the subtitles
  // also hold names (Pollack, Rumpole), inflected forms (Bankkonten) and words
  // run together.
  const fromSubtitles: Entry[] = [...listed]
    .filter(fits)
    .map((l) => ({ word: l[0].toUpperCase() + l.slice(1), tier: 4 as Tier }));
  const candidates = entries
    .filter((e) => {
      const l = e.word.toLowerCase();
      return (
        suggestible(e) &&
        !e.unlisted &&
        isNoun(e.word) &&
        fits(l) &&
        isBaseForm(e.word, byLower)
      );
    })
    .concat(fromSubtitles)
    .sort((a, b) => a.tier - b.tier || a.word.length - b.word.length);
  return candidates;
}

/**
 * Whether no familiar word continues the chain after `link`, so the game can
 * offer the way back while the round runs (Feuerlöscher -> "Löscher…").
 *
 * Runs during the round, so it must be cheap. A full check of a word works
 * out its next link, which often loads another letter's word file; in a dead
 * end, checking hundreds of words that way stalls the page for seconds. So
 * first a quick look: does Wiktionary name a familiar candidate a compound
 * of exactly this link (Tür -> Türklinke = Tür + Klinke)? That needs only the
 * word file already loaded. Only if not, the 15 most familiar get a full check.
 */
export async function isDeadEnd(link: string, exclude: Set<string>): Promise<boolean> {
  const candidates = await continuationCandidates(link, exclude);
  const firsts = new Set([link.toLowerCase(), (await genderBase(link.toLowerCase())) ?? '']);
  for (const c of candidates) {
    const word = await structure(c.word.toLowerCase());
    if (word?.kind === 'compound' && firsts.has(word.first.toLowerCase()) && isNoun(word.head)) return false;
  }
  for (const c of candidates.slice(0, 15)) {
    if ((await checkChainStep(c.word, link)).ok) return false;
  }
  return true;
}

const continuesCache = new Map<string, Promise<boolean>>();

/**
 * Whether at least `needed` familiar nouns really continue a chain from `word`.
 * Many words starting with a noun are derivations, not compounds
 * (Nationalmannschaft = national + Mannschaft), so "Nation" is a poor start.
 */
export function continuesWell(word: string, needed = 5): Promise<boolean> {
  const key = `${word.toLowerCase()}:${needed}`;
  let p = continuesCache.get(key);
  if (!p) {
    p = (async () => {
      const lower = word.toLowerCase();
      const heads = linkForms(word).map((f) => f.head);
      const { entries } = await loadLetter(fileLetter(lower));
      const candidates = entries.filter((e) => {
        const l = e.word.toLowerCase();
        return e.tier <= 3 && isNoun(e.word) && l.length >= lower.length + 3 && heads.some((h) => l.startsWith(h));
      });
      let found = 0;
      for (const c of candidates.slice(0, 80)) {
        if ((await checkChainStep(c.word, word)).ok && ++found >= needed) return true;
      }
      return false;
    })();
    continuesCache.set(key, p);
  }
  return p;
}

/**
 * Why a word does not continue the chain:
 *   start     it does not begin with the link (Plan -> Baum)
 *   noun      it is not a noun (Plan -> planvoll)
 *   unknown   neither in the dictionary, nor an attested compound, nor one of
 *             the player's own words (Plan -> Planstatt); can be confirmed later
 *   compound  a known noun, but not a compound with the link (Tür -> Türkei)
 */
export type ChainRejection = 'start' | 'noun' | 'unknown' | 'compound';

export type ChainStep =
  | { ok: true; word: string; next: string; points: number; source: Source; tier?: Tier }
  | { ok: false; reason: ChainRejection };

/** Umlaut on the last vowel, as in plural forms: Buch -> Büch(er), Hand -> Händ(e), Haus -> Häus(er). */
function umlaut(lower: string): string | null {
  const m = /(au|a|o|u)([^aeiouäöü]*)$/.exec(lower);
  if (!m) return null;
  const vowel = m[1] === 'au' ? 'äu' : { a: 'ä', o: 'ö', u: 'ü' }[m[1] as 'a' | 'o' | 'u'];
  return lower.slice(0, m.index) + vowel + m[2];
}

/**
 * The forms in which `link` can appear at the start of a compound, each with
 * the linking elements that may follow it:
 *   Sprache|n|vielfalt   the word itself, with any linking element
 *   Sprach|test          without its final -e, alone or with -s (Schul|bus, Hilf|s|mittel)
 *   Büch|er|regal        plural umlaut, only with -e or -er (Händ|e|druck)
 */
function linkForms(link: string): { head: string; elements: string[]; dropped?: true }[] {
  const lower = link.toLowerCase();
  const forms: { head: string; elements: string[]; dropped?: true }[] = [{ head: lower, elements: LINKS }];
  // Without the final -e only as is or with -s: Sprach|test, Hilf|s|mittel
  // (not Klink|er|weg: that is Klinker + Weg).
  if (lower.endsWith('e') && lower.length >= 4) forms.push({ head: lower.slice(0, -1), elements: ['', 's'], dropped: true });
  const plural = umlaut(lower);
  if (plural && plural !== lower) forms.push({ head: plural, elements: ['e', 'er'] });
  return forms;
}

/**
 * Checks the next word of a chain. It must start with `link` (the last part of
 * the previous word, see linkForms for its variants) and continue with a known
 * word: Tür|klinke, Klinke|n|putzer, Sprach|test. The next link is the last
 * part of that continuation.
 */
export async function checkChainStep(
  input: string,
  link: string,
  /** Words the player confirmed earlier (normalized form -> spelling). */
  ownWords: Record<string, string> = {},
): Promise<ChainStep> {
  input = await withEszett(normalize(input));
  let step = await checkStep(input, link, ownWords);
  // After a feminine form, compounds start with the base form: Anwältin ->
  // Anwaltskanzlei, Lehrerin -> Lehrerzimmer.
  const base = step.ok ? undefined : await genderBase(link.toLowerCase());
  if (base) {
    const other = await checkStep(input, (await find(base))?.word ?? base, ownWords);
    if (other.ok) step = other;
  }
  return step.ok ? keepGender(step, normalize(input)) : step;
}

/**
 * The next link in the form the player typed: Staatsanwältin -> Anwältin
 * (Wiktionary describes it as formed from Staatsanwalt, whose head is Anwalt).
 */
async function keepGender(step: ChainStep & { ok: true }, lower: string): Promise<ChainStep> {
  if (!(await genderBase(lower))) return step;
  const fold = (w: string) => w.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
  const at = fold(lower).lastIndexOf(fold(step.next.toLowerCase()));
  if (at <= 0) return step;
  const entry = await find(lower.slice(at));
  return entry && isNoun(entry.word) && (await genderBase(lower.slice(at))) ? { ...step, next: entry.word } : step;
}

async function checkStep(input: string, link: string, ownWords: Record<string, string>): Promise<ChainStep> {
  const lower = normalize(input);
  if (!/^[a-zäöüß]+$/.test(lower)) return { ok: false, reason: 'unknown' };
  const forms = linkForms(link).filter((f) => lower.startsWith(f.head));
  if (forms.length === 0) return { ok: false, reason: 'start' };

  // Chains join nouns. A known word in lower case is an adjective or verb,
  // usually a derivation rather than a compound: planvoll, kindisch.
  const whole = await find(lower);
  if (whole && !isNoun(whole.word)) return { ok: false, reason: 'noun' };
  const own = ownWords[lower];
  if (!whole && !own && !(await isAttested(lower))) return { ok: false, reason: 'unknown' };

  // A word can often be read in several ways: Kind|erstube or Kind|er|stube,
  // Zeit|stempel or Zeit|s|tempel. Keep the reading whose linking element is
  // the usual one for this first part in the word list (Kinder-, Zeit-,
  // Arbeits-); between equally usual ones, the more familiar next link.
  // Wiktionary knows the structure of most compounds: Kind|er|stube,
  // Haus|friedens|bruch. Without it, the word is read from the word list.
  const known = await chainByStructure(lower, link.toLowerCase(), forms);
  if (known === 'none') return { ok: false, reason: 'compound' };
  if (known) return accepted(lower, known.word, whole, own);

  // Inflected words are read in their base form, so the ending is not taken
  // for a part of the word: Automaten -> Automat (not Auto|maten),
  // Kindern -> Kinder (not Kind|ern).
  const base = whole ? (await baseNoun(whole, false)).word.toLowerCase() : lower;
  if (await isDerivation(lower)) return { ok: false, reason: 'compound' };
  const parsed = forms.some((f) => base.startsWith(f.head)) ? base : lower;
  if (await longerFirstPart(parsed, link.toLowerCase(), forms)) return { ok: false, reason: 'compound' };
  let best: { next: Entry; usual: number } | undefined;
  for (const { head, elements, dropped } of forms) {
    if (!parsed.startsWith(head)) continue;
    const rest = parsed.slice(head.length);
    for (const element of elements) {
      if (!rest.startsWith(element)) continue;
      const tail = rest.slice(element.length);
      if (tail.length < 3) continue;
      // Without its -e only where the word list shows that habit: Sprach|test
      // (514 times), Hilf|s|mittel (138), but not Klink|hammer (2: a surname).
      if (dropped && (await linkingCount(head, element)) < 5) continue;
      const next = await nextLink(tail);
      // Without Wiktionary, a word is only taken for a compound if it ends in
      // a noun that ends compounds: Mus|topf, not Mus|tang or Pol|ster. The
      // player's own words count as they were confirmed. A word of the
      // dictionary may also end in a rarer familiar noun right after the link
      // (Dorf|anger, Schimmel|spore): words that only look like compounds
      // (Mustang, Polster) are known as simple words, names are no words, and
      // compounds from the subtitles passed this test when the word files
      // were built.
      if (!next) continue;
      const plain = element === '' && !dropped && tail.length >= 4 && next.tier <= 3;
      if (!own && !plain && !(await endsCompounds(next.word.toLowerCase()))) continue;
      const usual = await linkingCount(head, element);
      if (!best || usual > best.usual || (usual === best.usual && next.tier < best.next.tier)) {
        best = { next, usual };
      }
    }
  }
  if (!best) return { ok: false, reason: 'compound' };
  return accepted(lower, best.next.word, whole, own);
}

/**
 * Whether the word starts with a longer noun than the link, which is then its
 * first part: Muss|heirat, Museum|s|dach and Muschi|kopf are no words after
 * "Mus", Maler|arbeiten none after "Mal", even though Mal|er would be a usual
 * linking element. Not a form of the link itself (Kinder|garten, Bücher|regal, Klinken|putzer)
 * and not a compound that starts with the link (Feuerwehr|auto after "Feuer").
 */
async function longerFirstPart(
  lower: string,
  link: string,
  forms: { head: string; elements: string[] }[],
): Promise<boolean> {
  const shortest = Math.max(...forms.map((f) => f.head.length)) + 1;
  for (let i = lower.length - 3; i >= shortest; i--) {
    const front = lower.slice(0, i);
    // A noun of its own, not the link with a linking element or a form of
    // it (Klinken, Kinder, Bücher): Muss, Maler, Töpfer.
    const entry = await find(front);
    if (!entry || !isNoun(entry.word)) continue;
    // A form of the link, unless Wiktionary has an entry of its own: "Mais"
    // is also the genitive of Mai, but Mais|kolben is no word after "Mai".
    if ((await baseNoun(entry, false)).word.toLowerCase() === link && (await structure(front))?.lemma !== front) continue;
    const rest = lower.slice(i);
    for (const element of LINKS) {
      const tail = rest.slice(element.length);
      if (!rest.startsWith(element) || tail.length < 3) continue;
      const next = await find(tail);
      if (next && isNoun(next.word) && !(await startsWithLink(front, link, forms, 1))) return true;
    }
  }
  return false;
}

function accepted(lower: string, next: string, whole: Entry | undefined, own: string | undefined): ChainStep {
  if (whole) {
    return { ok: true, word: whole.word, next, points: TIER_POINTS[whole.tier], source: 'word', tier: whole.tier };
  }
  const word = lower[0].toUpperCase() + lower.slice(1);
  return own
    ? { ok: true, word, next, points: MANUAL_POINTS, source: 'manual' }
    : { ok: true, word, next, points: COMPOUND_POINTS, source: 'compound' };
}

// Suffixes that turn an adjective into a noun: arbeitslos|igkeit,
// arbeitslos|e(n) (der Arbeitslose).
const NOUN_SUFFIXES = ['igkeit', 'keit', 'heit', 'schaft', 'ung', 'en', 'e'];

/**
 * Whether a word is an adjective with a noun suffix rather than a compound:
 * Arbeitslosigkeit is arbeitslos + igkeit, not Arbeit + Losigkeit; der
 * Arbeitslose is arbeitslos + e, not Arbeit + Lose.
 */
async function isDerivation(lower: string): Promise<boolean> {
  for (const suffix of NOUN_SUFFIXES) {
    if (!lower.endsWith(suffix)) continue;
    const stemLower = lower.slice(0, -suffix.length);
    const stem = await find(stemLower);
    if (!stem || isNoun(stem.word)) continue;
    // -e after a verb stem is no adjective: handhab|e (handhabt) is Hand|habe.
    if (suffix.startsWith('e') && (await find(stemLower + 't'))) continue;
    return true;
  }
  return false;
}

// How deep compounds and derivations are followed (Hausfrieden|s|bruch: 1).
const MAX_DEPTH = 4;

// Linking elements in compounds, as Wiktionary names them: Name|ns|schild, Herz|ens|wunsch.
const STRUCTURE_LINKS = [...LINKS, 'ns', 'ens'];

/**
 * The next link after `lower` by the word's structure in Wiktionary, 'none'
 * if Wiktionary says the word is no compound that starts with the link
 * (Plantage, Automaten), or undefined if it does not know the word.
 */
async function chainByStructure(
  lower: string,
  link: string,
  forms: { head: string; elements: string[] }[],
  depth = 0,
): Promise<Entry | 'none' | undefined> {
  // Wiktionary entries can refer to each other in a circle (A from B, B from A).
  if (depth > MAX_DEPTH) return undefined;
  const word = await structure(lower);
  if (!word) return undefined;
  if (word.kind === 'simple') return 'none';
  if (word.kind === 'derived') {
    // Hausbesitzer|in and Handwerk|er continue like the word they come from
    // (Besitzer, Werk); Kind|heit or Arbeiter|schaft come from the link itself.
    const base = word.base.toLowerCase();
    if (base === word.lemma || base === link) return 'none';
    const baseForms = linkForms(link).filter((f) => base.startsWith(f.head));
    return (await chainByStructure(base, link, baseForms, depth + 1)) ?? 'none';
  }
  const head = word.head.toLowerCase();
  if (!word.lemma.endsWith(head) || !isNoun(word.head)) return undefined;
  const front = word.lemma.slice(0, -head.length);
  const next = () => typedHead(lower, front, word.head);

  // Haus|tür, Kind|er|arzt, Sprach|test, Bücher|regal, Spiel|platz (from
  // "spielen"), but not Buch|en|wald: that is Buche + Wald.
  const first = word.first.toLowerCase();
  if (linkFits(front, forms) && firstIsLink(word.first, link)) return next();
  // The link is the start of the first part: Haus -> Hausfrieden|s|bruch,
  // Arbeit -> Arbeitslosen|geld (first part Arbeitsloser, inflected).
  const firstStem = first.length >= 6 ? first.slice(0, -2) : first;
  if ((front.startsWith(first) || front.startsWith(firstStem)) && first !== word.lemma && (await startsWithLink(first, link, forms, depth + 1))) return next();
  // The link reaches into the head: Haustür -> Haus|türschlüssel.
  for (const f of forms) {
    if (f.head.length > front.length && f.head.startsWith(front)) {
      const rest = f.head.slice(front.length);
      const inner = await chainByStructure(head, rest, linkForms(rest), depth + 1);
      if (inner && inner !== 'none') return inner;
    }
  }
  return 'none';
}

/**
 * The next link as typed: Wiktionary gives the head of the base form, so
 * Feuerwehrmänner -> Mann, but Feuerwehrleute (base form Feuerwehrmann) -> Leute.
 */
async function typedHead(lower: string, front: string, head: string): Promise<Entry> {
  const headEntry = (await find(head.toLowerCase())) ?? { word: head, tier: 4 as Tier };
  if (!lower.startsWith(front)) return headEntry;
  const typed = lower.slice(front.length);
  const fold = (w: string) => w.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').slice(0, 3);
  if (fold(typed) === fold(head.toLowerCase())) return headEntry;
  const entry = await find(typed);
  return entry && isNoun(entry.word) ? baseNoun(entry) : headEntry;
}

/**
 * Whether Wiktionary's first part is the link itself, not a word that only
 * looks like the link with a linking element (Mais|kolben after "Mai"). A verb
 * counts with its stem: Spiel|platz from "spielen", but not Baller|mann
 * ("ballern") after "Ball" or Hüte|hund ("hüten") after "Hut".
 */
function firstIsLink(first: string, link: string): boolean {
  const lower = first.toLowerCase();
  if (lower === link) return true;
  // A nominalised adjective: Wiktionary names it in the strong form (der Kranke:
  // "Kranker"), the chain has the weak one: Kranken|pfleger after "Kranke"
  // (Kranker|Pfleger), Alten|pfleger after "Alte".
  if (link.endsWith('e') && lower === link + 'r') return true;
  // A verb by its stem: Spiel|platz (spielen) after "Spiel", Deck|mantel
  // (decken) after "Decke" as Deck|farbe, Sprach|test; not Baller|mann (ballern) after "Ball".
  if (first[0] === first[0].toUpperCase()) return false;
  const stem = lower.replace(/e?n$/, '');
  return stem === link || (link.endsWith('e') && stem === link.slice(0, -1));
}

/** Whether `front`, the word before its head, is the link with a linking element. */
function linkFits(front: string, forms: { head: string; elements: string[] }[]): boolean {
  return forms.some((f) => (f.elements === LINKS ? STRUCTURE_LINKS : f.elements).some((e) => f.head + e === front));
}

/** Whether a compound starts with the link as one of its parts: Hausfrieden = Haus|frieden. */
async function startsWithLink(
  lower: string,
  link: string,
  forms: { head: string; elements: string[] }[],
  depth: number,
): Promise<boolean> {
  if (forms.some((f) => f.head === lower)) return true;
  if (depth > MAX_DEPTH) return false;
  const word = await structure(lower);
  if (word?.kind === 'simple') return false;
  // A derivation starts with the link if the word it comes from does:
  // Arbeitsloser <- arbeitslos = Arbeit|s|los. Not if it comes from the link
  // itself: Kindheit <- Kind, Arbeiter <- arbeiten.
  if (word?.kind === 'derived') {
    const base = word.base.toLowerCase();
    return base !== word.lemma && !forms.some((f) => f.head === base) && startsWithLink(base, link, forms, depth + 1);
  }
  if (!word) {
    // Not in Wiktionary as a compound: link + linking element + a common word
    // (Haus|halt, Arbeit|s|los), but not a suffix (Hand|el, Zeit|ung, Arbeit|en).
    for (const f of forms) {
      for (const e of f.elements) {
        const rest = lower.slice(f.head.length + e.length);
        if (!lower.startsWith(f.head + e) || rest.length < 3) continue;
        // A verb ends in a verb (Berg|steigen), not in a short word that
        // happens to end like one: gründen is no Grün + "den" (Gründung).
        if (/(en|ern|eln)$/.test(lower) && rest.length < 5) continue;
        const entry = await find(rest);
        // Three letters only for an everyday word (Arbeit|s|los), else it is
        // chance: Mus|chi is no part of Muschi.
        if (entry && entry.tier <= (rest.length < 4 ? 1 : 2)) return true;
      }
    }
    return false;
  }
  const front = word.lemma.slice(0, -word.head.length);
  if (linkFits(front, forms) && firstIsLink(word.first, link)) return true;
  const first = word.first.toLowerCase();
  return front.startsWith(first) && first !== word.lemma && startsWithLink(first, link, forms, depth + 1);
}

/** Endings that are suffixes, not words, even where the dictionary has a homonym ("Lein" = flax). */
const SUFFIX_TAILS = new Set(['lein', 'chen', 'man', 'schaft', 'tum', 'ling']); // "man": names like Halterman

/**
 * The link to continue with after `tail`, the part of a word that follows the
 * previous link: always a noun from the dictionary, in its base form.
 * Compounds join nouns, and anything else leads to links like "erhaus"
 * (from the verb "erhausen").
 *
 * A common word stays whole: Sockenschublade -> Schublade (not Lade),
 * Sprachenvielfalt -> Vielfalt (not falt), Hausaufgabe -> Aufgabe.
 * A rarer compound tail continues with its last part (Katzenfutter -> Futter,
 * Klinkenputzer -> Putzer) if that is a noun and, for a known word, the front
 * parts are nouns too and the last part is not rarer than the whole
 * (Kinderabteilung -> Abteilung, not Abt + Eilung).
 */
async function nextLink(tail: string): Promise<Entry | undefined> {
  if (SUFFIX_TAILS.has(tail)) return undefined;
  const [entry, parts] = await Promise.all([find(tail), splitCompound(tail)]);
  // Short tails are mostly endings that happen to be words: Auto|ren,
  // Tür|ken, Liebe|lei, Kind|ern. Only very common ones count: Arbeits|amt.
  if (tail.length < 4 && !(entry && entry.tier === 1)) return undefined;
  if (entry && entry.tier <= 2) return isNoun(entry.word) ? baseNoun(entry) : undefined;
  const last = parts?.[parts.length - 1];
  const lastEntry = last && last.length >= 4 && isNoun(last) ? await find(last.toLowerCase()) : undefined;
  const trustSplit =
    !!lastEntry &&
    !SUFFIX_TAILS.has(last!.toLowerCase()) &&
    (!entry || (parts!.slice(0, -1).every((part) => isNoun(part)) && lastEntry.tier <= entry.tier));
  const next = trustSplit ? lastEntry : entry;
  return next && isNoun(next.word) ? baseNoun(next) : undefined;
}

// Inflection endings of nouns, longest first: Halter|innen, Gelenk|s, Stab|en,
// Halter|n. Not -er: it makes new nouns (Putz -> Putzer, Halt -> Halter).
const NOUN_INFLECTIONS = ['innen', 'in', 'ens', 'es', 'en', 'n', 's', 'e'];

/**
 * The base form of an inflected noun: Gelenks -> Gelenk, Haltern -> Halter,
 * Wissenschaften -> Wissenschaft, Regeln -> Regel. Only if the base form is
 * at least as common, and for a final -s strictly more common, so "Haus"
 * stays "Haus" (not "Hau") and "Kurs" stays "Kurs" (not "Kur"). A word that
 * starts compounds itself is a noun of its own: Mann (not Man), Reise (not
 * Reis), Laden (not Lade), Graben (not Grab).
 */
async function baseNoun(entry: Entry, keepCompoundHeads = true): Promise<Entry> {
  const lower = entry.word.toLowerCase();
  if (keepCompoundHeads && (await startsCompounds(lower))) return entry;
  const { byLower } = await loadLetter(fileLetter(lower));
  for (const ending of NOUN_INFLECTIONS) {
    if (!lower.endsWith(ending) || lower.length - ending.length < 3) continue;
    const base = byLower.get(lower.slice(0, -ending.length));
    const commonEnough = ending === 's' ? base && base.tier < entry.tier : base && base.tier <= entry.tier;
    if (base && commonEnough && isNoun(base.word)) return base;
  }
  return (await umlautBase(lower, entry, byLower)) ?? entry;
}

// Plural endings that come with an umlaut: Räte, Bücher, Häusern, Mütter.
const UMLAUT_PLURALS = ['ern', 'er', 'en', 'e', 'n', ''];

/** The singular of an umlaut plural: Räte -> Rat, Bücher -> Buch, Mütter -> Mutter. */
async function umlautBase(lower: string, entry: Entry, byLower: Map<string, Entry>): Promise<Entry | undefined> {
  for (const ending of UMLAUT_PLURALS) {
    if (!lower.endsWith(ending)) continue;
    const stem = lower.slice(0, lower.length - ending.length);
    // Without an ending of its own, only -er/-el/-en nouns: Mütter, Mäntel, Gärten (not Bär -> Bar).
    if ((ending === '' || ending === 'n') && !/e[rln]$/.test(stem)) continue;
    const m = /(äu|ä|ö|ü)([^aeiouäöü]*)$/.exec(stem);
    if (!m) continue;
    const back = m[1] === 'äu' ? 'au' : { ä: 'a', ö: 'o', ü: 'u' }[m[1] as 'ä' | 'ö' | 'ü'];
    const base = byLower.get(stem.slice(0, m.index) + back + m[2]);
    const baseLower = base?.word.toLowerCase();
    if (!base || !baseLower || base.tier > entry.tier || !isNoun(base.word) || umlaut(baseLower) !== stem) continue;
    // A plural has no genitive -s, its singular does: Rat -> Rates, Räte.
    // Eigentümer (des Eigentümers) and Stätte (no "Stattes") are words of their own.
    const genitive = byLower.has(baseLower + 's') || byLower.has(baseLower + 'es');
    if (genitive && !byLower.has(lower + 's')) return base;
  }
  return undefined;
}
