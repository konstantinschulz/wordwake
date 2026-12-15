// Everything the app remembers lives in one localStorage entry. Export and
// import write and read the same object as a JSON file, as a backup in case
// iOS clears website data.
//
// Versions: the state carries the version of its format (VERSION). A change
// that an older app would misread (a field renamed, moved or given another
// meaning) raises VERSION and adds a migration from the version before; a new
// optional field does not, since older versions keep fields they do not know.
// Loading and importing bring older states up to date. A state from a newer
// version is shown as far as this version can read it, but never written over.

import type { ThemeChoice } from './theme';
import type { DailyState } from './daily';
import type { Reviews } from './review';
import { normalize } from './dictionary';
import { MODES, type FoundWord, type ModeId } from './modes';

export interface Round {
  id: string;
  date: string; // ISO timestamp of the end of the round
  mode: ModeId;
  prompt: string;
  seconds: number;
  words: FoundWord[];
  /** Words the dictionary did not know and the player did not count. */
  rejected: string[];
  /** Zungenspitze: the words the player did not guess. */
  missed?: string[];
  /** Wortkette: the link shown when the time ran out ("Tür" after Haustür). */
  open?: string;
}

export interface Settings {
  seconds: number;
  /** One gentle reminder after a few days without a round (see notify.ts). */
  reminders?: boolean;
  /** Night or day colours; "auto" (the default) follows the device. */
  theme?: ThemeChoice;
  /** Chain with children: conversation prompts for the adult (on unless false). */
  kidsTalk?: boolean;
}

/** The version of the saved format this app writes (see the top of this file). */
export const VERSION = 1;

/** A round put aside (see SavedState.unreadRounds), with the version of the state it came from. */
export interface UnreadRound {
  version: number;
  round: unknown;
}

export interface SavedState {
  /** The version of the format, VERSION when this app wrote it. */
  version: number;
  settings: Settings;
  rounds: Round[];
  /**
   * Words the player confirmed once; they count in every later round.
   * Key: normalized (lower-case) form, value: spelling as first typed.
   * Optional so that older saves and backups stay valid.
   */
  ownWords?: Record<string, string>;
  /**
   * Words the player does not want to count, though the app knows them
   * (Klinkhammer, a surname). Same keys as ownWords.
   */
  blockedWords?: Record<string, string>;
  /** Problems the player noted for the developer, not sent yet. */
  reports?: Report[];
  /** The daily puzzles, by day ("2026-12-15"). */
  daily?: Record<string, DailyState>;
  /** Missed puzzle words that come back after 1, 3 and 7 days (see review.ts). */
  review?: Reviews;
  /**
   * Rounds this version cannot read: of a game it does not know (saved by
   * another version of the app) or damaged. Not shown and not counted, but
   * kept, saved and backed up; a version that can read them takes them back
   * into `rounds` when it loads. Migrations leave them alone: each carries
   * the version it was written in and is migrated when it is taken back.
   */
  unreadRounds?: UnreadRound[];
}

export type ReportReason = 'no-word' | 'name' | 'offensive' | 'wrong-link' | 'other';

export const REPORT_REASONS: Record<ReportReason, string> = {
  'no-word': 'Kein echtes Wort',
  name: 'Ein Name',
  offensive: 'Anstößig',
  'wrong-link': 'Falsches Kettenglied',
  other: 'Etwas anderes',
};

export interface Report {
  word: string;
  reason: ReportReason;
  /** Where the word came up: "Wortkette · nach Klinke · weiter mit Hammer". */
  context: string;
  note?: string;
  date: string;
}

// The name stays when VERSION changes: the version inside tells how to read it.
const KEY = 'wordwake:v1';
export const DURATIONS = [30, 60, 90, 120];

function empty(): SavedState {
  return { version: VERSION, settings: { seconds: 30 }, rounds: [] };
}

type Data = Record<string, unknown>;

/** Turns a state of one version into the next; gets a copy it may change. */
export type Migration = (state: Data) => Data;

/**
 * migrations[n] turns a state of version n into version n + 1 (n from 1 to
 * VERSION - 1). Once released, a migration is never changed: a mistake is
 * fixed by the next one, since some players have already run it.
 */
const migrations: Record<number, Migration> = {};

const isData = (value: unknown): value is Data => !!value && typeof value === 'object' && !Array.isArray(value);

/** The version a stored or backed-up state says it has; undefined if it is none. */
function versionOf(value: unknown): number | undefined {
  const version = isData(value) ? value.version : undefined;
  return typeof version === 'number' && Number.isInteger(version) && version >= 1 ? version : undefined;
}

/** Whether the parts every version has are there: the rounds and the round length. */
function hasBasics(value: Data): value is Data & SavedState {
  return Array.isArray(value.rounds) && isData(value.settings) && typeof value.settings.seconds === 'number';
}

