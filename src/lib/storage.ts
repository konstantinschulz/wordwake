// Everything the app remembers lives in one localStorage entry. Export and
// import write and read the same object as a JSON file, as a backup in case
// iOS clears website data.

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
}

export interface Settings {
  seconds: number;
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

export function save(state: SavedState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}

/** Adds (`add`) or removes a word from the player's own word list. */
export function setOwnWord(state: SavedState, word: string, add: boolean): SavedState {
  const ownWords = { ...state.ownWords };
  const key = normalize(word);
  if (add) ownWords[key] = word;
  else delete ownWords[key];
  return { ...state, ownWords };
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
  return { state: { ...state, rounds, ownWords }, added: fresh.length };
}
