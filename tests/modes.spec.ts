/**
 * The theme puzzles (Gleichstellung, Kita & Kindheit) and the chain with
 * children of 4 to 6.
 */
import { expect, test } from '@playwright/test';

test('Themenrätsel zeigen eine Umschreibung und erklären verpasste Begriffe', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Themenrätsel' })).toBeVisible();
  await page.getByRole('button', { name: /^Gleichstellung/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const hint = page.getByTestId('theme-hint');
  await expect(hint).not.toBeEmpty();
  const description = await hint.textContent();

  await page.getByRole('button', { name: 'Weiß nicht' }).click();
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  // After the round, each word not guessed comes with its description.
  const glossary = page.getByTestId('glossary');
  await expect(glossary).toContainText(description!);
});

test('Die Wortkette für Kinder läuft ohne Zeit und nimmt ausgedachte Wörter', async ({ page }) => {
  await page.goto('./?start=Sonne');
  await expect(page.getByRole('heading', { name: 'Gemeinsam mit Kindern' })).toBeVisible();
  await page.getByRole('button', { name: /^Wortkette für Kinder/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('time')).toHaveCount(0);
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Sonne…', { timeout: 15_000 });

  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  // The first word: the animal in the status row grows, with a cheer.
  await expect(page.getByTestId('prompt')).toHaveText('🌱');
  await input.fill('Sonnenblume');
  await input.press('Enter');
  await expect(page.getByTestId('feedback')).toContainText('Wortküken');
  await expect(page.getByTestId('prompt')).toHaveText('🐣');
  await input.fill('Blumenpinguin');
  await input.press('Enter');
  await expect(page.getByTestId('feedback')).toContainText('ausgedacht');
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Pinguin…');

  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await expect(page.getByText(/Wortkette für Kinder · ab Sonne$/)).toBeVisible();
  // A reward for the effort: the animal, stars for the words, praise for the made-up one.
  const reward = page.getByTestId('reward');
  await expect(reward).toContainText('🐣');
  await expect(reward).toContainText('⭐⭐');
  await expect(reward).toContainText('selbst ausgedacht');
});

test('Rollenwörter in der Zungenspitze sagen „sie“ oder „er“, auch nach der Runde', async ({ page }) => {
  // Always the role words (Pilotin, Erzieher …), which come up now and then.
  await page.addInitScript(() => {
    Math.random = () => 0.01;
  });
  await page.goto('./');
  await page.getByRole('button', { name: /^Zungenspitze/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const hint = page.getByTestId('theme-hint');
  await expect(hint).toHaveText(/^(Sie|Er) /);
  const description = await hint.textContent();

  await page.getByRole('button', { name: 'Weiß nicht' }).click();
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await expect(page.getByTestId('glossary')).toContainText(description!);
});
