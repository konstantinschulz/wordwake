import { mount } from 'svelte';
import App from './App.svelte';
import { warmCache } from './lib/dictionary';
import './app.css';

const app = mount(App, { target: document.getElementById('app')! });

// Expose the visible area (without the on-screen keyboard) as CSS variables,
// so the game screen can stay inside it. See Game.svelte.
const viewport = window.visualViewport;
if (viewport) {
  const root = document.documentElement.style;
  const sync = () => {
    root.setProperty('--vv-height', `${viewport.height}px`);
    root.setProperty('--vv-top', `${viewport.offsetTop}px`);
  };
  viewport.addEventListener('resize', sync);
  viewport.addEventListener('scroll', sync);
  sync();
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(() => {
    // Once the app works, fetch all word lists so later rounds work offline.
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 3000));
    idle(() => void warmCache());
  });
}

export default app;
