// Everything the app remembers lives in one localStorage entry. Export and
// import write and read the same object as a JSON file, as a backup in case
// iOS clears website data.

import type { ThemeChoice } from './theme';
import type { DailyState } from './daily';
import type { Reviews } from './review';
import { normalize } from './dictionary';
import type { FoundWord, ModeId } from './modes';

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

export interface SavedState {
  version: 1;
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

const KEY = 'wordwake:v1';
export const DURATIONS = [30, 60, 90, 120];

function empty(): SavedState {
  return { version: 1, settings: { seconds: 30 }, rounds: [] };
}

function isState(value: unknown): value is SavedState {
  const v = value as SavedState;
  return !!v && v.version === 1 && Array.isArray(v.rounds) && typeof v.settings?.seconds === 'number';
}

export function load(): SavedState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isState(parsed)) return parsed;
    }
  } catch {
    // unreadable storage: start fresh
  }
  return empty();
}

/**
 * Saves the state. False if the browser refused: storage full, or blocked
 * (some private modes). The app then asks for a backup instead of losing
 * progress without a word.
 */
export function save(state: SavedState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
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

export function exportFile(state: SavedState): File {
  const stamp = new Date().toISOString().slice(0, 10);
  return new File([JSON.stringify(state, null, 2)], `wordwake-${stamp}.json`, {
    type: 'application/json',
  });
}

/** Reads a backup and merges its rounds into `state` (no duplicates). */
export async function importFile(file: File, state: SavedState): Promise<{ state: SavedState; added: number }> {
  const parsed: unknown = JSON.parse(await file.text());
  if (!isState(parsed)) throw new Error('Das ist keine Wordwake-Sicherung.');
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
  return { state: { ...state, rounds, ownWords, blockedWords, reports, daily, review }, added: fresh.length };
}
