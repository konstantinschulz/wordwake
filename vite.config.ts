import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

/** The commit the app is built from: short hash, "+" if there are uncommitted changes. */
function commit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    const hash = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const dirty = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return dirty ? `${hash}+` : hash;
  } catch {
    return '';
  }
}

/**
 * Emits sw.js from src/sw.js with the list of built files and the reminder
 * logic (src/lib/reminder.js) filled in, so the service worker can precache
 * the app shell without a plugin dependency.
 */
function serviceWorker(): Plugin {
  return {
    name: 'wordwake-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const shell = ['./', ...Object.keys(bundle).map((f) => './' + f)];
      const words = readdirSync('public/words').sort();
      const wordsHash = createHash('sha256');
      for (const f of words) wordsHash.update(readFileSync(`public/words/${f}`));
      const appHash = createHash('sha256').update(shell.join('\n')).digest('hex').slice(0, 10);
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__APP_VERSION__', appHash)
        .replace('__WORDS_VERSION__', wordsHash.digest('hex').slice(0, 10))
        .replace('__SHELL__', JSON.stringify([...shell, './manifest.webmanifest', './icons/icon-192.png', './icons/apple-touch-icon.png']))
        // The reminder logic, shared with the app: a module there, plain code here.
        .replace('// __REMINDER__ (src/lib/reminder.js, filled in by the build)', readFileSync('src/lib/reminder.js', 'utf8').replace(/^export /gm, ''));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  // Shown on "Verlauf, Sicherung & Info", so reports can be matched to a build.
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(commit()),
  },
  plugins: [svelte(), serviceWorker()],
});
