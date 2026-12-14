// Zungenspitze grows with the player: one learns most from tasks one solves
// mostly, but not always (Bjork's "desirable difficulties"). The share of
// uncommon words (tier 3, the rest is tier 2) follows the player's recent hit
// rate: the more they guess, the rarer the words. No state of its own: it is
// read from the saved rounds, so it works for old rounds and backups too.

import type { Round } from './storage';

/** How many recent puzzles the hit rate is taken from. */
export const RECENT_PUZZLES = 40;
/** Fewer puzzles than this: not enough to judge, the start value applies. */
export const MIN_PUZZLES = 10;
/** Share of uncommon words for a new player, and its bounds. */
export const START_SHARE = 0.5;
export const MIN_SHARE = 0.2;
export const MAX_SHARE = 0.9;

/** Guessed and all puzzles of the latest Zungenspitze rounds, about RECENT_PUZZLES of them. */
export function recentHits(rounds: Round[]): { hits: number; total: number } {
  let hits = 0;
  let total = 0;
  for (let i = rounds.length - 1; i >= 0 && total < RECENT_PUZZLES; i--) {
    const round = rounds[i];
    if (round.mode !== 'tongue') continue;
    hits += round.words.length;
    total += round.words.length + (round.missed?.length ?? 0);
  }
  return { hits, total };
}

/**
 * The share of uncommon words for the next round: 0.2 at a hit rate of 50 %
 * or less, 0.9 at 90 % or more, in between in proportion. A player who guesses
 * about three in four words gets about two uncommon words in three.
 */
export function rareShare(rounds: Round[]): number {
  const { hits, total } = recentHits(rounds);
  if (total < MIN_PUZZLES) return START_SHARE;
  const rate = hits / total;
  const share = MIN_SHARE + ((rate - 0.5) / 0.4) * (MAX_SHARE - MIN_SHARE);
  return Math.min(MAX_SHARE, Math.max(MIN_SHARE, share));
}
