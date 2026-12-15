import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  blockedSet,
  exportFile,
  importFile,
  load,
  migrate,
  save,
  setBlockedWord,
  setOwnWord,
  VERSION,
  type Round,
  type SavedState,
} from './storage';

const empty = (): SavedState => ({ version: 1, settings: { seconds: 30 }, rounds: [] });

describe('Eigene und gesperrte Wörter', () => {
  it('sperrt und entsperrt ein Wort', () => {
    const blocked = setBlockedWord(empty(), 'Klinkhammer', true);
    expect(blockedSet(blocked)).toEqual(new Set(['klinkhammer']));
    expect(blockedSet(setBlockedWord(blocked, 'klinkhammer', false))).toEqual(new Set());
  });

  it('ein Wort ist nie zugleich eigenes und gesperrtes', () => {
    const own = setOwnWord(empty(), 'Planstatt', true);
    const blocked = setBlockedWord(own, 'Planstatt', true);
    expect(blocked.ownWords).toEqual({});
    expect(setOwnWord(blocked, 'Planstatt', true).blockedWords).toEqual({});
  });

  it('nimmt Sperrliste und Meldungen in die Sicherung mit', async () => {
    const backup: SavedState = {
      ...setBlockedWord(empty(), 'Mauermann', true),
      reports: [{ word: 'Mauermann', reason: 'no-word', context: 'Wortkette', date: '2026-12-08T10:00:00Z' }],
    };
    const file = new File([JSON.stringify(backup)], 'backup.json');
    const { state } = await importFile(file, setBlockedWord(empty(), 'Klinkhammer', true));
    expect(blockedSet(state)).toEqual(new Set(['klinkhammer', 'mauermann']));
    expect(state.reports).toHaveLength(1);
    // Importing twice does not double the reports.
    expect((await importFile(file, state)).state.reports).toHaveLength(1);
  });

  it('übernimmt wiederkehrende Wörter aus der Sicherung, der Stand des Geräts gewinnt', async () => {
    const item = (step: number) => ({ word: 'Ampel', mode: 'tongue' as const, step, due: '2026-12-20' });
    const backup: SavedState = {
      ...empty(),
      review: { 'tongue:ampel': item(0), 'kita:bindung': { word: 'Bindung', mode: 'kita', step: 1, due: '2026-12-18' } },
    };
    const file = new File([JSON.stringify(backup)], 'backup.json');
    const { state } = await importFile(file, { ...empty(), review: { 'tongue:ampel': item(2) } });
    expect(state.review?.['tongue:ampel'].step).toBe(2);
    expect(state.review?.['kita:bindung'].word).toBe('Bindung');
  });
});

const round = (id: string, date: string, mode = 'letter'): Round =>
  ({ id, date, mode, prompt: 'A', seconds: 30, words: [{ word: 'Ast', points: 3 }], rejected: [] }) as unknown as Round;

describe('Migrationen', () => {
  // Made-up steps: version 1 kept the length as `duration`, 2 named it `seconds`, 3 added the theme.
  const steps = {
    1: (s: Record<string, unknown>) => ({ ...s, settings: { seconds: s.duration }, duration: undefined }),
    2: (s: Record<string, unknown>) => ({ ...s, settings: { ...(s.settings as object), theme: 'auto' } }),
  };

  it('bringt einen alten Stand Schritt für Schritt auf die neue Version', () => {
    const old = { version: 1, duration: 60, rounds: [] };
    expect(migrate(old, steps, 3)).toEqual({ version: 3, settings: { seconds: 60, theme: 'auto' }, rounds: [] });
    expect(migrate({ ...old, version: 2, settings: { seconds: 90 } }, steps, 3)).toMatchObject({
      version: 3,
      settings: { seconds: 90, theme: 'auto' },
    });
    expect(old).toEqual({ version: 1, duration: 60, rounds: [] }); // the original stays as it was
  });

  it('liest nichts, dem ein Schritt fehlt, das neuer ist oder keine Version hat', () => {
    expect(migrate({ version: 1, rounds: [] }, { 2: steps[2] }, 3)).toBeUndefined();
    expect(migrate({ version: 4, rounds: [] }, steps, 3)).toBeUndefined();
    for (const value of [null, [], 'x', { rounds: [] }, { version: '1' }, { version: 0 }, { version: 1.5 }])
      expect(migrate(value, steps, 3)).toBeUndefined();
  });

  it('hat für jede ältere Version einen Schritt', () => {
    for (let version = 1; version <= VERSION; version++)
      expect(migrate({ version, settings: { seconds: 30 }, rounds: [] })?.version).toBe(VERSION);
  });
});

