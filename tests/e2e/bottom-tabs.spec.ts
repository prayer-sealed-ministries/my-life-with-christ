/**
 * The phone's navigation, in a real browser.
 *
 * The shell renders its navigation twice — a row in the header for wide
 * screens, a bar along the bottom for phones — and exactly one is displayed at
 * a time. jsdom applies no CSS and sees both, so the claim that a reader only
 * ever meets one has to be made here, where `display:none` is real.
 *
 * The rest is what a bar along the bottom of a phone has to survive: five
 * labels at 320px with the reader's text doubled, a home indicator underneath
 * it, and a page whose last line must not end up behind it.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { examinedAtLeast } from './floor';
import { dismissWelcome, forceTheme } from './seed';

const PHONE = { width: 390, height: 844 };
const NARROW = { width: 320, height: 568 };
const DESKTOP = { width: 1280, height: 900 };

const bar = (page: Page) => page.locator('nav[aria-label="Main"]:visible');

async function open(page: Page, size: { width: number; height: number }, hash = '#/') {
  await page.setViewportSize(size);
  await page.goto(`/${hash}`);
  await page.locator('main').waitFor();
}

test.beforeEach(async ({ page }) => {
  await dismissWelcome(page);
});

test('a reader meets exactly one main navigation, at every width', async ({ page }) => {
  const seen: string[] = [];
  for (const size of [NARROW, PHONE, DESKTOP]) {
    await open(page, size);
    // Visible, which is the only kind a screen reader is given: the other is
    // display:none and not in the accessibility tree at all.
    await expect(bar(page)).toHaveCount(1);
    seen.push(`${size.width}px`);
  }
  examinedAtLeast(seen.length, 3, 'widths checked for duplicate landmarks');
});

test('the phone gets five destinations along the bottom', async ({ page }) => {
  await open(page, PHONE);

  const labels = await bar(page)
    .locator('a, button')
    .allTextContents();
  expect(labels.map((text) => text.trim())).toEqual([
    'Home',
    'Write',
    'My Journal',
    'Bible',
    'More',
  ]);

  // Along the bottom, which is where a thumb reaches.
  const box = (await bar(page).boundingBox())!;
  expect(box.y + box.height).toBeGreaterThan(PHONE.height - 2);
});

test('every tab is worth aiming at, and says which one you are on', async ({ page }) => {
  await open(page, PHONE, '#/timeline');

  const targets = bar(page).locator('a, button');
  const count = await targets.count();
  examinedAtLeast(count, 5, 'tab targets measured');
  for (let i = 0; i < count; i += 1) {
    const box = (await targets.nth(i).boundingBox())!;
    expect(box.height, `tab ${i} is too short to tap`).toBeGreaterThanOrEqual(44);
  }

  // Said outright, not left to colour. `aria-current` is what a screen reader
  // has, and weight is what a reader who cannot distinguish the colours has.
  await expect(bar(page).locator('[aria-current="page"]')).toHaveText(/My Journal/);
});

test('the last line of a page is not hidden behind the bar', async ({ page }) => {
  await open(page, PHONE, '#/help');
  /*
    Wait for the page to BE the page before scrolling to the end of it.

    Every view is a lazy chunk, so `main` exists before its content does. This
    scrolled a one-screen placeholder to the bottom, the chunk then arrived and
    made the document five thousand pixels tall, and the measurement was taken
    at scrollY 0 — which failed on CI, where the chunk is slower, and passed
    everywhere else. Received 5392px for a line that belongs at about 800.

    So: wait for the heading, then scroll until the position actually is the
    bottom rather than asking once and trusting it.
  */
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
  await page.evaluate(async () => {
    const atBottom = () =>
      Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1;
    for (let attempt = 0; attempt < 60 && !atBottom(); attempt += 1) {
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    }
  });
  await page.waitForTimeout(200);

  const barBox = (await bar(page).boundingBox())!;
  // The footer's own box extends under the bar, because its bottom padding is
  // what makes room: measuring the box would be measuring the spacer. What
  // must clear the bar is the last line of TEXT.
  const lastText = (await page.locator('footer p').last().boundingBox())!;
  expect(lastText.y + lastText.height, 'the page ends underneath the bar').toBeLessThanOrEqual(
    barBox.y + 1,
  );

  // And the same question asked of the view itself, which is where a reader's
  // own writing is: scrolled to the end, nothing in `main` is behind the bar.
  const hidden = await page.evaluate((barTop: number) => {
    const main = document.querySelector('main');
    if (!main) return ['no main'];
    return [...main.querySelectorAll('p, li, h1, h2, h3, a, button')]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.height > 0 && rect.bottom > barTop + 1 && rect.top < window.innerHeight;
      })
      .map((node) => (node.textContent ?? '').trim().slice(0, 40));
  }, barBox.y);
  expect(hidden, 'content is sitting behind the bar').toEqual([]);
});

test('it survives 320px with the reader’s text doubled', async ({ page }) => {
  await page.setViewportSize(NARROW);
  await page.goto('/#/');
  await page.locator('main').waitFor();
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await page.waitForTimeout(200);

  // Five labels, none of them cut off, and no sideways scroll.
  await expect(bar(page)).toHaveCount(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'the bar pushed the page sideways').toBeLessThanOrEqual(1);

  const clipped = await bar(page).locator('a span, button span').evaluateAll((nodes) =>
    nodes
      .filter((node) => node.scrollWidth > node.clientWidth + 1)
      .map((node) => node.textContent ?? ''),
  );
  expect(clipped, 'a tab label is cut off').toEqual([]);
});

test('focus mode takes the bar away with the rest of the chrome', async ({ page }) => {
  await open(page, PHONE, '#/entry/new');
  await expect(bar(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Leave focus mode', exact: true })).toBeVisible();
  // The mode exists to give the writing surface the screen; a bar along the
  // bottom is exactly the chrome it is taking back.
  await expect(bar(page)).toHaveCount(0);
});

test.describe('axe-core on the bar, WCAG 2.1 AA', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`no violations — ${theme}`, async ({ page }) => {
      await page.setViewportSize(PHONE);
      await page.goto('/#/');
      await forceTheme(page, theme);
      await page.locator('main').waitFor();
      await expect(bar(page)).toHaveCount(1);

      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }
});
