/**
 * The phone's back button (here: the browser's) goes back through the app's
 * screens, as the "‹ Zurück" buttons do, and closes an open word sheet first.
 */
import { expect, test } from '@playwright/test';

test('Zurück führt von Datenschutz zur Startseite', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Datenschutz' }).click();
  await expect(page.getByRole('heading', { name: 'Datenschutz' })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('daily')).toBeVisible();
});

test('Zurück geht Seite für Seite zurück, vorwärts öffnet nichts Altes', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await page.getByRole('button', { name: /Was steckt dahinter\?/ }).click();
  await expect(page.getByRole('heading', { name: 'Was steckt dahinter?' })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Über Wordwake' })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('daily')).toBeVisible();

  // Forward has no screen to return to: the app stays on the start.
  await page.goForward();
  await expect(page.getByTestId('daily')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Über Wordwake' })).toHaveCount(0);

  // The app's own back button and the browser's agree.
  await page.getByRole('button', { name: 'Datenschutz' }).click();
  await page.getByRole('button', { name: '‹ Zurück' }).click();
  await expect(page.getByTestId('daily')).toBeVisible();
  await page.getByRole('button', { name: 'Datenschutz' }).click();
  await page.goBack();
  await expect(page.getByTestId('daily')).toBeVisible();
});

test('Zurück vor dem Start geht ohne Frage; vom Ergebnis geht es zur Startseite, nicht in die Runde', async ({ page }) => {
  await page.goto('./?start=Haus');
  // Not started yet: nothing to lose, no question.
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await expect(page.getByRole('button', { name: 'Los geht’s' })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('daily')).toBeVisible();

  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  const chips = page.getByTestId('continuations').locator('button.chip');
  await expect(chips.first()).toBeVisible();

  // An open word sheet closes first; the result stays.
  await chips.first().click();
  const sheet = page.locator('dialog.sheet');
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('continuations')).toBeVisible();

  // Closed by its own button, the sheet leaves no extra step behind.
  await chips.first().click();
  await sheet.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(sheet).toHaveCount(0);
  await page.goBack();
  await expect(page.getByTestId('daily')).toBeVisible();
});

test('Ein gesperrtes Wort lässt keinen Zurück-Schritt übrig, auch wenn es gleich weitergeht', async ({ page }) => {
  await page.goto('./?start=Haus');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');
  await page.getByRole('button', { name: 'Runde beenden' }).click();

  // Blocking takes the sheet away without closing it; straight on to the start.
  await page.getByTestId('continuations').locator('button.chip').first().click();
  await page.getByRole('button', { name: 'Soll ab jetzt nicht mehr gelten' }).click();
  await page.getByRole('button', { name: 'Spielauswahl' }).click();
  await expect(page.getByTestId('daily')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('daily')).toBeVisible();

  // The history is in step again: a page opened now goes back to the start.
  await page.getByRole('button', { name: 'Datenschutz' }).click();
  await page.goBack();
  await expect(page.getByTestId('daily')).toBeVisible();
  expect(await page.evaluate(() => history.state)).toEqual({ wordwake: 0 });
});

test('Zurück mitten in der Runde fragt nach, und die Zeit steht derweil', async ({ page }) => {
  await page.goto('./?start=Haus');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const link = page.getByTestId('hint').locator('strong');
  await expect(link).toHaveText('Haus…');
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill('Haustür');
  await input.press('Enter');
  await expect(link).toHaveText('Tür…');

  const ask = page.getByTestId('ask-leave');
  const time = page.getByTestId('time').locator('strong');
  await page.goBack();
  await expect(ask).toBeVisible();
  await expect(ask).toContainText(/auch nicht deine \d+ Punkte/);
  const held = await time.textContent();
  await page.waitForTimeout(1500);
  expect(await time.textContent()).toBe(held);

  // "Weiterspielen": the round goes on where it was, and the time runs again.
  await ask.getByRole('button', { name: 'Weiterspielen' }).click();
  await expect(ask).toBeHidden();
  await expect(link).toHaveText('Tür…');
  await expect(time).not.toHaveText(held!, { timeout: 3000 });

  // Back again while asked: that is "Weiterspielen" too, not leaving.
  await page.goBack();
  await expect(ask).toBeVisible();
  await page.goBack();
  await expect(ask).toBeHidden();
  await expect(link).toHaveText('Tür…');

  // Only the button leaves, and nothing is left behind in the history.
  await page.goBack();
  await ask.getByRole('button', { name: 'Runde abbrechen' }).click();
  await expect(page.getByTestId('daily')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('daily')).toBeVisible();
  expect(await page.evaluate(() => history.state)).toEqual({ wordwake: 0 });
  await page.goForward();
  await expect(page.getByTestId('daily')).toBeVisible();
});

test('✕ und „Runde beenden“ fragen nicht nach', async ({ page }) => {
  await page.goto('./?start=Haus');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');
  await page.getByRole('button', { name: 'Runde abbrechen' }).click();
  await expect(page.getByTestId('daily')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => history.state)).toEqual({ wordwake: 0 });

  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await expect(page.getByTestId('continuations')).toBeVisible();
  await expect(page.getByTestId('ask-leave')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByTestId('daily')).toBeVisible();
});

test('Eine per Zurück abgebrochene Runde kommt später nicht als Ergebnis wieder', async ({ page }) => {
  // A fake clock: the rest of the round can pass in an instant.
  await page.clock.install();
  await page.goto('./?start=Haus');
  await page.getByRole('button', { name: /^Wortkette(?! für)/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');
  // The time starts once the start word is painted (two animation frames).
  await page.clock.runFor(1000);
  await expect(page.getByRole('button', { name: 'Runde beenden' })).toBeVisible();
  // From here the clock runs as usual (clicks wait for animation frames).
  await page.clock.resume();

  // Back gestures in quick succession (a tenth of a second apart) never leave the round by themselves.
  const ask = page.getByTestId('ask-leave');
  for (let i = 0; i < 5; i++) {
    await page.goBack();
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(300);
  await expect(page.getByTestId('hint').locator('strong')).toHaveText('Haus…');
  if (!(await ask.isVisible())) await page.goBack();
  await ask.getByRole('button', { name: 'Runde abbrechen' }).click();
  await expect(page.getByTestId('daily')).toBeVisible();

  // Long after the round would have ended: still on the start, and no round saved.
  await page.clock.fastForward(10 * 60_000);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('daily')).toBeVisible();
  await expect(page.getByTestId('continuations')).toHaveCount(0);
  const rounds = await page.evaluate(() => JSON.parse(localStorage.getItem('wordwake:v1') ?? '{}').rounds?.length ?? 0);
  expect(rounds).toBe(0);
});
