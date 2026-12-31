/**
 * What fits on an iPhone 12 before anybody scrolls.
 *
 * The owner's measure, in their words: at normal text size, at least two
 * entries must show in My Journal without scrolling, and the box you came to
 * type in must be on the first screen of a prayer, a reflection and a sermon
 * note.
 *
 * Measured on the rendered page rather than reasoned about, and measured
 * against the BOTTOM BAR rather than the viewport: a card half behind the tabs
 * is not one you can read. The numbers this replaced, on the same screen:
 *
 *   My Journal   first entry 951px down an 844px screen, none visible
 *   Prayer       box at 1284px
 *   Reflection   box at 1383px
 *   Sermon note  notes at 1379px
 */

import { expect, test, type Page } from '@playwright/test';

import { examinedAtLeast } from './floor';
import { dismissWelcome, seedEntries, SEED_ENTRIES } from './seed';

/** An iPhone 12 in CSS pixels, which is the device the owner uses. */
const PHONE = { width: 390, height: 844 };

/** Where the bottom bar starts, or the foot of the screen if there is none. */
async function barTop(page: Page): Promise<number> {
  return page.evaluate(() => {
    const height = window.innerHeight;
    const bars = [...document.querySelectorAll('nav')]
      .map((nav) => nav.getBoundingClientRect())
      .filter((rect) => rect.height > 0 && rect.bottom >= height - 2 && rect.top > height / 2);
    return bars.length ? Math.min(...bars.map((rect) => rect.top)) : height;
  });
}

async function arrive(page: Page, hash: string) {
  await page.setViewportSize(PHONE);
  await dismissWelcome(page);
  await page.addInitScript(() => localStorage.setItem('journey:intro', 'closed'));
  await page.goto(`/${hash}`);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main h1').first()).toBeAttached({ timeout: 15_000 });
}

test('My Journal shows two entries without scrolling', async ({ page }) => {
  await arrive(page, '#/');
  await seedEntries(page, SEED_ENTRIES);
  await arrive(page, '#/timeline');
  await page.waitForTimeout(400);

  const bar = await barTop(page);
  const cards = page.locator('main a[href^="#/entry/"]:not([href*="new"])');
  const total = await cards.count();
  // A floor: an empty journal has nothing to push down, and would pass.
  examinedAtLeast(total, 3, 'entries in the seeded journal');

  let whole = 0;
  for (let index = 0; index < total; index += 1) {
    const box = await cards.nth(index).boundingBox();
    if (box && box.y >= 0 && box.y + box.height <= bar + 0.5) whole += 1;
  }

  const first = await cards.first().boundingBox();
  expect(
    whole,
    `only ${whole} entries are fully above the bar; the first starts at ${Math.round(first?.y ?? -1)}px of ${Math.round(bar)}px`,
  ).toBeGreaterThanOrEqual(2);
});

test('the reminder does not take the screen it warns about', async ({ page }) => {
  // The export reminder appears on a journal that has never been exported,
  // which is the state every new reader is in — so the two-entry promise has
  // to hold with the banner on screen, not only without it.
  await arrive(page, '#/');
  await seedEntries(page, SEED_ENTRIES);
  await arrive(page, '#/timeline');
  await expect(
    page.getByRole('heading', { name: 'Back up your journal' }).or(
      page.locator('text=Back up your journal').first(),
    ),
  ).toBeVisible();

  const bar = await barTop(page);
  const second = await page.locator('main a[href^="#/entry/"]:not([href*="new"])').nth(1).boundingBox();
  expect(second, 'there is no second entry').not.toBeNull();
  expect(second!.y + second!.height, 'the second entry is behind the bar').toBeLessThanOrEqual(bar + 0.5);
});

for (const [kind, label] of [
  ['prayer', 'Prayer'],
  ['reflection', 'Reflection'],
  ['sermon', 'Notes'],
] as const) {
  test(`a ${kind} opens with its box on the first screen`, async ({ page }) => {
    await arrive(page, `#/entry/new?kind=${kind}`);
    const box = page.getByRole('textbox', { name: label, exact: true });
    await expect(box).toBeVisible();

    const bar = await barTop(page);
    const rect = await box.boundingBox();
    expect(rect, `${label} did not render`).not.toBeNull();
    expect(
      rect!.y,
      `the ${label} box starts at ${Math.round(rect!.y)}px, below the bar at ${Math.round(bar)}px`,
    ).toBeLessThan(bar);
    // Not merely peeking: enough of it to write in.
    expect(
      bar - rect!.y,
      `only ${Math.round(bar - rect!.y)}px of the ${label} box is on the first screen`,
    ).toBeGreaterThanOrEqual(100);
  });
}

