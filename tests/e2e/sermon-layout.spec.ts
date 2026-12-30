/**
 * The sermon note's two ways in, measured in a real browser.
 *
 * jsdom computes no layout, so the unit tests can only hold the RULE. The
 * claims that need a browser are the ones about the result: that the two
 * actions really are the same width, that either one alone really does fill
 * the row, and — the one that is a guess until it is measured — that the 10rem
 * floor is enough for the longest label at the default text size and not
 * enough at 200%, which is where the row has to stack.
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
  await expect(row.getByRole('button', { name: 'Import church notes' })).toBeVisible();

  const [only] = await boxes(page);
  const rowBox = (await row.boundingBox())!;
  examinedAtLeast(only ? 1 : 0, 1, 'actions measured in the row');
  // auto-fill would leave a second, empty 10rem column here and the button
  // would stop short of the row's edge.
  expect(Math.abs(only.width - rowBox.width)).toBeLessThanOrEqual(1);
});

test('two actions share the width exactly, on a phone and on a laptop', async ({ page }) => {
  for (const width of [390, 1280]) {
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

test('the labels are not squeezed: the row stacks before a button wraps', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  expect(await addSecondAction(page, 'Scan notes')).toBe(2);

  // Side by side at the default size, and each label still on one line. This
  // is what the 10rem floor is claiming, and it is the half that is a guess
  // until a browser with the real font has measured it.
  const [left, right] = await boxes(page);
  expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
  const heights = await page.$$eval(`${ROW} > *`, (elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
      const inner = element.getBoundingClientRect().height
        - parseFloat(style.paddingTop)
        - parseFloat(style.paddingBottom)
        - parseFloat(style.borderTopWidth)
        - parseFloat(style.borderBottomWidth);
      return Math.round(inner / lineHeight);
    }),
  );
  examinedAtLeast(heights.length, 2, 'labels measured for wrapping');
  expect(heights, 'a label wrapped onto a second line instead of the row stacking').toEqual([1, 1]);
});

test('at 200% text the row stacks, and each action takes the full width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

  // What a browser's text-only zoom does: every rem grows, including the
  // row's own floor. This is the case a screen-width breakpoint gets wrong.
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  expect(await addSecondAction(page, 'Scan notes')).toBe(2);

  const [first, second] = await boxes(page);
  const rowWidth = await page.$eval(ROW, (element) => element.getBoundingClientRect().width);
  expect(second.y, 'the row did not stack at 200% text').toBeGreaterThan(first.y);
  const widths = `row ${rowWidth}, first ${first.width}, second ${second.width}`;
  expect(Math.abs(first.width - rowWidth), widths).toBeLessThanOrEqual(1);
  expect(Math.abs(second.width - rowWidth), widths).toBeLessThanOrEqual(1);
});

test('what a reader meets first is what a keyboard meets first', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

  const landmarks = await page.evaluate(() => {
    const find = (selector: string) => document.querySelector(selector);
    const byLabel = (text: string) => {
      const label = [...document.querySelectorAll('label')].find(
        (candidate) => candidate.textContent?.trim() === text,
      );
      return label?.htmlFor ? document.getElementById(label.htmlFor) : null;
    };
    const named: Array<[string, Element | null]> = [
      ['import', [...document.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === 'Import church notes') ?? null],
      ['passage', byLabel('Add a passage')],
      ['topic', byLabel('Add a topic')],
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
