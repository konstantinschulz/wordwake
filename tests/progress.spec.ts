/**
 * Progress beyond a round (wake level, badges) and the one gentle reminder
 * after a break, which the service worker shows when the browser wakes it.
 */
import { expect, test, type Page } from '@playwright/test';

test('Nach der ersten Runde gibt es ein Abzeichen, der Fortschritt steht auf dem Start', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('progress')).toHaveCount(0);
  await page.getByRole('button', { name: /^Zungenspitze/ }).click();
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await page.getByRole('button', { name: 'Runde beenden' }).click();

  const gains = page.getByTestId('gains');
  await expect(gains).toContainText('Neues Abzeichen: Aufgewacht');

  await page.getByRole('button', { name: 'Spielauswahl' }).click();
  const progress = page.getByTestId('progress');
  await expect(progress).toContainText('Tiefschlaf');
  await expect(progress).toContainText('1 / 22 Abzeichen');
  await progress.click();
  await expect(page.getByText('1 von 22 gesammelt.')).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Aufgewacht', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Nachteule (noch offen)' })).toBeVisible();
});

/** Wakes the service worker as the browser would now and then: a periodic sync. */
async function periodicSync(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const registered = new Promise<string>((resolve) =>
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      if (registrations[0]) resolve(registrations[0].registrationId);
    }),
  );
  await cdp.send('ServiceWorker.enable');
  const registrationId = await registered;
  await cdp.send('ServiceWorker.dispatchPeriodicSyncEvent', {
    origin: new URL(page.url()).origin,
    registrationId,
    tag: 'wordwake-reminder',
  });
}

const shown = (page: Page) =>
  page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return (await reg.getNotifications()).map((n) => `${n.title}: ${n.body}`);
  });

test('Nach einer Spielpause erinnert Wordwake einmal, mit einem Witz', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  const sixDaysAgo = new Date(Date.now() - 6 * 86_400_000).toISOString();
  await page.addInitScript((date) => {
    if (localStorage.getItem('wordwake:v1')) return;
    const round = { id: 'r1', date, mode: 'letter', prompt: 'h', seconds: 30, words: [], rejected: [] };
    const state = { version: 1, settings: { seconds: 30, reminders: true }, rounds: [round] };
    localStorage.setItem('wordwake:v1', JSON.stringify(state));
  }, sixDaysAgo);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The app has told the service worker about the last round.
  await expect
    .poll(() => page.evaluate(async () => (await caches.open('wordwake-meta')).match('./__reminder.json').then((r) => r?.json())))
    .toMatchObject({ enabled: true, lastPlayed: sixDaysAgo });

  await periodicSync(page);
  await expect.poll(() => shown(page)).toHaveLength(1);
  const [text] = await shown(page);
  expect(text).not.toMatch(/vermiss|traurig|schade/i);

  // Once per break: closed, it does not come back on the next wake-up.
  await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach((n) => n.close()));
  await periodicSync(page);
  await page.waitForTimeout(500);
  expect(await shown(page)).toHaveLength(0);
});

test('Ohne eingeschaltete Erinnerung meldet sich Wordwake nie', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  const longAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  await page.addInitScript((date) => {
    const round = { id: 'r1', date, mode: 'letter', prompt: 'h', seconds: 30, words: [], rejected: [] };
    localStorage.setItem('wordwake:v1', JSON.stringify({ version: 1, settings: { seconds: 30 }, rounds: [round] }));
  }, longAgo);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(async () => (await caches.open('wordwake-meta')).match('./__reminder.json').then((r) => r?.json())))
    .toMatchObject({ enabled: false });
  await periodicSync(page);
  await page.waitForTimeout(500);
  expect(await shown(page)).toHaveLength(0);
});
