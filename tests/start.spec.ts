/**
 * The time of a round only runs once the first task is on screen: on a slow
 * connection the start word of the word chain can take seconds to load.
 */
import { expect, test } from '@playwright/test';

test('Die Zeit läuft erst, wenn das erste Wort der Wortkette zu sehen ist', async ({ page }) => {
  // Word files arrive late, as on a slow mobile connection.
  await page.route('**/words/*.json', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.goto('./');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  const time = page.getByTestId('time');
  const full = await time.textContent();
  await page.getByRole('button', { name: 'Los geht’s' }).click();

  // Waiting for the start word: the time stands still.
  await expect(page.getByTestId('loading')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(time).toHaveText(full!);

  // The start word is there; only now does the time run.
  await expect(page.getByTestId('hint').locator('strong')).toHaveText(/…$/, { timeout: 30_000 });
  await expect(page.getByTestId('loading')).toBeHidden();
  await expect(time).not.toHaveText(full!, { timeout: 3_000 });
});

test('Ein Wort, das vor dem Startwort getippt wird, bleibt stehen', async ({ page }) => {
  await page.route('**/words/*.json', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.goto('./');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill('Haustür');
  await input.press('Enter');
  await expect(page.getByTestId('loading')).toBeVisible();
  await expect(input).toHaveValue('Haustür');
});

test('Bei „Neuer Anfang“ steht die Zeit, bis das neue Wort zu sehen ist', async ({ page }) => {
  // Word files arrive late; the fixed start word Haus needs none of them.
  await page.route('**/words/*.json', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.goto('./?start=Haus');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');

  // The new start word needs the word files that are still on their way.
  await page.getByRole('button', { name: 'Neuer Anfang' }).click();
  await expect(page.getByTestId('loading')).toBeVisible();
  const time = page.getByTestId('time');
  const held = await time.textContent();
  await page.waitForTimeout(1500);
  await expect(time).toHaveText(held!);

  // The new start word is there: the time runs on from where it stood.
  await expect(page.getByTestId('hint').locator('strong')).not.toHaveText('Haus…', { timeout: 30_000 });
  await expect(page.getByTestId('loading')).toBeHidden();
  await expect(time).not.toHaveText(held!, { timeout: 3_000 });
});
