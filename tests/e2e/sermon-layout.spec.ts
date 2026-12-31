/**
 * The sermon note's two ways in, measured in a real browser.
 *
 * jsdom computes no layout, so the unit tests can only hold the RULE. The
 * claims that need a browser are the ones about the result: that the two
 * actions really are the same width where they fit, that either one alone
 * really does fill the row, and — the one that is a guess until it is measured
 * — that no label is ever squeezed onto a second line.
 *
 * That last one is why this file sweeps widths instead of asserting one. The
 * floor was first written as a length in `rem`, measured here on macOS, where
 * it was correct; CI's Linux font is wider and wrapped both labels. A length
 * in `rem` is a claim about a font it cannot see, so the floor is in `ch` and
 * this file re-measures it at 320, 390, 768 and 1280, and at 200% text.
 *
 * The deployed web build offers no scanner (`scan-notes.spec.ts` holds that
 * line on purpose), so the live sermon screen has one action in the row. That
 * is the full-width case, and it is checked exactly as served. The two-up case
 * is measured by putting a second button into the same row, in the same page,
 * under the same stylesheet and the same font — the rule and its context are
 * real; only the second label is supplied.
 */

import { expect, test, type Page } from '@playwright/test';

import { examinedAtLeast } from './floor';
import { dismissWelcome } from './seed';

const EDITOR = '#/entry/new?kind=sermon';

/**
 * The row, found by the rule it wears.
 *
 * An attribute selector rather than a class selector with hand-written CSS
 * escapes: the rule contains `[`, `(`, `,` and `%`, and a missed escape fails
 * as "not a valid selector" — which looks exactly like the row being absent.
 * Inside an attribute value none of it needs escaping. What the rule says is
 * the unit tests' business; this file measures what it does.
 */
const ROW = '[class*="grid-cols-[repeat(auto-fit"]';

interface Box {
  x: number;
  y: number;
  width: number;
}

async function boxes(page: Page): Promise<Box[]> {
  return page.$$eval(`${ROW} > *`, (elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width };
    }),
  );
}

/**
 * Add a second action to the row, with the real button's own classes.
 *
 * Copying the class list rather than retyping it: a probe carrying its own
 * stale copy of the button styling would measure a button this app does not
 * have, and report on it confidently.
 */
async function addSecondAction(page: Page, label: string): Promise<number> {
  return page.evaluate(
    ({ selector, text }) => {
      const row = document.querySelector(selector);
      if (!row) return -1;
      // Idempotent on purpose. `page.goto` to the same URL differing only in
      // its hash does not reload, so without this a second visit measured the
      // probe left by the first one and reported three actions in a row of two.
      row.querySelector('[data-probe]')?.remove();
      const first = row.firstElementChild as HTMLElement | null;
      if (!first) return -1;
      const clone = first.cloneNode(true) as HTMLElement;
      clone.textContent = text;
      clone.setAttribute('data-probe', '');
      row.append(clone);
      return row.children.length;
    },
    // ROW is already an escaped CSS selector; stripping the escapes makes it
    // invalid and querySelector refuses it outright.
    { selector: ROW, text: label },
  );
}

test.beforeEach(async ({ page }) => {
  await dismissWelcome(page);
});

test('one action fills the row, rather than sitting beside a gap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/${EDITOR}`);

  // The floor: the editor rendered. An error page has no row either.
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

  const row = page.locator(ROW);
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('button', { name: 'Import notes', exact: true })).toBeVisible();

  const [only] = await boxes(page);
  const rowBox = (await row.boundingBox())!;
  examinedAtLeast(only ? 1 : 0, 1, 'actions measured in the row');
  // auto-fill would leave a second, empty 10rem column here and the button
  // would stop short of the row's edge.
  expect(Math.abs(only.width - rowBox.width)).toBeLessThanOrEqual(1);
});

/** How many lines of text the labels in the row are using. */
async function labelLines(page: Page): Promise<number[]> {
  return page.$$eval(`${ROW} > *`, (elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
      const inner =
        element.getBoundingClientRect().height -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom) -
        parseFloat(style.borderTopWidth) -
        parseFloat(style.borderBottomWidth);
      return Math.round(inner / lineHeight);
    }),
  );
}

test('two actions share the width exactly wherever they fit side by side', async ({ page }) => {
  for (const width of [768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/${EDITOR}`);
    await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

    const children = await addSecondAction(page, 'Scan notes');
    expect(children, `the row was not found at ${width}px`).toBe(2);

    const [left, right] = await boxes(page);
    expect(Math.abs(left.width - right.width), `unequal widths at ${width}px`).toBeLessThanOrEqual(1);
    expect(Math.abs(left.y - right.y), `not on one line at ${width}px`).toBeLessThanOrEqual(1);
    expect(left.x, `the order reversed at ${width}px`).toBeLessThan(right.x);
  }
});

/*
  The claim that matters, and the one CI caught a lie about.

  `auto-fit` counts columns from the FLOOR, never from the text. A floor
  narrower than the longest label therefore does not stack the row — it makes
  two columns and squeezes the label onto two lines. A `rem` floor was measured
  on macOS, was right there, and wrapped both labels on CI's Linux font. So
  this sweeps the widths rather than asserting one, and it is the reason the
  floor is in `ch`.
*/
test('no label is ever squeezed onto a second line', async ({ page }) => {
  const checked: string[] = [];
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/${EDITOR}`);
    await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
    expect(await addSecondAction(page, 'Scan notes')).toBe(2);

    const lines = await labelLines(page);
    expect(lines.length, `no actions measured at ${width}px`).toBe(2);
    expect(lines, `a label wrapped at ${width}px instead of the row stacking`).toEqual([1, 1]);
    checked.push(`${width}px`);
  }
  examinedAtLeast(checked.length, 4, 'widths swept for squeezed labels');
});

