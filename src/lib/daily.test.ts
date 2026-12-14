import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  dailyNumber,
  dailyStreak,
  dailyWord,
  dayKey,
  giveUp,
  newDaily,
  reveal,
  revealOrder,
  shareText,
  untilNext,
  type DailyState,
} from './daily';
import { DAILY_WORDS } from './daily-words';
import { find } from './dictionary';
import { checkDailyGuess, isMasculinePerson } from './puzzles';

beforeAll(() => {
  // The app fetches ./words/<letter>.json; here they come straight from disk.
  vi.stubGlobal('fetch', async (url: string) => {
    const file = new URL(`../../public/words/${url.split('/').pop()}`, import.meta.url);
    return new Response(await readFile(file));
  });
});

describe('Tagesrätsel', () => {
  it('zählt die Tage ab Nr. 1, auch über die Zeitumstellung', () => {
    expect(dayKey(new Date(2026, 11, 15, 23, 59))).toBe('2026-12-15');
    expect(dailyNumber('2026-12-15')).toBe(1);
    expect(dailyNumber('2026-12-16')).toBe(2);
    expect(dailyNumber('2027-03-29') - dailyNumber('2027-03-27')).toBe(2);
  });

  it('hat für jeden Tag ein festes Wort und eine feste Reihenfolge der Buchstaben', () => {
    expect(dailyWord('2026-12-15')).toBe(DAILY_WORDS[0]);
    expect(dailyWord('2026-12-16')).toBe(DAILY_WORDS[1]);
    const order = revealOrder('2026-12-20', 9);
    expect(order[0]).toBe(0);
    expect([...order].sort((a, b) => a - b)).toEqual([...Array(9).keys()]);
    expect(revealOrder('2026-12-20', 9)).toEqual(order);
    const others = ['2026-12-21', '2026-12-22', '2026-12-23'].map((k) => revealOrder(k, 9).join());
    expect(others.some((o) => o !== order.join())).toBe(true);
    // After the end of the list it starts over.
    const later = new Date(Date.UTC(2026, 11, 15 + DAILY_WORDS.length)).toISOString().slice(0, 10);
    expect(dailyWord(later)).toBe(DAILY_WORDS[0]);
  });

  it('stellt nur Wörter, die das Wörterbuch kennt, ohne männliche Form für alle', async () => {
    expect(new Set(DAILY_WORDS).size).toBe(DAILY_WORDS.length);
    expect(DAILY_WORDS.length).toBeGreaterThanOrEqual(365);
    for (const word of DAILY_WORDS) {
      expect(word, word).toMatch(/^[A-ZÄÖÜ][a-zäöüß]{4,11}$/);
      const entry = await find(word.toLowerCase());
      expect(entry?.word, word).toBe(word);
      expect(entry?.hidden, word).toBeFalsy();
    }
    const has = (w: string) => DAILY_WORDS.some((d) => d.toLowerCase() === w);
    expect(DAILY_WORDS.filter((w) => isMasculinePerson(w, has))).toEqual([]);
  });

  it('deckt Buchstaben auf, bis das Wort ganz zu sehen und damit aufgelöst ist', () => {
    let state = newDaily();
    for (let i = 0; i < 3; i++) state = reveal(state, 4);
    expect(state).toMatchObject({ revealed: 4, done: true, solved: false });
    expect(giveUp(newDaily())).toMatchObject({ revealed: 1, done: true, solved: false });
  });

  it('nimmt nur echte Versuche als Fehlversuch', async () => {
    const shown = [0];
    expect(await checkDailyGuess('Kleinod', 'Kleinod', shown, [])).toBe('solved');
    expect(await checkDailyGuess(' kleinod ', 'Kleinod', shown, [])).toBe('solved');
    expect(await checkDailyGuess('Kleid', 'Kleinod', shown, [])).toBe('length');
    expect(await checkDailyGuess('Ansicht', 'Kleinod', shown, [])).toBe('letters');
    expect(await checkDailyGuess('Kxyzqrw', 'Kleinod', shown, [])).toBe('unknown');
    expect(await checkDailyGuess('Kapelle', 'Kleinod', shown, [])).toBe('wrong');
    expect(await checkDailyGuess('kapelle', 'Kleinod', shown, ['Kapelle'])).toBe('again');
  });

  it('zählt die Tage in Folge, auch wenn das heutige noch offen ist', () => {
    const solved: DailyState = { revealed: 2, guesses: [], done: true, solved: true };
    const daily = { '2026-12-18': solved, '2026-12-19': solved, '2026-12-20': solved };
    expect(dailyStreak(daily, '2026-12-20')).toBe(3);
    expect(dailyStreak(daily, '2026-12-21')).toBe(3);
    expect(dailyStreak(daily, '2026-12-22')).toBe(0);
    expect(dailyStreak({ ...daily, '2026-12-19': giveUp(newDaily()) }, '2026-12-20')).toBe(1);
  });

  it('teilt das Ergebnis, ohne das Wort zu verraten', () => {
    const key = '2026-12-20';
    const word = dailyWord(key);
    const text = shareText(key, { revealed: 2, guesses: [], done: true, solved: true }, 'https://example.org/wordwake/');
    const [title, tiles, line, url] = text.split('\n');
    expect(title).toBe('Wordwake · Tagesrätsel Nr. 6');
    expect([...tiles.matchAll(/⬜/gu)]).toHaveLength(2);
    expect([...tiles.matchAll(/🟧/gu)]).toHaveLength(word.length - 2);
    expect(line).toContain(`2 von ${word.length}`);
    expect(url).toBe('https://example.org/wordwake/');
    expect(text.toLowerCase()).not.toContain(word.toLowerCase());
    const lost = shareText(key, giveUp(newDaily()), '');
    expect(lost).toContain('⬛');
    expect(lost).not.toContain('🟧');
  });

  it('sagt, wann das nächste Rätsel kommt', () => {
    expect(untilNext(new Date(2026, 11, 20, 18, 48))).toBe('5 Std. 12 Min.');
    expect(untilNext(new Date(2026, 11, 20, 23, 30))).toBe('30 Min.');
    expect(untilNext(new Date(2026, 11, 20, 10, 0))).toBe('14 Std.');
  });
});
