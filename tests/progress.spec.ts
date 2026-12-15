/**
 * Progress beyond a round (wake level, badges) and the one gentle reminder
 * after a break, which the service worker shows when the browser wakes it.
 */
import { expect, test, type Page } from '@playwright/test';
import { loadEnv } from 'vite';

/** Whether the build has the optional push server: the same variables Vite reads (.env files, CI). */
const env = loadEnv('production', process.cwd(), 'VITE_');
const PUSH_CONFIGURED = !!(env.VITE_PUSH_URL && env.VITE_VAPID_PUBLIC_KEY);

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

/** The service worker's registration, for sending it events through the DevTools protocol. */
async function serviceWorker(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const registered = new Promise<string>((resolve) =>
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      if (registrations[0]) resolve(registrations[0].registrationId);
    }),
  );
  await cdp.send('ServiceWorker.enable');
  return { cdp, registrationId: await registered };
}

/** Wakes the service worker as the browser would now and then: a periodic sync. */
async function periodicSync(page: Page) {
  const { cdp, registrationId } = await serviceWorker(page);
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
  // Generous timeouts: the service worker is also busy caching the word files.
  await expect
    .poll(() => page.evaluate(async () => (await caches.open('wordwake-meta')).match('./__reminder.json').then((r) => r?.json())), {
      timeout: 15_000,
    })
    .toMatchObject({ enabled: true, lastPlayed: sixDaysAgo });

  // Under load the event sometimes does not arrive: wake it again until it has
  // (that it reminds only once per break is checked below).
  await expect
    .poll(
      async () => {
        if ((await shown(page)).length === 0) await periodicSync(page);
        return shown(page);
      },
      { timeout: 15_000 },
    )
    .toHaveLength(1);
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

test('Eine Push-Nachricht vom Erinnerungsdienst (ohne Inhalt) zeigt einen Witz', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The push server decides when; the service worker only picks the joke.
  const { cdp, registrationId } = await serviceWorker(page);
  const push = () => cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(page.url()).origin, registrationId, data: '' });
  // On a busy test machine a push can get lost before the worker is up: send it again
  // (same tag: a second one replaces the first, it does not add to it).
  await expect
    .poll(
      async () => {
        if ((await shown(page)).length === 0) await push();
        return shown(page);
      },
      { timeout: 15_000 },
    )
    .toHaveLength(1);
  const [text] = await shown(page);
  expect(text).not.toMatch(/vermiss|traurig|schade/i);
});

test('Den Hinweis auf den Erinnerungsdienst gibt es genau dann, wenn der Build ihn hat', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await expect(page.getByRole('heading', { name: 'Erinnerung' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Erinnerung einschalten' })).toBeVisible();
  if (PUSH_CONFIGURED) {
    await expect(page.getByTestId('push-privacy')).toContainText('nur die Push-Adresse');
  } else {
    await expect(page.getByTestId('push-privacy')).toHaveCount(0);
  }
});

test('Klappt das Einschalten nicht, ist die Meldung nicht grün wie ein Erfolg', async ({ page }) => {
  // No permission for notifications: the browser says no.
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await page.getByRole('button', { name: 'Erinnerung einschalten' }).click();
  const status = page.getByRole('status').filter({ hasText: 'Ohne Erlaubnis' });
  await expect(status).toHaveClass(/\bwarn\b/);
  const color = await status.evaluate((el) => getComputedStyle(el).color);
  const ok = await page.evaluate(() => {
    const probe = document.createElement('p');
    probe.className = 'notice good';
    document.body.append(probe);
    return getComputedStyle(probe).color;
  });
  expect(color).not.toBe(ok);
  await expect(page.getByRole('button', { name: 'Erinnerung einschalten' })).toBeVisible();
});

test('Tag und Nacht: folgt dem Gerät, bis man selbst wählt', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'light' });
  const page = await context.newPage();
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  await page.goto('./');
  expect(await theme()).toBe('light');
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await expect(page.getByRole('button', { name: 'Wie das Gerät' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Nacht' }).click();
  expect(await theme()).toBe('dark');
  // Before the app has even started, the page is already in the chosen colours.
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.reload();
  expect(await theme()).toBe('dark');
  await context.close();
});

test('„Was steckt dahinter?“ erklärt die Forschung, nennt Grenzen und Quellen', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Was steckt dahinter?' }).click();
  await expect(page.getByRole('heading', { name: 'Was steckt dahinter?' })).toBeVisible();
  await expect(page.getByTestId('about-limits')).toContainText('kaum Belege');
  await expect(page.getByTestId('about-review')).toContainText('1, 3 und 7 Tage');
  await expect(page.getByTestId('about-meaning')).toContainText('Craik');
  await expect(page.getByTestId('about-difficulty')).toContainText('Faustregel');
  await expect(page.getByRole('link', { name: 'PubMed' }).first()).toHaveAttribute('href', /pubmed/);
  await page.getByRole('button', { name: '‹ Zurück' }).click();
  await expect(page.getByTestId('daily')).toBeVisible();

  // From the info page, back leads there again.
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await page.getByRole('button', { name: /Was steckt dahinter\?/ }).click();
  await page.getByRole('button', { name: '‹ Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Über Wordwake' })).toBeVisible();
});

