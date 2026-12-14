import { describe, expect, it } from 'vitest';
import { talkPrompt } from './talk';

const words = { word: 'Sonnenblume', head: 'Sonne', tail: 'Blume' };

describe('talkPrompt', () => {
  it('comes after every other word, starting with the first', () => {
    expect(talkPrompt(words, 1, false)?.text).toContain('Sonnenblume');
    expect(talkPrompt(words, 2, false)).toBeNull();
    expect(talkPrompt(words, 3, false)?.text).toContain('Sonne');
    expect(talkPrompt(words, 4, false)).toBeNull();
  });

  it('always comes after an invented word, inviting a story', () => {
    const prompt = talkPrompt({ word: 'Blumenpinguin', head: 'Blume', tail: 'Pinguin' }, 2, true);
    expect(prompt?.text).toContain('Blumenpinguin');
  });

  it('never needs an article and always says why', () => {
    for (let count = 1; count < 40; count++) {
      for (const invented of [false, true]) {
        const prompt = talkPrompt(words, count, invented);
        if (!prompt) continue;
        expect(prompt.text).not.toMatch(/\b(der|die|das|den|dem|ein|eine|einen)\s+(Sonnenblume|Blume|Sonne)\b/i);
        expect(prompt.why.length).toBeGreaterThan(5);
      }
    }
  });
});
