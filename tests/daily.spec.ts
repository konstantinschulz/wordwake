/**
 * Das Tagesrätsel: the same word for everyone on a given day, played without
 * time, kept across reloads, shared without giving the word away.
 */
import { expect, test } from '@playwright/test';
import { dailyWord } from '../src/lib/daily';

test.use({ timezoneId: 'Europe/Berlin' });

test('Das Tagesrätsel: aufdecken, erraten, teilen – und es bleibt gelöst', async ({ page }) => {
  // 20 December 2026: puzzle no. 6.
  await page.clock.install({ time: new Date('2026-12-20T10:00:00+01:00') });
  await page.addInitScript(() => {
    (window as unknown as { shared: string[] }).shared = [];
    navigator.share = async (data?: ShareData) => {
      (window as unknown as { shared: string[] }).shared.push(data?.text ?? '');
    };
  });
  const word = dailyWord('2026-12-20');
  await page.goto('./');

  const card = page.getByTestId('daily');
  await expect(card).toContainText('Nr.6');
  await expect(card).toContainText('Neu');
  await card.click();
  await expect(page.getByRole('heading', { name: 'Tagesrätsel Nr. 6' })).toBeVisible();
  const open = page.getByTestId('daily-tiles').locator('.tile.open');
  await expect(open).toHaveCount(1);

  // A word of the wrong length costs nothing.
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill('Xy');
  await input.press('Enter');
  await expect(page.getByRole('status')).toContainText(`${word.length} Buchstaben`);
  await expect(open).toHaveCount(1);

  await page.getByRole('button', { name: 'Buchstabe aufdecken' }).click();
  await expect(open).toHaveCount(2);

  await input.fill(word.toLowerCase());
  await input.press('Enter');
  const result = page.getByTestId('daily-result');
  await expect(result).toContainText('Erraten!');
  await expect(result).toContainText(`Mit 2 von ${word.length} Buchstaben`);
  await expect(open).toHaveCount(word.length);

  await result.getByRole('button', { name: 'Ergebnis teilen' }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared: string[] }).shared);
  expect(shared).toHaveLength(1);
  expect(shared[0]).toContain('Tagesrätsel Nr. 6');
  expect(shared[0].toLowerCase()).not.toContain(word.toLowerCase());

  // Solved stays solved: after a reload, and on the start screen.
  await page.reload();
  await expect(page.getByTestId('daily')).toContainText(`Erraten mit 2 von ${word.length} Buchstaben`);
  await page.getByTestId('daily').click();
  await expect(page.getByTestId('daily-result')).toContainText('Erraten!');
  await expect(page.getByRole('textbox', { name: 'Wort eingeben' })).toHaveCount(0);
});

test('Am nächsten Tag gibt es ein neues Rätsel', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-20T23:59:00+01:00') });
  await page.goto('./');
  await page.getByTestId('daily').click();
  await page.getByRole('button', { name: 'Auflösen' }).click();
  await expect(page.getByTestId('daily-result')).toContainText(`Gesucht war ${dailyWord('2026-12-20')}`);
  await expect(page.getByTestId('daily-result')).toContainText('in 1 Min.');

  await page.clock.setFixedTime(new Date('2026-12-21T08:00:00+01:00'));
  await page.reload();
  await expect(page.getByTestId('daily')).toContainText('Nr.7');
  await expect(page.getByTestId('daily')).toContainText('Neu');
});
