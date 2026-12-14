import { defineConfig } from 'vitest/config';

// Unit tests for the game logic (src/**/*.test.ts). They read the word files
// from public/words/, so run `npm run words` (or a build) first; `npm test` does.
// Browser tests live in tests/ and run with Playwright.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
    environment: 'node',
  },
});
