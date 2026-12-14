// Progress beyond a single round: how awake the player's vocabulary is (all
// different words ever found) and badges for things worth celebrating. All of
// it is derived from the saved rounds, so backups and old saves just work.

import { normalize } from './dictionary';
import { isSearchMode, type ModeId } from './modes';
import { score, type Round, type SavedState } from './storage';

// ------------------------------------------------------------- Wachheitsgrad

export interface WakeLevel {
  /** Different words needed for this level. */
  from: number;
  emoji: string;
  title: string;
}

/** From deep sleep to wide awake: the more different words, the more awake. */
export const WAKE_LEVELS: WakeLevel[] = [
  { from: 0, emoji: '😴', title: 'Tiefschlaf' },
  { from: 20, emoji: '💭', title: 'Traumphase' },
  { from: 60, emoji: '😌', title: 'Blinzeln' },
  { from: 150, emoji: '🥱', title: 'Gähnen' },
  { from: 300, emoji: '🙆', title: 'Recken und Strecken' },
  { from: 600, emoji: '☕', title: 'Erster Kaffee' },
  { from: 1000, emoji: '🌤️', title: 'Munter' },
  { from: 2000, emoji: '☀️', title: 'Hellwach' },
  { from: 4000, emoji: '🎉', title: 'Putzmunter' },
];

/** Every different word found in any round (made-up words of children aside). */
export function distinctWords(rounds: Round[]): Set<string> {
  const words = new Set<string>();
  for (const round of rounds) {
    for (const w of round.words) if (w.source !== 'invented') words.add(normalize(w.word));
  }
  return words;
}

export interface Wakefulness {
  words: number;
  level: WakeLevel;
  next?: WakeLevel;
  /** Share of the way from this level to the next, 0..1 (1 at the top). */
  progress: number;
}

export function wakefulness(rounds: Round[]): Wakefulness {
  const words = distinctWords(rounds).size;
  const index = WAKE_LEVELS.filter((l) => words >= l.from).length - 1;
  const level = WAKE_LEVELS[index];
  const next = WAKE_LEVELS[index + 1];
  const progress = next ? (words - level.from) / (next.from - level.from) : 1;
  return { words, level, ...(next ? { next } : {}), progress };
}

// ------------------------------------------------------------------ Abzeichen

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  /** What it takes, shown for earned and open badges alike. */
  text: string;
  earned: (state: SavedState) => boolean;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** The longest run of consecutive days with at least one round, ever. */
export function longestStreak(rounds: Round[]): number {
  const days = [...new Set(rounds.map((r) => dayKey(new Date(r.date))))]
    .map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(y, m - 1, d).getTime();
    })
    .sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    // Calendar days, so a change to or from summer time is no gap.
    const gap = i > 0 ? Math.round((days[i] - days[i - 1]) / 86_400_000) : 0;
    run = gap === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

const inMode = (state: SavedState, ...modes: ModeId[]) => state.rounds.filter((r) => modes.includes(r.mode));
const most = (rounds: Round[]) => Math.max(0, ...rounds.map((r) => r.words.length));
const hour = (r: Round) => new Date(r.date).getHours();

/** Whether some round beat the best earlier score in the same mode and time. */
function beatRecord(rounds: Round[]): boolean {
  const best = new Map<string, number>();
  for (const r of rounds) {
    const key = `${r.mode}:${r.seconds}`;
    const before = best.get(key) ?? 0;
    const points = score(r);
    if (before > 0 && points > before) return true;
    best.set(key, Math.max(before, points));
  }
  return false;
}

