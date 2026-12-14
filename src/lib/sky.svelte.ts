// The sky behind every screen dawns with the player (see DESIGN.md): it gets
// lighter with the wake level, and a little more with every word in a round.
// Two numbers between 0 and 1 on <html>, which app.css turns into colours.

import { WAKE_LEVELS, type Wakefulness } from './progress';

const root = () => document.documentElement.style;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** How far along the wake levels: 0 deep sleep, 1 wide awake. */
export function skyLevel(wake: Wakefulness): number {
  const index = WAKE_LEVELS.indexOf(wake.level);
  return clamp((index + (wake.next ? wake.progress : 0)) / (WAKE_LEVELS.length - 1));
}

/** Extra light for the points of the current round: quick at first, then slower. */
export const skyBoost = (points: number) => clamp(1 - Math.exp(-points / 40));

/** The round's light, set by the game and its result; App.svelte applies it. */
export const sky = $state({ boost: 0 });

export function setSky(level: number, boost: number): void {
  root().setProperty('--level', clamp(level).toFixed(3));
  root().setProperty('--boost', clamp(boost).toFixed(3));
}
