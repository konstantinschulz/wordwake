import { describe, expect, it } from 'vitest';
import type { FoundWord, ModeId } from './modes';
import { BADGES, earnedBadges, gains, longestStreak, wakefulness, WAKE_LEVELS } from './progress';
import { pickTeaser, REMINDER_DAYS, shouldRemind, TEASERS } from './reminder.js';
import type { Round, SavedState } from './storage';

let id = 0;
function round(date: string, mode: ModeId, words: (string | Partial<FoundWord>)[], seconds = 30): Round {
  return {
    id: String(++id),
    date: new Date(date).toISOString(),
    mode,
    prompt: '',
    seconds,
    words: words.map((w) => (typeof w === 'string' ? { word: w, points: 1, source: 'word', tier: 1 } : { word: 'x', points: 1, source: 'word', ...w })),
    rejected: [],
  };
}
const state = (rounds: Round[], extra: Partial<SavedState> = {}): SavedState => ({
  version: 1,
  settings: { seconds: 30 },
  rounds,
  ...extra,
});
const has = (s: SavedState, badge: string) => earnedBadges(s).some((b) => b.id === badge);

describe('Wachheitsgrad', () => {
  it('zählt jedes Wort einmal, über alle Runden und Spiele', () => {
    const rounds = [
      round('2026-12-01T10:00', 'letter', ['Haus', 'Hund']),
      round('2026-12-02T10:00', 'chain', ['Haustür', 'haus']),
      round('2026-12-02T11:00', 'kids', [{ word: 'Sonnenpinguin', source: 'invented' }]),
    ];
    expect(wakefulness(rounds).words).toBe(3);
    expect(wakefulness([]).level.title).toBe('Tiefschlaf');
  });

  it('steigt mit der Zahl der Wörter und zeigt den Weg zur nächsten Stufe', () => {
    const words = Array.from({ length: 25 }, (_, i) => `Wort${i}`);
    const wake = wakefulness([round('2026-12-01T10:00', 'letter', words)]);
    expect(wake.level.title).toBe('Traumphase');
    expect(wake.next?.title).toBe('Blinzeln');
    expect(wake.progress).toBeCloseTo(5 / 40);
    for (let i = 1; i < WAKE_LEVELS.length; i++) expect(WAKE_LEVELS[i].from).toBeGreaterThan(WAKE_LEVELS[i - 1].from);
  });
});

describe('Abzeichen', () => {
  it('haben eindeutige Namen und erklären, was es braucht', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    expect(new Set(BADGES.map((b) => b.title)).size).toBe(BADGES.length);
    for (const b of BADGES) expect(b.text.length, b.id).toBeGreaterThan(10);
    expect(earnedBadges(state([]))).toEqual([]);
  });

  it('zählen die längste Serie, auch über eine Zeitumstellung', () => {
    const days = ['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-28'];
    const rounds = days.map((d) => round(`${d}T12:00`, 'letter', ['Haus']));
    expect(longestStreak(rounds)).toBe(4);
    expect(has(state(rounds), 'streak3')).toBe(true);
    expect(has(state(rounds), 'streak7')).toBe(false);
  });

  it('erkennen besondere Runden', () => {
    const chain = round('2026-12-06T23:30', 'chain', Array.from({ length: 10 }, (_, i) => `Glied${i}`));
    const s = state([chain]);
    expect(has(s, 'first')).toBe(true);
    expect(has(s, 'chain10')).toBe(true);
    expect(has(s, 'chain20')).toBe(false);
    expect(has(s, 'night')).toBe(true);
    expect(has(s, 'early')).toBe(false);
    expect(has(s, 'sunday')).toBe(true); // 6 December 2026 is a Sunday
    expect(has(state([round('2026-12-07T10:00', 'tongue', [{ points: 5 }])]), 'flash')).toBe(true);
    expect(has(state([round('2026-12-07T10:00', 'tongue', [{ points: 4 }])]), 'flash')).toBe(false);
  });

  it('merken, wenn ein Rekord geschlagen wurde', () => {
    const first = round('2026-12-01T10:00', 'letter', ['A', 'B']);
    const lower = round('2026-12-02T10:00', 'letter', ['C']);
    const higher = round('2026-12-03T10:00', 'letter', ['D', 'E', 'F']);
    const other = round('2026-12-03T11:00', 'letter', ['G', 'H', 'I'], 60);
    expect(has(state([first, lower, other]), 'record')).toBe(false);
    expect(has(state([first, lower, higher]), 'record')).toBe(true);
  });

  it('zeigt nach einer Runde, was sie Neues gebracht hat', () => {
    const before = state([]);
    const words = Array.from({ length: 20 }, (_, i) => `Wort${i}`);
    const after = state([round('2026-12-07T10:00', 'letter', words)]);
    const gained = gains(before, after);
    expect(gained.badges.map((b) => b.id)).toEqual(expect.arrayContaining(['first', 'avalanche']));
    expect(gained.level?.title).toBe('Traumphase');
    expect(gains(after, after)).toEqual({ badges: [] });
  });
});

describe('Erinnerung', () => {
  const lastPlayed = '2026-12-01T10:00:00.000Z';
  const later = (days: number) => new Date(new Date(lastPlayed).getTime() + days * 86_400_000);

  it('kommt erst nach der Pause und nur, wenn sie eingeschaltet ist', () => {
    expect(shouldRemind({ enabled: true, lastPlayed }, later(REMINDER_DAYS - 0.5))).toBe(false);
    expect(shouldRemind({ enabled: true, lastPlayed }, later(REMINDER_DAYS))).toBe(true);
    expect(shouldRemind({ enabled: false, lastPlayed }, later(30))).toBe(false);
    expect(shouldRemind(undefined, later(30))).toBe(false);
    expect(shouldRemind({ enabled: true }, later(30))).toBe(false);
  });

  it('kommt nur einmal pro Pause', () => {
    expect(shouldRemind({ enabled: true, lastPlayed, remindedFor: lastPlayed }, later(30))).toBe(false);
    // After the next round, the next break may bring one again.
    const next = '2026-12-20T10:00:00.000Z';
    expect(shouldRemind({ enabled: true, lastPlayed: next, remindedFor: lastPlayed }, new Date('2026-12-26T10:00'))).toBe(true);
  });

  it('macht keinen Druck', () => {
    for (const t of TEASERS) {
      expect(t.body, t.title).not.toMatch(/vermiss|traurig|schade|verlier|Serie|musst|endlich|vergessen/i);
    }
    expect(pickTeaser(0)).toBe(TEASERS[0]);
    expect(pickTeaser(0.9999)).toBe(TEASERS.at(-1));
  });
});
