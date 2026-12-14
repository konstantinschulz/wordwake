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

test('Die Wortkette für Kinder gibt Erwachsenen Gesprächsimpulse, abschaltbar', async ({ page }) => {
  await page.goto('./?start=Sonne');
  await page.getByRole('button', { name: /^Wortkette für Kinder/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Sonne…', { timeout: 15_000 });
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill('Sonnenblume');
  await input.press('Enter');
  await expect(page.getByTestId('talk')).toContainText('Sonnenblume');

  // Switched off before the next round: no prompts, and that is remembered.
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await page.getByRole('button', { name: 'Spielauswahl' }).click();
  await page.getByRole('button', { name: /^Wortkette für Kinder/ }).click();
  await page.getByRole('checkbox', { name: /Gesprächsimpulse/ }).uncheck();
  await page.reload();
  await page.getByRole('button', { name: /^Wortkette für Kinder/ }).click();
  await expect(page.getByRole('checkbox', { name: /Gesprächsimpulse/ })).not.toBeChecked();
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

test('Verpasste Rätselwörter kommen Tage später wieder und wachen auf', async ({ page }) => {
  // "Ampel" was missed and is due again.
  await page.addInitScript(() => {
    if (localStorage.getItem('wordwake:v1')) return;
    const review = { 'tongue:ampel': { word: 'Ampel', mode: 'tongue', step: 0, due: '2026-01-01' } };
    const round = {
      id: 'earlier',
      date: '2026-01-01T10:00:00Z',
      mode: 'tongue',
      prompt: '',
      seconds: 60,
      words: [],
      rejected: [],
      missed: ['Ampel'],
    };
    localStorage.setItem('wordwake:v1', JSON.stringify({ version: 1, settings: { seconds: 60 }, rounds: [round], review }));
  });
  await page.goto('./');
  await page.getByTestId('progress').click();
  await expect(page.getByTestId('waking')).toContainText('Ampel');
  await expect(page.getByTestId('waking')).toContainText('heute wieder');
  await page.getByRole('button', { name: '‹ Zurück' }).click();

  await page.getByRole('button', { name: /^Zungenspitze/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  // First a new word, then the old one, marked as a reunion.
  await expect(page.getByTestId('review-tag')).toHaveCount(0);
  await page.getByRole('button', { name: 'Weiß nicht' }).click();
  await expect(page.getByTestId('review-tag')).toBeVisible();
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill('Ampel');
  await input.press('Enter');
  await expect(page.getByTestId('feedback')).toContainText('Ampel');
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  // The word given up comes back tomorrow.
  await expect(page.getByTestId('comes-back')).toBeVisible();

  await page.getByRole('button', { name: 'Spielauswahl' }).click();
  await page.getByTestId('progress').click();
  await expect(page.getByTestId('waking').locator('li', { hasText: 'Ampel' })).toContainText('in 3 Tagen wieder');
  await expect(page.getByTestId('waking').locator('li', { hasText: 'Ampel' }).locator('.dot.done')).toHaveCount(1);
});

test('Seltene Wörter bekommen nach der Runde eine kurze Bedeutung', async ({ page }) => {
  // Two rare words come back as puzzles (every second one): one is guessed, one not.
  await page.addInitScript(() => {
    if (localStorage.getItem('wordwake:v1')) return;
    const due = (word: string) => ({ word, mode: 'tongue', step: 0, due: '2026-01-01' });
    const review = { 'tongue:amyloidose': due('Amyloidose'), 'tongue:lappalie': due('Lappalie') };
    localStorage.setItem('wordwake:v1', JSON.stringify({ version: 1, settings: { seconds: 60 }, rounds: [], review }));
  });
  await page.goto('./');
  await page.getByRole('button', { name: /^Zungenspitze/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  const giveUp = page.getByRole('button', { name: 'Weiß nicht' });
  await giveUp.click();
  await expect(page.getByTestId('review-tag')).toBeVisible();
  await input.fill('Amyloidose');
  await input.press('Enter');
  await expect(page.getByTestId('feedback')).toContainText('Amyloidose');
  await giveUp.click();
  await expect(page.getByTestId('review-tag')).toBeVisible();
  await giveUp.click();
  await page.getByRole('button', { name: 'Runde beenden' }).click();

  // Guessed: under "Kurz erklärt". Missed: with its meaning in "Wieder wach?".
  await expect(page.getByTestId('meanings')).toContainText('Amyloidose');
  await expect(page.getByTestId('meanings')).toContainText('Ablagerung');
  await expect(page.getByTestId('glossary')).toContainText('Lappalie');
  await expect(page.getByTestId('glossary')).toContainText('Kleinigkeit');
  // And in the sheet of a tapped word.
  await page.getByRole('button', { name: /^Amyloidose/ }).first().click();
  await expect(page.getByTestId('sheet-meaning')).toContainText('Ablagerung');
});
