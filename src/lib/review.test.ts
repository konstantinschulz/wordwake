import { describe, expect, it } from 'vitest';
import { addDays } from './daily';
import { dueReviews, REVIEW_DAYS, updateReviews, type Reviews } from './review';
import type { Round } from './storage';

function round(mode: Round['mode'], found: string[], missed: string[]): Round {
  return {
    id: 'r',
    date: '2026-12-15T10:00:00Z',
    mode,
    prompt: '',
    seconds: 60,
    words: found.map((word) => ({ word, points: 1, source: 'word' as const })),
    rejected: [],
    missed,
  };
}

describe('addDays', () => {
  it('crosses months, years and summer time', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28');
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
  });
});

describe('updateReviews', () => {
  it('brings a missed word back tomorrow, with its description if it has one', () => {
    const { reviews, scheduled } = updateReviews(undefined, round('tongue', [], ['Richterin', 'Ampel']), '2026-12-15');
    expect(scheduled.map((r) => r.word)).toEqual(['Richterin', 'Ampel']);
    expect(reviews['tongue:richterin']).toMatchObject({ step: 0, due: '2026-12-16' });
    expect(reviews['tongue:richterin'].hint).toMatch(/^Sie /);
    expect(reviews['tongue:ampel'].hint).toBeUndefined();
  });

  it('spaces the reunions 1, 3 and 7 days apart, then the word is awake', () => {
    expect(REVIEW_DAYS).toEqual([1, 3, 7]);
    let day = '2026-12-15';
    let reviews: Reviews = updateReviews(undefined, round('kita', [], ['Fachkraft']), day).reviews;
    const dues: string[] = [];
    for (let i = 0; i < 3; i++) {
      day = reviews['kita:fachkraft'].due;
      dues.push(day);
      const update = updateReviews(reviews, round('kita', ['Fachkraft'], []), day);
      reviews = update.reviews;
      if (i === 2) expect(update.awakened).toEqual(['Fachkraft']);
    }
    expect(dues).toEqual(['2026-12-16', '2026-12-19', '2026-12-26']);
    expect(reviews).toEqual({});
  });

  it('does not count a word guessed before it is due', () => {
    const { reviews } = updateReviews(undefined, round('tongue', [], ['Ampel']), '2026-12-15');
    const same = updateReviews(reviews, round('tongue', ['Ampel'], []), '2026-12-15');
    expect(same.reviews['tongue:ampel'].step).toBe(0);
  });

  it('starts over when a word is missed again', () => {
    let { reviews } = updateReviews(undefined, round('tongue', [], ['Ampel']), '2026-12-15');
    reviews = updateReviews(reviews, round('tongue', ['Ampel'], []), '2026-12-16').reviews;
    expect(reviews['tongue:ampel'].step).toBe(1);
    reviews = updateReviews(reviews, round('tongue', [], ['Ampel']), '2026-12-19').reviews;
    expect(reviews['tongue:ampel']).toMatchObject({ step: 0, due: '2026-12-20' });
  });

  it('leaves other modes alone', () => {
    const { reviews, scheduled } = updateReviews({}, round('chain', ['Haustür'], []), '2026-12-15');
    expect(reviews).toEqual({});
    expect(scheduled).toEqual([]);
  });
});

describe('dueReviews', () => {
  it('lists the due words of one mode, the longest waiting first', () => {
    const reviews: Reviews = {
      'tongue:a': { word: 'A', mode: 'tongue', step: 0, due: '2026-12-14' },
      'tongue:b': { word: 'B', mode: 'tongue', step: 1, due: '2026-12-10' },
      'tongue:c': { word: 'C', mode: 'tongue', step: 0, due: '2026-12-16' },
      'kita:d': { word: 'D', mode: 'kita', step: 0, due: '2026-12-10' },
    };
    expect(dueReviews(reviews, 'tongue', '2026-12-15').map((r) => r.word)).toEqual(['B', 'A']);
    expect(dueReviews(undefined, 'kita', '2026-12-15')).toEqual([]);
  });
});
