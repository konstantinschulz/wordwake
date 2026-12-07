import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * Emits sw.js from src/sw.js with the list of built files filled in, so the
 * service worker can precache the app shell without a plugin dependency.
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
        .replace('__SHELL__', JSON.stringify([...shell, './manifest.webmanifest', './icons/icon-192.png', './icons/apple-touch-icon.png']));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [svelte(), serviceWorker()],
});
