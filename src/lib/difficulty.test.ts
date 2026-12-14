import { describe, expect, it } from 'vitest';
import { MAX_SHARE, MIN_SHARE, rareShare, recentHits, START_SHARE } from './difficulty';
import type { Round } from './storage';

function round(mode: Round['mode'], hits: number, misses: number): Round {
  return {
    id: crypto.randomUUID(),
    date: '2026-12-15T10:00:00Z',
    mode,
    prompt: '',
    seconds: 60,
    words: Array.from({ length: hits }, (_, i) => ({ word: `W${i}`, points: 1, source: 'word' as const })),
    rejected: [],
    missed: Array.from({ length: misses }, (_, i) => `M${i}`),
  };
}

describe('rareShare', () => {
  it('starts in the middle until there are enough puzzles to judge', () => {
    expect(rareShare([])).toBe(START_SHARE);
    expect(rareShare([round('tongue', 5, 0)])).toBe(START_SHARE);
  });

  it('grows with the hit rate, within its bounds', () => {
    expect(rareShare([round('tongue', 5, 15)])).toBe(MIN_SHARE);
    expect(rareShare([round('tongue', 20, 0)])).toBe(MAX_SHARE);
    const three = rareShare([round('tongue', 15, 5)]);
    expect(three).toBeGreaterThan(0.6);
    expect(three).toBeLessThan(0.7);
  });

  it('looks only at recent Zungenspitze rounds', () => {
    const old = Array.from({ length: 10 }, () => round('tongue', 0, 10));
    const recent = [round('tongue', 30, 0), round('tongue', 15, 0)];
    expect(recentHits([...old, ...recent])).toEqual({ hits: 45, total: 45 });
    expect(rareShare([...old, ...recent, round('letter', 0, 0), round('kita', 0, 20)])).toBe(MAX_SHARE);
  });
});
