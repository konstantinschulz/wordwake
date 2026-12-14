/**
 * The time of a round only runs once the first task is on screen: on a slow
 * connection the start word of the word chain can take seconds to load.
 */
import { expect, test } from '@playwright/test';

// The delayed word files below are set with page.route, which does not see
// requests a service worker answers: without one, every file takes the slow road.
test.use({ serviceWorkers: 'block' });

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

test('Die Zeit pro Runde wird vor dem Start gewählt und bleibt für das nächste Mal', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Anfangsbuchstabe/ }).click();
  const time = page.getByTestId('time');
  await expect(time).toHaveText(/^30\s*s$/);
  await page.getByRole('button', { name: '90 s' }).click();
  await expect(page.getByRole('button', { name: '90 s' })).toHaveAttribute('aria-pressed', 'true');
  await expect(time).toHaveText(/^90\s*s$/);

  // Once the round runs, the choice is gone and the time counts down from 90.
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByRole('button', { name: '90 s' })).toBeHidden();
  await expect(time).toHaveText(/^(89|90)\s*s$/);
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await expect(page.getByText(/· 90 s$/)).toBeVisible();

  // The next round starts with the same length.
  await page.getByRole('button', { name: 'Nochmal' }).click();
  await expect(time).toHaveText(/^90\s*s$/);
});

test('Der Himmel wird mit dem Wachheitsgrad heller', async ({ page }) => {
  const level = () => page.evaluate(() => Number(document.documentElement.style.getPropertyValue('--level')));
  await page.goto('./');
  await expect.poll(level).toBe(0);
  // 1000 different words: "Munter", well along the way.
  await page.evaluate(() => {
    const words = Array.from({ length: 1000 }, (_, i) => ({ word: `Wort${i}`, points: 1, source: 'dictionary' }));
    const round = { id: 'r1', date: new Date().toISOString(), mode: 'letter', prompt: 'w', seconds: 30, words, rejected: [] };
    localStorage.setItem('wordwake:v1', JSON.stringify({ version: 1, settings: { seconds: 30 }, rounds: [round] }));
  });
  await page.reload();
  await expect.poll(level).toBeGreaterThan(0.6);
});

test('Beim ersten Besuch zeigt der Start, womit man anfangen kann', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('welcome')).toContainText('Tagesrätsel');
  await expect(page.getByRole('button', { name: /^Zungenspitze/ })).toContainText('Tipp');
  // After the first round the hint is gone.
  await page.getByRole('button', { name: /^Zungenspitze/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await page.getByRole('button', { name: 'Spielauswahl' }).click();
  await expect(page.getByTestId('welcome')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Zungenspitze/ })).not.toContainText('Tipp');
});