describe('Gespeicherter Stand', () => {
  let store: Map<string, string>;
  const stored = () => JSON.parse(store.get('wordwake:v1')!);
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('schreibt einen Stand aus einer neueren Version nicht über, liest aber, was sie kann', async () => {
    const newer = {
      version: VERSION + 1,
      settings: { seconds: 60, sound: 'leise' },
      rounds: [round('a', '2026-12-01T10:00:00Z'), round('z', '2026-12-02T10:00:00Z', 'zukunft')],
      futureField: [1, 2, 3],
    };
    store.set('wordwake:v1', JSON.stringify(newer));
    const { state, newer: isNewer } = load();
    expect(isNewer).toBe(true);
    expect(state.rounds.map((r) => r.id)).toEqual(['a']);
    expect(state.settings.seconds).toBe(60);

    expect(save({ ...state, rounds: [] })).toBe('newer');
    expect(stored()).toEqual(newer);
    // The backup is the newer version's state, as it wrote it.
    expect(JSON.parse(await exportFile(state).text())).toEqual(newer);
    // Nor does it import a backup it cannot read in full.
    const file = new File([JSON.stringify(newer)], 'backup.json');
    await expect(importFile(file, state)).rejects.toThrow('neueren Version');
  });

  it('merkt, wenn eine neuere Version inzwischen gespeichert hat', () => {
    const { state } = load();
    expect(save(state)).toBe('saved');
    store.set('wordwake:v1', JSON.stringify({ ...state, version: VERSION + 1 }));
    expect(save(state)).toBe('newer');
    expect(stored().version).toBe(VERSION + 1);
  });

  it('speichert immer mit der eigenen Version', () => {
    expect(save({ ...empty(), version: 0 })).toBe('saved');
    expect(stored().version).toBe(VERSION);
  });

  it('legt Runden mit ihrer Version beiseite und holt sie zurück, sobald sie lesbar sind', () => {
    store.set(
      'wordwake:v1',
      JSON.stringify({ ...empty(), rounds: [round('b', '2026-12-02T10:00:00Z'), round('z', '2026-12-03T10:00:00Z', 'zukunft')] }),
    );
    const { state } = load();
    expect(state.rounds.map((r) => r.id)).toEqual(['b']);
    expect(state.unreadRounds).toEqual([{ version: VERSION, round: round('z', '2026-12-03T10:00:00Z', 'zukunft') }]);

    // As a version that knows the game finds them: they come back, in order, once.
    store.set(
      'wordwake:v1',
      JSON.stringify({
        ...empty(),
        rounds: [round('b', '2026-12-02T10:00:00Z')],
        unreadRounds: [
          { version: VERSION, round: round('a', '2026-12-01T10:00:00Z') },
          { version: VERSION, round: round('b', '2026-12-02T10:00:00Z') },
          { version: VERSION, round: round('z', '2026-12-03T10:00:00Z', 'zukunft') },
        ],
      }),
    );
    const back = load().state;
    expect(back.rounds.map((r) => r.id)).toEqual(['a', 'b']);
    expect(back.unreadRounds?.map((u) => (u.round as Round).id)).toEqual(['z']);
  });

  it('versteht Runden, die vor dem Versionsfeld beiseitegelegt wurden', () => {
    store.set(
      'wordwake:v1',
      JSON.stringify({ ...empty(), unreadRounds: [round('a', '2026-12-01T10:00:00Z'), round('z', '2026-12-03T10:00:00Z', 'zukunft')] }),
    );
    const { state } = load();
    expect(state.rounds.map((r) => r.id)).toEqual(['a']);
    expect(state.unreadRounds).toEqual([{ version: 1, round: round('z', '2026-12-03T10:00:00Z', 'zukunft') }]);
  });
});
