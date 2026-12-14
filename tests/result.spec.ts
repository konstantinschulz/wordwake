/**
 * After a Wortkette round, the result shows how the last link could have
 * continued, so a word the player could not think of is there for next time.
 */
import { expect, test } from '@playwright/test';

test('Wortkette zeigt am Ende Fortsetzungen für das letzte Glied', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();

  // Wait for the start word, then give up straight away. A random start word may need
  // several word files first, which on a fully loaded test machine takes a while.
  const link = page.getByTestId('hint').locator('strong');
  await expect(link).toHaveText(/\p{L}+…/u, { timeout: 15_000 });
  const open = (await link.textContent())!.replace('…', '');
  await page.getByRole('button', { name: 'Runde beenden' }).click();

  const section = page.getByTestId('continuations');
  await expect(section).toContainText(`${open}…`);
  // Start words are chosen so that several familiar nouns continue them.
  const chips = section.locator('.chip');
  await expect(chips.first()).toBeVisible();
  // Each one starts with the link (or its umlaut plural: Buch -> Bücherregal).
  const fold = (w: string) => w.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
  for (const word of await chips.allTextContents()) {
    expect(fold(word).startsWith(fold(open).slice(0, 3)), word).toBe(true);
  }
});

test('Wörter lassen sich nach der Runde sperren und melden', async ({ page }) => {
  await page.goto('./?start=Haus');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');
  await page.getByRole('button', { name: 'Runde beenden' }).click();

  // Block the first suggestion: it disappears and is listed on the data screen.
  const chips = page.getByTestId('continuations').locator('button.chip');
  const word = (await chips.first().textContent())!;
  await chips.first().click();
  await page.getByRole('button', { name: 'Soll ab jetzt nicht mehr gelten' }).click();
  await expect(page.getByTestId('continuations')).not.toContainText(word);

  // Report another one: it is noted for sending.
  await chips.first().click();
  await page.getByRole('button', { name: 'Melden …' }).click();
  await page.getByRole('button', { name: 'Kein echtes Wort' }).click();
  await page.getByRole('button', { name: 'Vormerken' }).click();
  await expect(page.getByRole('status')).toContainText('1 Meldung vorgemerkt');

  await page.getByRole('button', { name: 'Spielauswahl' }).click();
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  const blockedSection = page.locator('section', { has: page.getByRole('heading', { name: 'Gesperrte Wörter' }) });
  await expect(blockedSection).toContainText(word);
  const reportsSection = page.locator('section', { has: page.getByRole('heading', { name: 'Meldungen' }) });
  await expect(reportsSection).toContainText('Kein echtes Wort');
});

test('Wortkette bietet in einer Sackgasse den Weg zurück an', async ({ page }) => {
  await page.goto('./?start=Feuer');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const link = page.getByTestId('hint').locator('strong');
  await expect(link).toHaveText('Feuer…');

  // Feuerlöscher leads to "Löscher", which nothing familiar continues.
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill('Feuerlöscher');
  await input.press('Enter');
  await expect(link).toHaveText('Löscher…');
  await expect(page.getByTestId('feedback')).toContainText('fällt auch uns nichts ein');

  await page.getByTestId('back').click();
  await expect(link).toHaveText('Feuer…');
  await expect(page.getByTestId('feedback')).toContainText('ohne Punktabzug');
  await expect(page.getByTestId('score')).toContainText(/[1-9]/); // the points stay
  await expect(input).toBeFocused(); // the keyboard stays open

  await input.fill('Feuerwehr');
  await input.press('Enter');
  await expect(link).toHaveText('Wehr…');
  await expect(page.getByTestId('back')).toHaveCount(0);
});

test('zeigt die App-Version an', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await expect(page.getByTestId('version')).toHaveText(/^Version \d{4}\.\d{1,2}\.\d+/);
});
