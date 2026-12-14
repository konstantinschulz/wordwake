/**
 * While a round is running, the on-screen keyboard must never hide what the
 * player needs: prompt or hint (letter tiles, chain link), time left, score,
 * feedback on the last word and the input itself. Checked for every game mode.
 *
 * Phones handle the keyboard in two ways, and both are simulated:
 *   - overlay: the keyboard covers the bottom of the page (iOS). Simulated by
 *     a fixed element on top of the page, so covered elements fail the
 *     hit test below.
 *   - resize: the visible area shrinks (Android with interactive-widget=resizes-content).
 *     Simulated with a smaller viewport.
 */
import { expect, test, type Page } from '@playwright/test';

interface Phone {
  name: string;
  width: number;
  height: number;
  /** Keyboard height including the suggestion bar, on the generous side. */
  keyboard: number;
}

const PHONES: Phone[] = [
  { name: 'iPhone SE', width: 375, height: 667, keyboard: 300 },
  { name: 'iPhone 15', width: 393, height: 852, keyboard: 380 },
  { name: 'kleines Android', width: 360, height: 640, keyboard: 320 },
  { name: 'Pixel 7', width: 412, height: 915, keyboard: 420 },
];

type Mode =
  | 'Anfangsbuchstabe'
  | 'Wortanfang'
  | 'Zungenspitze'
  | 'Wortkette'
  | 'Gleichstellung'
  | 'Kita & Kindheit'
  | 'Wortkette für Kinder';
const MODES: Mode[] = [
  'Anfangsbuchstabe',
  'Wortanfang',
  'Zungenspitze',
  'Wortkette',
  'Gleichstellung',
  'Kita & Kindheit',
  'Wortkette für Kinder',
];

/**
 * What must stay visible; the search modes show their prompt in the status
 * row, the others a hint row. The chain with children has no time.
 */
const essentials = (mode: Mode) =>
  [
    mode === 'Anfangsbuchstabe' || mode === 'Wortanfang' ? 'prompt' : 'hint',
    mode === 'Wortkette für Kinder' ? '' : 'time',
    'score',
    'feedback',
    'input',
  ].filter(Boolean);

/** The mode's button on the start screen: "Wortkette" is not "Wortkette für Kinder". */
const modeButton = (mode: string) => new RegExp(`^${mode}(?! für)`);

/** Fails unless the element is inside the visible area and not covered by anything. */
async function expectUnobstructed(page: Page, testId: string, visibleHeight: number) {
  const locator = testId === 'input' ? page.getByRole('textbox', { name: 'Wort eingeben' }) : page.getByTestId(testId);
  await expect(locator, testId).toBeVisible();
  const problem = await locator.evaluate((el, maxY) => {
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > maxY || r.left < 0 || r.right > window.innerWidth) {
      return `liegt außerhalb des sichtbaren Bereichs: top ${r.top}, bottom ${r.bottom}, sichtbar bis ${maxY}`;
    }
    // Centre and the middle of each edge (corners may be rounded off).
    const inset = 3;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const points = [
      [cx, cy],
      [cx, r.top + inset],
      [cx, r.bottom - inset],
      [r.left + inset, cy],
      [r.right - inset, cy],
    ];
    for (const [x, y] of points) {
      // Topmost element at that point, ignoring purely decorative ones.
      const hit = document.elementsFromPoint(x, y).find((e) => !e.closest('[aria-hidden="true"]'));
      if (!hit || !(hit === el || el.contains(hit))) {
        return `ist bei (${Math.round(x)}, ${Math.round(y)}) verdeckt von <${hit?.tagName.toLowerCase()} id="${hit?.id}">`;
      }
    }
    return null;
  }, visibleHeight);
  expect.soft(problem, `${testId} ${problem}`).toBeNull();
}

async function expectEssentialsVisible(page: Page, mode: Mode, visibleHeight: number) {
  // iOS scrolls the page when the input gets focus; the layout must not move with it.
  await page.evaluate(() => window.scrollTo(0, 400));
  for (const id of essentials(mode)) await expectUnobstructed(page, id, visibleHeight);
  await expect(page.getByTestId('feedback')).not.toBeEmpty();
}

/** Dictionary words (everyday ones first) that start with `prefix` and are at least `extra` letters longer. */
async function wordsStartingWith(page: Page, prefix: string, extra: number, count: number): Promise<string[]> {
  return page.evaluate(
    async ({ prefix, extra, count }) => {
      const first = prefix[0].replace('ä', 'a').replace('ö', 'o').replace('ü', 'u');
      const data: { w: string[]; t: string } = await fetch(`./words/${first}.json`).then((r) => r.json());
      return data.w
        .map((w, i) => ({ w, t: data.t[i] }))
        .filter(({ w }) => w.toLowerCase().startsWith(prefix) && w.length >= prefix.length + extra)
        .sort((a, b) => a.t.localeCompare(b.t))
        .map(({ w }) => w)
        .slice(0, count);
    },
    { prefix: prefix.toLowerCase(), extra, count },
  );
}

/** Enters a word and waits for the app's answer to it (a new feedback message). */
async function submit(page: Page, word: string) {
  const feedback = page.getByTestId('feedback');
  const before = await feedback.getAttribute('data-feedback-id');
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill(word);
  await input.press('Enter');
  await expect(feedback).not.toHaveAttribute('data-feedback-id', before!);
}