/*
  A phone puts them side by side, which is what the owner asked for and what
  the measurement now supports.

  Both halves of that had to change. The label went from "Import church notes"
  to "Import notes" on 2026-12-30; the floor stayed at 17ch, and `auto-fit`
  counts columns from the FLOOR, never from the text — so the row went on
  stacking and the shorter words bought nothing on the device the app is
  mostly used on. Measured at 390px: the row is 350px, "Import notes" needs
  119px including its padding and border, and the floor is now 14ch (145px),
  so two columns want 302px and get 169px each.

  Asserted at 390px AND at 320px, because the answers differ and both are
  correct: 302px does not fit in 320px's 280px row, and stacking is the honest
  outcome there rather than two squeezed columns.
*/
test('a phone puts them side by side, each half the row', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  expect(await addSecondAction(page, 'Scan notes')).toBe(2);

  const [first, second] = await boxes(page);
  expect(
    Math.abs(first.y - second.y),
    'the two ways in stacked on a phone instead of sitting side by side',
  ).toBeLessThanOrEqual(1);
  expect(Math.abs(first.width - second.width), 'unequal columns').toBeLessThanOrEqual(1);
  expect(first.x, 'the order reversed').toBeLessThan(second.x);
  expect(await labelLines(page), 'a label wrapped to fit beside its neighbour').toEqual([1, 1]);
});

test('a narrow phone stacks them, and each fills the row', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  expect(await addSecondAction(page, 'Scan notes')).toBe(2);

  const [first, second] = await boxes(page);
  const rowWidth = await page.$eval(ROW, (element) => element.getBoundingClientRect().width);
  expect(second.y, 'two columns were squeezed into 320px').toBeGreaterThan(first.y);
  expect(Math.abs(first.width - rowWidth)).toBeLessThanOrEqual(1);
  expect(Math.abs(second.width - rowWidth)).toBeLessThanOrEqual(1);
  expect(await labelLines(page), 'a label wrapped even with the whole row to itself').toEqual([1, 1]);
});

/*
  The same screen, bigger text, a different answer — which is the whole case
  for sizing the floor in `ch` rather than at a breakpoint.

  The width is chosen so the two labels fit side by side at the default size
  and do not fit at 200%. A `sm:grid-cols-2` breakpoint would show two columns
  in both, squeezing the reader who needs the larger text; at 1280px the row
  correctly keeps two columns even at 200%, because there the words still fit.
*/
test('the same width answers differently when the reader doubles the text', async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 900 });
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  expect(await addSecondAction(page, 'Scan notes')).toBe(2);

  const [before, beside] = await boxes(page);
  expect(Math.abs(before.y - beside.y), 'they were not side by side to begin with').toBeLessThanOrEqual(1);

  // What a browser's text-only zoom does: every ch grows, the floor with it.
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  // Re-measured after the zoom, not before: the page's own padding is in rem
  // too, so the row itself is narrower once the text doubles. Comparing to the
  // old width would report a full-width action as 40px short.
  const rowWidth = await page.$eval(ROW, (element) => element.getBoundingClientRect().width);
  const [first, second] = await boxes(page);
  const widths = `row ${rowWidth}, first ${first.width}, second ${second.width}`;
  expect(second.y, 'the row did not stack at 200% text').toBeGreaterThan(first.y);
  expect(Math.abs(first.width - rowWidth), widths).toBeLessThanOrEqual(1);
  expect(Math.abs(second.width - rowWidth), widths).toBeLessThanOrEqual(1);
  expect(await labelLines(page), 'a label wrapped at 200% text').toEqual([1, 1]);
});

test('what a reader meets first is what a keyboard meets first', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

  const landmarks = await page.evaluate(() => {
    const find = (selector: string) => document.querySelector(selector);
    const byText = (text: string) =>
      [...document.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === text,
      ) ?? null;
    const byLabel = (text: string) => {
      const label = [...document.querySelectorAll('label')].find(
        (candidate) => candidate.textContent?.trim() === text,
      );
      return label?.htmlFor ? document.getElementById(label.htmlFor) : null;
    };
    const named: Array<[string, Element | null]> = [
      ['import', [...document.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === 'Import notes') ?? null],
      // The pickers wait behind their own buttons now; what the order is about
      // is where the way in sits, which is these.
      ['passage', byText('Add passage')],
      ['topic', byText('Add topic')],
      ['notes', byLabel('Notes')],
    ];
    const all = [...document.querySelectorAll('*')];
    return named.map(([name, element]) => ({
      name,
      dom: element ? all.indexOf(element) : -1,
      top: element ? element.getBoundingClientRect().top + window.scrollY : -1,
    }));
  });

  examinedAtLeast(landmarks.filter((l) => l.dom >= 0).length, 4, 'landmarks located on the screen');
  const byDom = [...landmarks].sort((a, b) => a.dom - b.dom).map((l) => l.name);
  const byEye = [...landmarks].sort((a, b) => a.top - b.top).map((l) => l.name);
  expect(byDom).toEqual(['import', 'passage', 'topic', 'notes']);
  // The claim worth making: not merely that each order is right, but that the
  // two agree. A view that reorders with CSS satisfies the first and fails this.
  expect(byEye).toEqual(byDom);
});