/**
 * Brings a stored or backed-up state of an older version up to `target`.
 * Undefined if it is none, cannot be migrated (a step missing) or is newer.
 * `steps` and `target` are for the tests.
 */
export function migrate(value: unknown, steps = migrations, target = VERSION): Data | undefined {
  const from = versionOf(value);
  if (from === undefined || from > target) return undefined;
  let state = structuredClone(value) as Data;
  for (let version = from; version < target; version++) {
    const step = steps[version];
    if (!step) return undefined;
    state = { ...step(state), version: version + 1 };
  }
  return state;
}

/** Whether a stored round is one this version can show and count. */
function isRound(value: unknown): value is Round {
  const r = value as Round;
  return (
    !!r &&
    typeof r === 'object' &&
    typeof r.id === 'string' &&
    typeof r.date === 'string' &&
    !Number.isNaN(Date.parse(r.date)) &&
    Object.hasOwn(MODES, r.mode) &&
    typeof r.prompt === 'string' &&
    typeof r.seconds === 'number' &&
    Array.isArray(r.words) &&
    r.words.every((w) => !!w && typeof w.word === 'string' && typeof w.points === 'number') &&
    (r.rejected === undefined || Array.isArray(r.rejected))
  );
}

const isUnreadRound = (value: unknown): value is UnreadRound =>
  isData(value) && Object.keys(value).length === 2 && versionOf(value) !== undefined && 'round' in value;

/** A round put aside, brought up to this version if it now can be read; undefined if not. */
function takeBack(unread: UnreadRound): Round | undefined {
  // Migrated as the only round of a state of its version.
  const state = migrate({ version: unread.version, settings: { seconds: 30 }, rounds: [unread.round] });
  const round = Array.isArray(state?.rounds) ? state.rounds[0] : undefined;
  return isRound(round) ? round : undefined;
}

/**
 * Puts the rounds this version cannot read aside and takes back those put
 * aside that it now can (see SavedState.unreadRounds).
 */
function setAside(state: SavedState): SavedState {
  // Put aside before this format existed (December 2026): rounds without their version.
  const before = (state.unreadRounds ?? []).map((u) => (isUnreadRound(u) ? u : { version: 1, round: u }));
  const fresh = state.rounds.filter((r) => !isRound(r)).map((round) => ({ version: state.version, round }));
  if (fresh.length === 0 && before.length === 0) return state;
  const rounds = state.rounds.filter(isRound).map((r) => ({ ...r, rejected: r.rejected ?? [] }));
  const ids = new Set(rounds.map((r) => r.id));
  const unread: UnreadRound[] = [];
  for (const u of [...before, ...fresh]) {
    const round = takeBack(u);
    if (!round) unread.push(u);
    else if (!ids.has(round.id)) {
      ids.add(round.id);
      rounds.push({ ...round, rejected: round.rejected ?? [] });
    }
  }
  const next: SavedState = { ...state, rounds: rounds.sort((a, b) => a.date.localeCompare(b.date)) };
  if (unread.length) next.unreadRounds = unread;
  else delete next.unreadRounds;
  return next;
}

/** A stored or backed-up state brought up to this version and checked; undefined if it cannot be read. */
function upToDate(value: unknown): SavedState | undefined {
  const state = migrate(value);
  return state && hasBasics(state) ? setAside(state) : undefined;
}

/** What `load` found. */
export interface Loaded {
  state: SavedState;
  /**
   * The stored state is from a newer version of the app: `state` holds what
   * this version can read of it, and `save` leaves the stored one alone.
   */
  newer: boolean;
}

/** The stored state as it is, if a newer version of the app wrote it. */
function storedNewer(): string | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const version = versionOf(JSON.parse(raw));
    return version !== undefined && version > VERSION ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function load(): Loaded {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if ((versionOf(parsed) ?? 0) > VERSION) {
        // Read what this version can: the rounds it knows, the round length.
        const state = isData(parsed) && hasBasics(parsed) ? setAside(parsed) : empty();
        return { state, newer: true };
      }
      const state = upToDate(parsed);
      if (state) return { state, newer: false };
    }
  } catch {
    // unreadable storage: start fresh
  }
  return { state: empty(), newer: false };
}

/**
 * Saves the state. 'failed' if the browser refused: storage full, or blocked
 * (some private modes); the app then asks for a backup instead of losing
 * progress without a word. 'newer' if a newer version of the app has saved
 * in the meantime (or had before): its state is not written over.
 */
export function save(state: SavedState): 'saved' | 'failed' | 'newer' {
  if (storedNewer()) return 'newer';
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, version: VERSION }));
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** About what browsers allow one site in localStorage, in characters (5 MB). */
export const STORAGE_LIMIT = 5_000_000;
/** From this share of STORAGE_LIMIT on, the app suggests a backup. */
export const STORAGE_WARN = 0.8;