/** Clicks a button even if the (fake) keyboard lies on top of it, as a player would after closing the keyboard. */
async function press(page: Page, name: string) {
  await page.getByRole('button', { name }).dispatchEvent('click');
}

const LONG_WRONG_WORD = 'Xylophonorchesterprobenraumschlüsselbund';

/** Plays a few moves of each mode, checking the essentials after each kind of move. */
const PLAY: Record<Mode, (page: Page, check: () => Promise<void>) => Promise<void>> = {
  async Anfangsbuchstabe(page, check) {
    const prompt = (await page.getByTestId('prompt').textContent())!.replace('…', '').trim();
    const words = await wordsStartingWith(page, prompt, 2, 30);
    expect(words.length).toBeGreaterThan(20);

    await submit(page, words[0]); // a correct word
    await expect(page.getByTestId('feedback')).toContainText(/^\+\d/);
    await check();

    await submit(page, LONG_WRONG_WORD); // a rejected word with a long feedback text
    await expect(page.getByTestId('feedback')).toContainText('beginnt nicht mit');
    await check();

    // A long list of found words must not push anything out of view.
    for (const word of words.slice(1)) await submit(page, word);
    await expect(page.getByTestId('words').locator('li')).toHaveCount(words.length);
    await expect(page.getByTestId('score')).not.toHaveText(/^0/);
    await check();
  },

  async Wortanfang(page, check) {
    await PLAY.Anfangsbuchstabe(page, check);
  },

  async Zungenspitze(page, check) {
    await expect(page.getByTestId('hint').locator('.tile').first()).toBeVisible();
    await submit(page, LONG_WRONG_WORD);
    await expect(page.getByTestId('feedback')).toContainText('ist es nicht');
    await check();

    // Give up on a dozen words: the list of missed words grows below.
    for (let i = 1; i <= 12; i++) {
      await press(page, 'Weiß nicht');
      await expect(page.getByTestId('words').locator('li')).toHaveCount(i);
      await expect(page.getByTestId('hint').locator('.tile').first()).toBeVisible();
    }
    await expect(page.getByTestId('feedback')).toContainText('Gesucht war');
    await check();
  },

  async Gleichstellung(page, check) {
    // With its description, the hint row is at its tallest.
    await expect(page.getByTestId('theme-hint')).toBeVisible();
    await PLAY.Zungenspitze(page, check);
  },

  async 'Kita & Kindheit'(page, check) {
    await PLAY.Gleichstellung(page, check);
  },

  async 'Wortkette für Kinder'(page, check) {
    await expect(page.getByTestId('time')).toHaveCount(0);
    await PLAY.Wortkette(page, check);
  },

  async Wortkette(page, check) {
    const link = page.getByTestId('hint').locator('strong');
    // A fresh start word may need several word files first (1–2 MB each), which under a
    // fully loaded test machine takes longer than the default five seconds.
    const START = { timeout: 15_000 };
    await expect(link).toHaveText(/…$/, START);

    // Find a word that continues the chain among the dictionary words starting with the link.
    const start = (await link.textContent())!.replace('…', '');
    let linked = false;
    const nouns = (await wordsStartingWith(page, start, 3, 400)).filter((w) => w[0] === w[0].toUpperCase());
    for (const word of nouns.slice(0, 80)) {
      await submit(page, word);
      // A counted word: "+3 Haustür …", or with children a cheer for the growing animal ("🐣 …").
      if (/^(\+|\p{Extended_Pictographic})/u.test((await page.getByTestId('feedback').textContent())!)) {
        linked = true;
        break;
      }
    }
    expect(linked, `kein Kettenwort für „${start}“ gefunden`).toBe(true);
    await check();

    await submit(page, LONG_WRONG_WORD);
    await expect(page.getByTestId('feedback')).toContainText('beginnt nicht mit');
    await check();

    // New chains, until the list is long.
    for (let i = 0; i < 12; i++) {
      await press(page, 'Neuer Anfang');
      await expect(link).toHaveText(/…$/, START);
    }
    await check();
  },
};

for (const phone of PHONES) {
  for (const keyboard of ['overlay', 'resize'] as const) {
    for (const mode of MODES) {
      test(`${phone.name}, Tastatur ${keyboard === 'overlay' ? 'überlagert' : 'verkleinert'}, ${mode}`, async ({ page }) => {
        const visibleHeight = phone.height - phone.keyboard;
        await page.setViewportSize({
          width: phone.width,
          height: keyboard === 'resize' ? visibleHeight : phone.height,
        });
        await page.goto('./');
        await page.getByRole('button', { name: modeButton(mode) }).click();

        if (mode === 'Wortanfang') {
          // The longest prompt is the hardest case for the status row.
          const reroll = page.getByRole('button', { name: /Anderer/ });
          for (let i = 0; i < 500 && (await page.getByTestId('prompt').textContent()) !== 'Schw…'; i++) {
            await reroll.click();
          }
          await expect(page.getByTestId('prompt')).toHaveText('Schw…');
        }

        await page.getByRole('button', { name: 'Los geht’s' }).click();
        await expect(page.getByRole('textbox', { name: 'Wort eingeben' })).toBeFocused();

        if (keyboard === 'overlay') {
          await page.evaluate((h) => {
            const kb = document.createElement('div');
            kb.id = 'fake-keyboard';
            kb.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${h}px;z-index:2147483647;background:#888`;
            document.body.append(kb);
          }, phone.keyboard);
        }

        await PLAY[mode](page, () => expectEssentialsVisible(page, mode, visibleHeight));
      });
    }
  }
}
