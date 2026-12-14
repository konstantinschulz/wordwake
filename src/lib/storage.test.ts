import { describe, expect, it } from 'vitest';
import { blockedSet, importFile, setBlockedWord, setOwnWord, type SavedState } from './storage';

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
