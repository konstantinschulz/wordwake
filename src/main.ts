import { mount } from 'svelte';
import App from './App.svelte';
import { warmCache } from './lib/dictionary';
import './app.css';

const app = mount(App, { target: document.getElementById('app')! });

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(() => {
    // Once the app works, fetch all word lists so later rounds work offline.
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 3000));
    idle(() => void warmCache());
  });
}

export default app;
