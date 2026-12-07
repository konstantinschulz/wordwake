// German word lookup, loaded one initial letter at a time from words/<letter>.json
// (built by tools/build_words.py). Each entry has a rarity tier:
// 1 = everyday, 2 = common, 3 = uncommon, 4 = rare or not in the frequency list.

export type Tier = 1 | 2 | 3 | 4;

export interface Entry {
  word: string; // canonical spelling, e.g. "Schmetterling"
  tier: Tier;
}

export type Lookup =
  | { status: 'word'; entry: Entry }
  | { status: 'compound'; word: string; parts: string[] }
  | { status: 'unknown' };

interface LetterData {
  byLower: Map<string, Entry>;
  entries: Entry[];
}

export const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const FOLD: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u' };
const loaded = new Map<string, Promise<LetterData>>();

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
    p = fetch(`./words/${letter}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`words/${letter}.json: HTTP ${r.status}`);
        return r.json() as Promise<{ w: string[]; t: string }>;
      })
      .then(({ w, t }) => {
        const byLower = new Map<string, Entry>();
        const entries: Entry[] = new Array(w.length);
        for (let i = 0; i < w.length; i++) {
          const entry: Entry = { word: w[i], tier: Number(t[i]) as Tier };
          entries[i] = entry;
          byLower.set(w[i].toLowerCase(), entry);
        }
        return { byLower, entries };
      });
    p.catch(() => loaded.delete(letter)); // allow a retry after a network error
    loaded.set(letter, p);
  }
  return p;
}

async function find(lower: string): Promise<Entry | undefined> {
  const letter = fileLetter(lower);
  if (!LETTERS.includes(letter)) return undefined;
  return (await loadLetter(letter)).byLower.get(lower);
}

// Linking elements between the parts of a German compound (Fugenelemente):
// Liebe-s-brief, Sonne-n-schein, Hund-e-hütte, Kind-er-garten.
const LINKS = ['', 's', 'n', 'en', 'es', 'e', 'er'];
const MIN_PART = 3;

/**
 * Splits a compound into known words, e.g. "ohrensessel" -> Ohren + Sessel.
 * The last part may itself be a compound (depth limited).
 */
async function splitCompound(lower: string, depth = 0): Promise<string[] | null> {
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
export async function lookup(input: string): Promise<Lookup> {
  const lower = normalize(input);
  if (!/^[a-zäöüß]+$/.test(lower)) return { status: 'unknown' };
  const entry = await find(lower);
  if (entry) return { status: 'word', entry };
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
  const preferred: Entry[] = [];
  const rest: Entry[] = [];
  for (const e of entries) {
    if (e.tier !== 2 && e.tier !== 3) continue;
    const lower = e.word.toLowerCase();
    if (lower.length < 4 || !matches(lower) || exclude.has(lower)) continue;
    (isBaseForm(e.word, byLower) ? preferred : rest).push(e);
  }
  const picked = sample(preferred, count);
  if (picked.length < count) picked.push(...sample(rest, count - picked.length));
  return picked.sort((a, b) => a.word.localeCompare(b.word, 'de'));
}

const NOUN_ENDINGS = ['s', 'es', 'n', 'en', 'e', 'er', 'ern', 'nen'];

/**
 * Rough test whether a word is a dictionary base form, using the word list
 * itself instead of a grammar:
 *   noun:      no shorter noun it inflects ("Kerzen" -> "Kerze": not base)
 *   verb:      infinitive with a present participle ("laufen" + "laufend")
 *   adjective: undeclined form whose declined form exists ("schnell" + "schnelle")
 */
function isBaseForm(word: string, byLower: Map<string, Entry>): boolean {
  const lower = word.toLowerCase();
  const has = (w: string) => byLower.has(w);
  if (word[0] !== lower[0]) {
    return !NOUN_ENDINGS.some((end) => {
      if (!lower.endsWith(end)) return false;
      const stem = byLower.get(lower.slice(0, -end.length));
      return stem !== undefined && stem.word[0] !== stem.word[0].toLowerCase();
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

/** Fetch all word files in the background so the service worker caches them for offline use. */
export async function warmCache(): Promise<void> {
  for (const letter of LETTERS) {
    try {
      await fetch(`./words/${letter}.json`, { priority: 'low' } as RequestInit);
    } catch {
      return; // offline: try again next launch
    }
  }
}
