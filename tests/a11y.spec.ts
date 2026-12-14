/**
 * Accessibility: every screen, at night and by day, checked with axe-core
 * against WCAG 2.1 A and AA (contrast, names of buttons and fields, structure).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SEEDED = () => {
  if (localStorage.getItem('wordwake:v1')) return;
  const round = {
    id: 'r1',
    date: new Date().toISOString(),
    mode: 'tongue',
    prompt: '',
    seconds: 60,
    words: [{ word: 'Lappalie', points: 3, source: 'word', tier: 3 }],
    rejected: [],
    missed: ['Ampel'],
  };
  const review = { 'tongue:ampel': { word: 'Ampel', mode: 'tongue', step: 1, due: '2099-01-01' } };
  localStorage.setItem('wordwake:v1', JSON.stringify({ version: 1, settings: { seconds: 60 }, rounds: [round], review }));
};

async function check(page: Page, name: string) {
  // Let animations end: axe measures colours as they are on screen.
  await page.waitForTimeout(450);
  // The "+3" rising from the score fades out over 0.9 s (axe would measure it half
  // transparent). It is decoration: the score next to it says the same, for screen readers too.
  await expect(page.locator('.gain')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const found = violations.map((v) => `${name}: ${v.id} – ${v.help}\n    ${v.nodes.map((n) => n.target.join(' ')).join('\n    ')}`);
  expect(found, found.join('\n')).toEqual([]);
}

for (const scheme of ['dark', 'light'] as const) {
  test.describe(scheme === 'dark' ? 'Nacht' : 'Tag', () => {
    test.use({ colorScheme: scheme });

    test('Start, Fortschritt, Info, Forschung, Datenschutz', async ({ page }) => {
      await page.goto('./');
      await check(page, 'Start (neu)');
      await page.addInitScript(SEEDED);
      await page.reload();
      await check(page, 'Start');
      await page.getByTestId('progress').click();
      await check(page, 'Fortschritt');
      await page.getByRole('button', { name: '‹ Zurück' }).click();
      await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
      await check(page, 'Verlauf, Sicherung & Info');
      await page.getByRole('button', { name: '‹ Zurück' }).click();
      await page.getByRole('button', { name: 'Was steckt dahinter?' }).click();
      await check(page, 'Was steckt dahinter?');
      await page.getByRole('button', { name: '‹ Zurück' }).click();
      await page.getByRole('button', { name: 'Datenschutz' }).click();
      await check(page, 'Datenschutz');
    });

    test('Zungenspitze: Start, Runde, Ergebnis, Wort-Fenster', async ({ page }) => {
      await page.goto('./');
      await page.getByRole('button', { name: /^Zungenspitze/ }).click();
      await check(page, 'Zungenspitze bereit');
      await page.getByRole('button', { name: 'Los geht’s' }).click();
      await expect(page.getByRole('button', { name: 'Weiß nicht' })).toBeEnabled();
      await check(page, 'Zungenspitze läuft');
      await page.goBack();
      await expect(page.getByTestId('ask-leave')).toBeVisible();
      await check(page, 'Nachfrage beim Zurück');
      await page.getByRole('button', { name: 'Weiterspielen' }).click();
      await page.getByRole('button', { name: 'Weiß nicht' }).click();
      await page.getByRole('button', { name: 'Runde beenden' }).click();
      await check(page, 'Ergebnis');
      await page.locator('.glossary button, .chips button').first().click();
      await check(page, 'Wort-Fenster');
    });

    test('Wortkette für Kinder mit Gesprächsimpuls, Tagesrätsel', async ({ page }) => {
      await page.goto('./?start=Sonne');
      await page.getByRole('button', { name: /^Wortkette für Kinder/ }).click();
      await page.getByRole('button', { name: 'Los geht’s' }).click();
      await expect(page.getByTestId('hint').locator('strong')).toHaveText('Sonne…', { timeout: 15_000 });
      const input = page.getByRole('textbox', { name: 'Wort eingeben' });
      await input.fill('Sonnenblume');
      await input.press('Enter');
      await expect(page.getByTestId('talk')).toBeVisible();
      await check(page, 'Wortkette für Kinder');
      await page.goto('./');
      await page.getByTestId('daily').click();
      await check(page, 'Tagesrätsel');
    });
  });
}
