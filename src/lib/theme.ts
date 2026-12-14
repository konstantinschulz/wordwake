// Night or day: the player's choice, or the device's (see DESIGN.md).
// index.html applies it before the first paint, so the page never flashes
// in the wrong colours; this keeps it in step afterwards.

export type ThemeChoice = 'auto' | 'light' | 'dark';

export const THEME_CHOICES: { id: ThemeChoice; label: string }[] = [
  { id: 'auto', label: 'Wie das Gerät' },
  { id: 'light', label: 'Tag' },
  { id: 'dark', label: 'Nacht' },
];

/** Colour of the browser's and phone's bars around the app, per theme. */
const BAR = { light: '#d9dfec', dark: '#1f2a52' };

const prefersLight = () => window.matchMedia('(prefers-color-scheme: light)');

export function resolveTheme(choice: ThemeChoice): 'light' | 'dark' {
  if (choice !== 'auto') return choice;
  return prefersLight().matches ? 'light' : 'dark';
}

/** Applies the choice, and follows the device while it is "auto". Returns a function to stop following. */
export function applyTheme(choice: ThemeChoice): () => void {
  const set = () => {
    const theme = resolveTheme(choice);
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme]);
  };
  set();
  if (choice !== 'auto') return () => undefined;
  const media = prefersLight();
  media.addEventListener('change', set);
  return () => media.removeEventListener('change', set);
}