test('the largest text may scroll, and still cuts nothing off', async ({ page }) => {
  // The owner's other half of the rule. Doubling the text is allowed to push
  // the box below the fold; what is not allowed is content that cannot be
  // reached or read at all.
  await arrive(page, '#/entry/new?kind=prayer');
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await page.waitForTimeout(250);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'the page scrolls sideways at 200% text').toBeLessThanOrEqual(1);

  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('main *')].filter((node) => {
      const style = getComputedStyle(node);
      // `sr-only` is a 1px box with `overflow: hidden` on purpose, and a
      // `line-clamp` ends a preview with an ellipsis on purpose. Neither is
      // content a reader cannot reach: the first is for screen readers, and
      // the second opens in full when the card is tapped.
      if (style.clipPath !== 'none' || style.webkitLineClamp !== 'none') return false;
      return style.overflowY === 'hidden' && node.scrollHeight > node.clientHeight + 2;
    }).length,
  );
  expect(clipped, 'something is cut off at 200% text').toBe(0);

  await page.getByRole('textbox', { name: 'Prayer', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('textbox', { name: 'Prayer', exact: true })).toBeInViewport();
});

/**
 * The tabs slide, and say so.
 *
 * Five tabs do not fit on a phone and the row scrolls sideways rather than
 * wrapping — which buys back 48px of the screen the list needs. Until now the
 * only hint was a tab clipped at the screen edge, which reads as a layout
 * fault rather than an invitation. The fade is painted OVER the row, because
 * each tab carries its own background and would hide one painted behind.
 */
test('a fade shows which way the journal tabs continue', async ({ page }) => {
  await arrive(page, '#/');
  await seedEntries(page, SEED_ENTRIES);
  await arrive(page, '#/timeline');
  await page.waitForTimeout(400);

  const row = page.locator('main div[role="group"][aria-label="Show"]');
  await expect(row).toBeVisible();

  const slides = await row.evaluate((node) => node.scrollWidth - node.clientWidth);
  // A floor: a row that fits needs no cue, and every assertion below would
  // pass by describing a row nobody can scroll.
  examinedAtLeast(slides, 20, 'pixels of tab row hidden off the side');

  const fades = page.locator('main div.relative > span[aria-hidden="true"]');
  const atStart = await fades.evaluateAll((nodes) =>
    nodes.map((node) => ({
      right: node.getBoundingClientRect().right,
      painted: getComputedStyle(node).backgroundImage,
    })),
  );
  expect(atStart.length, 'no fade at the right edge of a row that slides').toBe(1);
  expect(atStart[0].painted).toContain('linear-gradient');
  expect(atStart[0].right, 'the fade is not at the right edge').toBeGreaterThan(380);

  // Present is not the same as visible, and nothing above would notice the
  // difference: a fade painted in a colour indistinguishable from what is
  // under it passes every structural check there is. So the pixels are
  // compared against the same pixels with the fade hidden.
  //
  // Measured on 2026-12-31: the two-layer fade moves the average pixel of its
  // own area by 13.2/255 and its strongest by 218. The floors below sit under
  // both and well above the 3/255 that a sliver of unchanged edge produces.
  // The whole fade, not a sliver of it: how much of the edge it changes
  // depends on which tab happens to be under it, and a narrow sample measures
  // that accident rather than the cue.
  const fadeBox = (await fades.first().boundingBox())!;
  const strip = {
    x: Math.round(fadeBox.x),
    y: Math.round(fadeBox.y + 4),
    width: Math.round(fadeBox.width),
    height: Math.max(8, Math.round(fadeBox.height - 8)),
  };
  const shown = (await page.screenshot({ clip: strip })).toString('base64');
  await fades.evaluateAll((nodes) => nodes.forEach((node) => { (node as HTMLElement).style.display = 'none'; }));
  await page.waitForTimeout(120);
  const hidden = (await page.screenshot({ clip: strip })).toString('base64');
  await fades.evaluateAll((nodes) => nodes.forEach((node) => { (node as HTMLElement).style.display = ''; }));

  const difference = await page.evaluate(async ([a, b]: string[]) => {
    const load = (data: string) =>
      new Promise<HTMLImageElement>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.src = `data:image/png;base64,${data}`;
      });
    const pixels = (image: HTMLImageElement) => {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const [withFade, withoutFade] = await Promise.all([load(a), load(b)]);
    const one = pixels(withFade);
    const other = pixels(withoutFade);
    let worst = 0;
    let total = 0;
    for (let index = 0; index < one.length; index += 4) {
      const channel = Math.max(
        Math.abs(one[index] - other[index]),
        Math.abs(one[index + 1] - other[index + 1]),
        Math.abs(one[index + 2] - other[index + 2]),
      );
      worst = Math.max(worst, channel);
      total += channel;
    }
    return { worst, average: Math.round((total / (one.length / 4)) * 10) / 10 };
  }, [shown, hidden]);

  expect(
    difference.worst,
    `the fade's strongest pixel moves by only ${difference.worst}/255 — present, but not something a reader can see`,
  ).toBeGreaterThanOrEqual(24);
  expect(
    difference.average,
    `the fade moves the average pixel by ${difference.average}/255, which is a rounding error rather than a cue`,
  ).toBeGreaterThanOrEqual(6);

  // Scrolled to the end, the cue must move rather than keep promising tabs
  // that are no longer that way.
  await row.evaluate((node) => { node.scrollLeft = node.scrollWidth; });
  await page.waitForTimeout(250);
  const atEnd = await fades.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)));
  expect(atEnd.length, 'no fade at the left edge once the row is scrolled').toBe(1);
  expect(atEnd[0], 'the fade did not move to the left edge').toBeLessThan(10);
});