/** How much the state takes in storage, in characters (a round of 20 words: about 1.4 KB). */
export const storedSize = (state: SavedState) => JSON.stringify(state).length;

/**
 * Asks the browser to keep the data even when space runs low. Only for the
 * installed app: there it is granted or refused without asking, while Firefox
 * in a tab would show a prompt.
 */
export async function keepData(): Promise<void> {
  const installed =
    matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (!installed || !navigator.storage?.persist) return;
  if (!(await navigator.storage.persisted())) await navigator.storage.persist();
}

/** Adds (`add`) or removes a word from the player's own word list. */
export function setOwnWord(state: SavedState, word: string, add: boolean): SavedState {
  const ownWords = { ...state.ownWords };
  const blockedWords = { ...state.blockedWords };
  const key = normalize(word);
  if (add) {
    ownWords[key] = word;
    delete blockedWords[key]; // a confirmed word is no longer blocked
  } else delete ownWords[key];
  return { ...state, ownWords, blockedWords };
}

/** Blocks (`block`) or unblocks a word for this player. */
export function setBlockedWord(state: SavedState, word: string, block: boolean): SavedState {
  const ownWords = { ...state.ownWords };
  const blockedWords = { ...state.blockedWords };
  const key = normalize(word);
  if (block) {
    blockedWords[key] = word;
    delete ownWords[key]; // a blocked word is no longer one of the player's own
  } else delete blockedWords[key];
  return { ...state, ownWords, blockedWords };
}

/** The normalized forms of the blocked words. */
export function blockedSet(state: SavedState): Set<string> {
  return new Set(Object.keys(state.blockedWords ?? {}));
}

export function score(round: Pick<Round, 'words'>): number {
  return round.words.reduce((sum, w) => sum + w.points, 0);
}

export function best(state: SavedState, mode: ModeId, seconds: number): number {
  return state.rounds
    .filter((r) => r.mode === mode && r.seconds === seconds)
    .reduce((max, r) => Math.max(max, score(r)), 0);
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Consecutive days with at least one round, counting back from today (or yesterday). */
export function streak(state: SavedState, now = new Date()): number {
  const days = new Set(state.rounds.map((r) => dayKey(new Date(r.date))));
  const day = new Date(now);
  if (!days.has(dayKey(day))) day.setDate(day.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(day))) {
    count++;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

/** The backup: the state, or, if a newer version of the app saved it, the stored state as that version wrote it. */
export function exportFile(state: SavedState): File {
  const stamp = new Date().toISOString().slice(0, 10);
  const newer = storedNewer();
  const text = newer ? JSON.stringify(JSON.parse(newer), null, 2) : JSON.stringify({ ...state, version: VERSION }, null, 2);
  return new File([text], `wordwake-${stamp}.json`, {
    type: 'application/json',
  });
}

/** Reads a backup and merges its rounds into `state` (no duplicates). */
export async function importFile(file: File, state: SavedState): Promise<{ state: SavedState; added: number }> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('Das ist keine Wordwake-Sicherung.');
  }
  if ((versionOf(raw) ?? 0) > VERSION)
    throw new Error('Diese Sicherung stammt aus einer neueren Version der App. Lade die App neu und versuche es dann noch einmal.');
  const parsed = upToDate(raw);
  if (!parsed) throw new Error('Das ist keine Wordwake-Sicherung.');
  const known = new Set(state.rounds.map((r) => r.id));
  const fresh = parsed.rounds.filter((r) => !known.has(r.id));
  const rounds = [...state.rounds, ...fresh].sort((a, b) => a.date.localeCompare(b.date));
  const ownWords = { ...parsed.ownWords, ...state.ownWords };
  // Daily puzzles: what this device has wins, so a backup cannot reopen one.
  const daily = { ...parsed.daily, ...state.daily };
  const blockedWords = { ...parsed.blockedWords, ...state.blockedWords };
  // Words that come back: this device knows best where they stand.
  const review = { ...parsed.review, ...state.review };
  const reportKey = (r: Report) => `${r.date} ${r.word}`;
  const ownReports = new Set((state.reports ?? []).map(reportKey));
  const reports = [...(state.reports ?? []), ...(parsed.reports ?? []).filter((r) => !ownReports.has(reportKey(r)))];
  // Rounds neither can read: kept as they are, each once.
  const unreadKeys = new Set((state.unreadRounds ?? []).map((u) => JSON.stringify(u)));
  const unread = [...(state.unreadRounds ?? []), ...(parsed.unreadRounds ?? []).filter((u) => !unreadKeys.has(JSON.stringify(u)))];
  const next: SavedState = { ...state, rounds, ownWords, blockedWords, reports, daily, review };
  if (unread.length) next.unreadRounds = unread;
  return { state: next, added: fresh.length };
}