export const BADGES: Badge[] = [
  { id: 'first', emoji: '🌅', title: 'Aufgewacht', text: 'Die erste Runde gespielt', earned: (s) => s.rounds.length >= 1 },
  { id: 'streak3', emoji: '🔥', title: 'Dranbleiben', text: 'An 3 Tagen hintereinander gespielt', earned: (s) => longestStreak(s.rounds) >= 3 },
  { id: 'streak7', emoji: '🎖️', title: 'Eine ganze Woche', text: 'An 7 Tagen hintereinander gespielt', earned: (s) => longestStreak(s.rounds) >= 7 },
  { id: 'streak30', emoji: '🏅', title: 'Monatsmarathon', text: 'An 30 Tagen hintereinander gespielt', earned: (s) => longestStreak(s.rounds) >= 30 },
  { id: 'rounds50', emoji: '🎯', title: 'Fünfzig!', text: '50 Runden gespielt', earned: (s) => s.rounds.length >= 50 },
  { id: 'rounds100', emoji: '💯', title: 'Dreistellig', text: '100 Runden gespielt', earned: (s) => s.rounds.length >= 100 },
  {
    id: 'points1000',
    emoji: '🌟',
    title: 'Tausendsassa',
    text: 'Insgesamt 1000 Punkte gesammelt',
    earned: (s) => s.rounds.reduce((sum, r) => sum + score(r), 0) >= 1000,
  },
  { id: 'record', emoji: '📈', title: 'Über dich hinaus', text: 'Den eigenen Rekord geschlagen', earned: (s) => beatRecord(s.rounds) },
  { id: 'early', emoji: '🐓', title: 'Morgenstund', text: 'Eine Runde vor 7 Uhr gespielt', earned: (s) => s.rounds.some((r) => hour(r) < 7 && hour(r) >= 4) },
  { id: 'night', emoji: '🦉', title: 'Nachteule', text: 'Eine Runde nach 23 Uhr gespielt', earned: (s) => s.rounds.some((r) => hour(r) >= 23 || hour(r) < 4) },
  { id: 'sunday', emoji: '🛋️', title: 'Sonntagsrunde', text: 'An einem Sonntag gespielt', earned: (s) => s.rounds.some((r) => new Date(r.date).getDay() === 0) },
  { id: 'long', emoji: '⏱️', title: 'Langer Atem', text: 'Eine Runde mit 120 Sekunden gespielt', earned: (s) => s.rounds.some((r) => r.seconds === 120) },
  {
    id: 'allModes',
    emoji: '🧭',
    title: 'Rundumblick',
    text: 'Alle vier Spiele mindestens einmal gespielt',
    earned: (s) => (['letter', 'prefix', 'tongue', 'chain'] as ModeId[]).every((m) => s.rounds.some((r) => r.mode === m)),
  },
  {
    id: 'avalanche',
    emoji: '🏔️',
    title: 'Wortlawine',
    text: '20 Wörter in einer Runde Anfangsbuchstabe oder Wortanfang',
    earned: (s) => most(s.rounds.filter((r) => isSearchMode(r.mode))) >= 20,
  },
  { id: 'tongue5', emoji: '👅', title: 'Auf der Zunge', text: '5 Rätselwörter in einer Runde erraten', earned: (s) => most(inMode(s, 'tongue', 'equality', 'kita')) >= 5 },
  {
    id: 'flash',
    emoji: '⚡',
    title: 'Geistesblitz',
    text: 'Ein Rätselwort erraten, als noch 8 Buchstaben verdeckt waren',
    earned: (s) => inMode(s, 'tongue', 'equality', 'kita').some((r) => r.words.some((w) => w.points >= 5)),
  },
  { id: 'chain10', emoji: '⛓️', title: 'Kettenreaktion', text: '10 Glieder in einer Wortkette', earned: (s) => most(inMode(s, 'chain')) >= 10 },
  { id: 'chain20', emoji: '🐍', title: 'Lange Schlange', text: '20 Glieder in einer Wortkette', earned: (s) => most(inMode(s, 'chain')) >= 20 },
  {
    id: 'rare',
    emoji: '💎',
    title: 'Schatzsuche',
    text: '25 verschiedene sehr seltene Wörter gefunden',
    earned: (s) => new Set(s.rounds.flatMap((r) => r.words.filter((w) => w.tier === 4).map((w) => normalize(w.word)))).size >= 25,
  },
  {
    id: 'themes',
    emoji: '🎓',
    title: 'Fachkundig',
    text: 'In beiden Themenrätseln je ein Wort erraten',
    earned: (s) => (['equality', 'kita'] as ModeId[]).every((m) => inMode(s, m).some((r) => r.words.length > 0)),
  },
  { id: 'kids', emoji: '🧸', title: 'Gemeinsam', text: 'Eine Wortkette mit Kindern gespielt', earned: (s) => inMode(s, 'kids').some((r) => r.words.length > 0) },
  { id: 'own', emoji: '✍️', title: 'Wortschöpfung', text: 'Ein eigenes Wort bestätigt', earned: (s) => Object.keys(s.ownWords ?? {}).length > 0 },
];

export function earnedBadges(state: SavedState): Badge[] {
  return BADGES.filter((b) => b.earned(state));
}

/** What a round brought beyond its points: new badges and a new wake level. */
export interface Gains {
  badges: Badge[];
  level?: WakeLevel;
}

export function gains(before: SavedState, after: SavedState): Gains {
  const had = new Set(earnedBadges(before).map((b) => b.id));
  const badges = earnedBadges(after).filter((b) => !had.has(b.id));
  const was = wakefulness(before.rounds).level;
  const is = wakefulness(after.rounds).level;
  return { badges, ...(is.from > was.from ? { level: is } : {}) };
}
