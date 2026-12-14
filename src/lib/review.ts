// Words that come back: a Zungenspitze word the player did not guess returns
// as a puzzle after 1, 3 and 7 days. Retrieving a word, at growing intervals,
// is what makes it stick (retrieval practice and spacing, see "Was steckt
// dahinter?" in the app). Guessed at all three, it is awake again and leaves
// the list; missed again, it starts over.

import { addDays } from './daily';
import type { Round } from './storage';
import { ROLE_WORDS, THEMES } from './themes';

/** Days until the next reunion, after 0, 1, 2 successful ones. */
export const REVIEW_DAYS = [1, 3, 7];

/** The modes whose words come back: they are puzzles with one answer. */
export type ReviewMode = 'tongue' | 'equality' | 'kita';

export interface ReviewItem {
  word: string;
  mode: ReviewMode;
  /** Theme puzzles and role words: the description that belongs to the word. */
  hint?: string;
  /** Reunions guessed so far (0 to REVIEW_DAYS.length − 1). */
  step: number;
  /** From this day on it comes back ("2026-12-15"). */
  due: string;
}

export type Reviews = Record<string, ReviewItem>;

const reviewKey = (mode: ReviewMode, word: string) => `${mode}:${word.toLowerCase()}`;

const isReviewMode = (mode: string): mode is ReviewMode => mode === 'tongue' || mode === 'equality' || mode === 'kita';

/** The description a word has in its mode, if any. */
function hintFor(mode: ReviewMode, word: string): string | undefined {
  const list = mode === 'tongue' ? ROLE_WORDS : THEMES[mode];
  return list.find((w) => w.word === word)?.hint;
}

/** The words of a mode that are due today, the longest waiting first. */
export function dueReviews(reviews: Reviews | undefined, mode: ReviewMode, today: string): ReviewItem[] {
  return Object.values(reviews ?? {})
    .filter((r) => r.mode === mode && r.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due));
}

export interface ReviewUpdate {
  reviews: Reviews;
  /** Missed in this round: they come back. */
  scheduled: ReviewItem[];
  /** Guessed at the last reunion: awake again. */
  awakened: string[];
}

/** After a round: missed words (back) in, words guessed when due one step on. */
export function updateReviews(reviews: Reviews | undefined, round: Round, today: string): ReviewUpdate {
  const next: Reviews = { ...reviews };
  const scheduled: ReviewItem[] = [];
  const awakened: string[] = [];
  if (!isReviewMode(round.mode)) return { reviews: next, scheduled, awakened };
  const mode = round.mode;

  for (const found of round.words) {
    const key = reviewKey(mode, found.word);
    const item = next[key];
    if (!item || item.due > today) continue;
    const step = item.step + 1;
    if (step >= REVIEW_DAYS.length) {
      delete next[key];
      awakened.push(item.word);
    } else {
      next[key] = { ...item, step, due: addDays(today, REVIEW_DAYS[step]) };
    }
  }

  for (const word of round.missed ?? []) {
    const hint = hintFor(mode, word);
    const item: ReviewItem = { word, mode, step: 0, due: addDays(today, REVIEW_DAYS[0]), ...(hint ? { hint } : {}) };
    next[reviewKey(mode, word)] = item;
    scheduled.push(item);
  }
  return { reviews: next, scheduled, awakened };
}