test('Schlägt das Speichern fehl, bittet die App um eine Sicherung', async ({ page }) => {
  // Storage full: every write is refused.
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.goto('./');
  await expect(page.getByTestId('save-failed')).toHaveCount(0);
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await expect(page.getByTestId('storage-size')).toContainText('von etwa 5 MB');
  await page.getByRole('button', { name: 'Tag', exact: true }).click();
  await expect(page.getByTestId('save-failed')).toBeVisible();
});

test('Datenschutz sagt, was wohin geht – Erinnerungsdienst und Impressum nur, wenn eingerichtet', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Datenschutz' }).click();
  await expect(page.getByRole('heading', { name: 'Datenschutz' })).toBeVisible();
  await expect(page.getByText(/kein Tracking/)).toBeVisible();
  await expect(page.getByRole('link', { name: /GitHub/ })).toHaveAttribute('href', /docs\.github\.com/);
  await expect(page.getByTestId('privacy-push')).toHaveCount(PUSH_CONFIGURED ? 1 : 0);
  await expect(page.getByTestId('imprint')).toHaveCount(env.VITE_IMPRINT?.trim() ? 1 : 0);
  await page.getByRole('button', { name: '‹ Zurück' }).click();
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await page.getByRole('button', { name: /Datenschutz & Impressum/ }).click();
  await page.getByRole('button', { name: '‹ Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Über Wordwake' })).toBeVisible();
});

test('Runden, die diese Version nicht lesen kann, legt sie beiseite, statt abzustürzen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('wordwake:v1')) return;
    const date = new Date().toISOString();
    const rounds = [
      { id: 'ok', date, mode: 'letter', prompt: 'h', seconds: 30, words: [{ word: 'Haus', points: 1 }], rejected: [] },
      // From another version of the app: a game this one does not know.
      { id: 'future', date, mode: 'zukunft', prompt: '', seconds: 60, words: [], rejected: [] },
      // Damaged: no words.
      { id: 'broken', date, mode: 'tongue', prompt: '', seconds: 60 },
    ];
    localStorage.setItem('wordwake:v1', JSON.stringify({ version: 1, settings: { seconds: 30 }, rounds }));
  });
  await page.goto('./');
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await expect(page.getByRole('heading', { name: 'Verlauf' })).toBeVisible();
  await expect(page.locator('.history li')).toHaveCount(1);
  await expect(page.getByTestId('unread-rounds')).toContainText('2 Runden aus einer anderen Version');

  // Saving again (here: the colours) keeps them.
  await page.getByRole('button', { name: 'Tag', exact: true }).click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('wordwake:v1')!));
  expect(stored.rounds.map((r: { id: string }) => r.id)).toEqual(['ok']);
  expect(stored.unreadRounds.map((u: { version: number; round: { id: string } }) => [u.version, u.round.id])).toEqual([
    [1, 'future'],
    [1, 'broken'],
  ]);
  expect(errors).toEqual([]);
});

test('Daten einer neueren Version zeigt sie an, überschreibt sie aber nicht', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const newer = JSON.stringify({
    version: 99,
    settings: { seconds: 60, sound: 'leise' },
    rounds: [
      { id: 'ok', date: new Date().toISOString(), mode: 'letter', prompt: 'h', seconds: 60, words: [{ word: 'Haus', points: 1 }] },
    ],
    later: { something: true },
  });
  await page.addInitScript((value) => {
    if (!localStorage.getItem('wordwake:v1')) localStorage.setItem('wordwake:v1', value);
  }, newer);
  await page.goto('./');
  await expect(page.getByTestId('newer-data')).toBeVisible();
  await page.getByRole('button', { name: /Verlauf, Sicherung/ }).click();
  await expect(page.locator('.history li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Tag', exact: true }).click();
  await expect(page.getByTestId('newer-data')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('wordwake:v1'))).toBe(newer);
  expect(errors).toEqual([]);
});
