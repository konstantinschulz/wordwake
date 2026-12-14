/// <reference types="node" />
import { defineConfig } from '@playwright/test';

// Tests run against the production build (`npm run build` first; `npm test` does both).
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    locale: 'de-DE',
    // Locally use the installed Chrome; CI installs Playwright's Chromium.
    // There the full browser, not the slim "headless shell" (the default),
    // which refuses notifications even when the test grants the permission.
    channel: process.env.CI ? 'chromium' : 'chrome',
  },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
  },
});
