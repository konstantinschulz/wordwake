// Das Tagesrätsel: one word a day, the same for everyone, without a server.
// The date picks the word from DAILY_WORDS and the order its letters are
// revealed in, so results can be compared and shared.
//
// Rules: the first letter is shown. The player may reveal more, and every
// wrong guess reveals one too. The fewer letters were needed, the better.
// Once all letters are shown, the word is solved for them: not guessed.

import { DAILY_WORDS } from './daily-words';

/** The day of puzzle no. 1. */
export const DAILY_START = '2026-12-15';

/** What is kept of one day's puzzle (in SavedState.daily, by day). */
export interface DailyState {
  /** How many letters are shown, in the order of revealOrder(). */
  revealed: number;
  /** Wrong guesses, in order. */
  guesses: string[];
  /** Guessed, or given up / all letters shown. */
  done: boolean;
  solved: boolean;
}

/** The local calendar day, "2026-12-15": the puzzle changes at midnight where the player is. */
export function dayKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Days between two day keys (b − a), independent of time zones and summer time. */
function daysBetween(a: string, b: string): number {
  const utc = (key: string) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10));
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

/** The day key `days` days after `key`. */
export function addDays(key: string, days: number): string {
  const d = new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10) + days));
  return d.toISOString().slice(0, 10);
}

/** The puzzle's number: 1 on DAILY_START. */
export const dailyNumber = (key: string) => daysBetween(DAILY_START, key) + 1;

/** The word of the day (starting over after the end of the list). */
export function dailyWord(key: string): string {
  const n = DAILY_WORDS.length;
  return DAILY_WORDS[(((dailyNumber(key) - 1) % n) + n) % n];
}

/** A random number generator that gives the same numbers for the same seed (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The order the letters are revealed in: the first one first, the rest shuffled by the day. */
export function revealOrder(key: string, length: number): number[] {
  const random = seeded(dailyNumber(key) * 7919 + length);
  const rest = [...Array(length).keys()].slice(1);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [0, ...rest];
}

export const newDaily = (): DailyState => ({ revealed: 1, guesses: [], done: false, solved: false });

/** One more letter; with the last one the puzzle is over, not guessed. */
export function reveal(state: DailyState, length: number): DailyState {
  if (state.done) return state;
  const revealed = Math.min(length, state.revealed + 1);
  return { ...state, revealed, ...(revealed === length ? { done: true, solved: false } : {}) };
}

/** Given up: the word is shown, not guessed. */
export const giveUp = (state: DailyState): DailyState => ({ ...state, done: true, solved: false });

/** Days in a row with a guessed puzzle, up to today (or yesterday, if today's is still open). */
export function dailyStreak(daily: Record<string, DailyState>, today: string): number {
  const solved = (key: string) => daily[key]?.solved === true;
  const day = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)));
  const key = () => day.toISOString().slice(0, 10);
  if (!solved(key())) day.setUTCDate(day.getUTCDate() - 1);
  let count = 0;
  while (solved(key())) {
    count++;
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return count;
}

/**
 * The result to share, without giving the word away: per letter ⬜ if it was
 * revealed, 🟧 if it was guessed without seeing it (⬛ if not guessed).
 */
export function shareText(key: string, state: DailyState, url: string): string {
  const word = dailyWord(key);
  const shown = new Set(revealOrder(key, word.length).slice(0, state.revealed));
  const tiles = [...word].map((_, i) => (shown.has(i) ? '⬜' : state.solved ? '🟧' : '⬛')).join('');
  const line = state.solved
    ? `Erraten mit ${state.revealed} von ${word.length} Buchstaben 🌅`
    : 'Diesmal nicht erraten 😴';
  return [`Wordwake · Tagesrätsel Nr. ${dailyNumber(key)}`, tiles, line, url].join('\n');
}

/** Time until the next puzzle, from `now`: "5 Std. 12 Min.", "14 Std.", "30 Min." */
export function untilNext(now: Date): string {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const minutes = Math.max(1, Math.ceil((midnight.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} Min.`;
  return m === 0 ? `${h} Std.` : `${h} Std. ${m} Min.`;
}
