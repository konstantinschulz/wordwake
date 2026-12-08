/**
 * While a round is running, the on-screen keyboard must never hide what the
 * player needs: prompt, time left, score, feedback on the last word and the
 * input itself.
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

const ESSENTIALS = ['prompt', 'time', 'score', 'feedback'] as const;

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

async function expectEssentialsVisible(page: Page, visibleHeight: number) {
  // iOS scrolls the page when the input gets focus; the layout must not move with it.
  await page.evaluate(() => window.scrollTo(0, 400));
  for (const id of ESSENTIALS) await expectUnobstructed(page, id, visibleHeight);
  await expectUnobstructed(page, 'input', visibleHeight);
  await expect(page.getByTestId('feedback')).not.toBeEmpty();
}

/** Words from the app's own dictionary that fit the current prompt. */
async function wordsFor(page: Page, count: number): Promise<string[]> {
  const prompt = (await page.getByTestId('prompt').textContent())!.replace('…', '').trim().toLowerCase();
  return page.evaluate(
    async ({ prompt, count }) => {
      const data: { w: string[]; t: string } = await fetch(`./words/${prompt[0]}.json`).then((r) => r.json());
      return data.w
        .filter((w, i) => data.t[i] === '1' && w.toLowerCase().startsWith(prompt) && w.length >= prompt.length + 2)
        .slice(0, count);
    },
    { prompt, count },
  );
}

async function submit(page: Page, word: string) {
  const input = page.getByRole('textbox', { name: 'Wort eingeben' });
  await input.fill(word);
  await input.press('Enter');
}

for (const phone of PHONES) {
  for (const keyboard of ['overlay', 'resize'] as const) {
    for (const mode of ['Anfangsbuchstabe', 'Wortanfang'] as const) {
      test(`${phone.name}, Tastatur ${keyboard === 'overlay' ? 'überlagert' : 'verkleinert'}, ${mode}`, async ({ page }) => {
        const visibleHeight = phone.height - phone.keyboard;
        await page.setViewportSize({
          width: phone.width,
          height: keyboard === 'resize' ? visibleHeight : phone.height,
        });
        await page.goto('./');
        await page.getByRole('button', { name: new RegExp(mode) }).click();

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

        const words = await wordsFor(page, 30);
        expect(words.length).toBeGreaterThan(20);

        // A correct word.
        await submit(page, words[0]);
        await expect(page.getByTestId('feedback')).toContainText(/^\+\d/);
        await expectEssentialsVisible(page, visibleHeight);

        // A rejected word with a long feedback text.
        await submit(page, 'Xylophonorchesterprobenraumschlüsselbund');
        await expect(page.getByTestId('feedback')).toContainText('beginnt nicht mit');
        await expectEssentialsVisible(page, visibleHeight);

        // A long list of found words must not push anything out of view.
        for (const word of words.slice(1)) await submit(page, word);
        await expect(page.getByTestId('words').locator('li')).toHaveCount(words.length);
        await expect(page.getByTestId('score')).not.toHaveText(/^0/);
        await expectEssentialsVisible(page, visibleHeight);
      });
    }
  }
}
