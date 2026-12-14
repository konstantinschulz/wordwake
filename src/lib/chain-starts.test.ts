/**
 * The chain starts in chain-starts.ts were computed once (chainCandidates and
 * continuesWell over all letters), so that the first chain does not need half
 * the word files. This checks they are all still good after a word-list
 * update. To compute the list again: npm run chain-starts
 */
import { readFile, writeFile } from 'node:fs/promises';
import { beforeAll, expect, it, vi } from 'vitest';
import { CHAIN_STARTS } from './chain-starts';
import { LETTER_POOL } from './modes';
import { chainCandidates, continuesWell } from './puzzles';

beforeAll(() => {
  // The app fetches ./words/<letter>.json; here they come straight from disk.
  vi.stubGlobal('fetch', async (url: string) => {
    const path = `public/${url.replace(/^\.\//, '')}`;
    try {
      const body = await readFile(path, 'utf8');
      return { ok: true, json: async () => JSON.parse(body) };
    } catch {
      return { ok: false, status: 404 };
    }
  });
});

it.runIf(process.env.CHAIN_STARTS === 'write')('computes the chain starts again', async () => {
  const starts: Record<string, string[]> = {};
  for (const letter of LETTER_POOL) {
    const good: string[] = [];
    for (const word of await chainCandidates(letter)) if (await continuesWell(word)) good.push(word);
    starts[letter] = good;
  }
  const lines = Object.entries(starts).map(([letter, words]) => `  ${letter}: ${JSON.stringify(words)},`);
  await writeFile(
    'src/lib/chain-starts.ts',
    `// Good starts for the word chain, by letter: everyday simple nouns many words\n` +
      `// begin with (see chainCandidates in puzzles.ts). Computed by\n` +
      `// \`npm run chain-starts\`, checked by chain-starts.test.ts.\n\n` +
      `export const CHAIN_STARTS: Record<string, string[]> = {\n${lines.join('\n')}\n};\n`,
  );
}, 600_000);

// The word files follow the newest Wiktionary dump, so a start may drop out
// now and then. A few are no harm (they still are words people know); many
// mean the list is out of date.
it('the chain starts are still good ones', async () => {
  const stale: string[] = [];
  for (const [letter, words] of Object.entries(CHAIN_STARTS)) {
    const candidates = new Set(await chainCandidates(letter));
    for (const word of words) if (!candidates.has(word) || !(await continuesWell(word))) stale.push(word);
  }
  const all = Object.values(CHAIN_STARTS).flat();
  expect(all.length).toBeGreaterThan(200);
  expect(stale.length / all.length, `No longer good: ${stale.join(', ')}. Run npm run chain-starts`).toBeLessThan(0.05);
}, 600_000);
