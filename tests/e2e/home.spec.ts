/**
 * Home, in a real browser, at the sizes and text settings people actually use.
 *
 * What Home is for changed on 2026-12-30, by the owner's decision: "Home is for
 * picking up where you left off, plus one Start writing button that opens the
 * same choice. No second set of type buttons." It used to carry six large
 * cards, which were the navigation again in bigger type — and the bottom bar
 * and the header already carry Write, My Journal, Bible and Search.
 *
 * The unit tests own what Home offers and where each thing goes. What only a
 * rendered page can answer is whether it survives being narrow, being
 * enlarged, and being looked at: whether anything clips, whether the page ever
 * scrolls sideways, and whether the one sentence a reader must never lose is
 * still on screen.
 */

import { expect, test, type Page } from '@playwright/test';

import { examinedAtLeast } from './floor';
import { dismissWelcome, seedEntries, SEED_ENTRIES } from './seed';

/** The one action. Scoped to <main>: the chrome has a Write link of its own. */
const newEntryButton = (page: Page) =>
  page.locator('main').getByRole('link', { name: /New entry/ });

/**
 * What Home used to offer, kept by name.
 *
 * A test that only asserts the new button would pass with all six cards still
 * underneath it, which is the arrangement the owner asked to be rid of.
 */
const RETIRED_CARDS = [
  'Sermon note',
  'Prayer',
  'Reflection',
  'Read Scripture',
  'Topics',
  'Search',
] as const;

async function arrive(page: Page, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await dismissWelcome(page);
  await page.addInitScript(() => localStorage.setItem('journey:intro', 'closed'));
  await page.goto('/#/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main h1')).toHaveCount(1);
}

/** What the rendered page is doing, measured rather than assumed. */
const layout = (page: Page) =>
  page.evaluate(() => ({
    pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    // Anything shorter than its own content is hiding text.
    clipped: [...document.querySelectorAll('main a')].filter(
      (el) => el.scrollHeight > el.clientHeight + 2,
    ).length,
    h1InMain: document.querySelectorAll('main h1').length,
    h1Anywhere: document.querySelectorAll('h1').length,
  }));

test.describe('the way in', () => {
  test('is one button, and leads to the chooser', async ({ page }) => {
    await arrive(page, 390);

    const start = newEntryButton(page);
    await expect(start, 'Home has no way to start writing').toBeVisible();
    await expect(start).toHaveAttribute('href', '#/write');

    // And nothing else on the page starts an entry: a second set of type
    // buttons is exactly what this replaced.
    const starters = await page
      .locator('main a')
      .evaluateAll((els) =>
        els
          .map((el) => el.getAttribute('href') ?? '')
          .filter((href) => /^#\/(write|entry\/new)/.test(href)),
      );
    expect(starters, `Home offers ${starters.length} ways to start an entry`).toEqual(['#/write']);

    for (const name of RETIRED_CARDS) {
      await expect(
        page.locator('main').getByRole('link', { name: new RegExp(`^${name}`) }),
        `Home is offering ${name} again`,
      ).toHaveCount(0);
    }
    examinedAtLeast(RETIRED_CARDS.length, 6, 'retired cards checked');
  });

  test('reaches each kind through the chooser, in two taps', async ({ page }) => {
    // The whole path, because the destination is what matters: a button that
    // said Start writing and opened a sermon would be the thing the chooser
    // exists to prevent.
    for (const [card, kind, box] of [
      ['Start sermon notes', 'sermon', 'Notes'],
      ['Prayer', 'prayer', 'Prayer'],
      ['Reflection', 'reflection', 'Reflection'],
    ] as const) {
      await arrive(page, 390);
      await newEntryButton(page).click();
      await expect(page).toHaveURL(/#\/write$/);

      await page.locator('main').getByRole('link', { name: new RegExp(`^${card}`) }).click();
      await expect(page).toHaveURL(new RegExp(`#/entry/new\\?kind=${kind}$`));
      await expect(page.getByLabel('Kind', { exact: true })).toHaveValue(kind);
      // And the cursor is already in the box that kind is about.
      await expect(page.getByRole('textbox', { name: box, exact: true })).toBeFocused();
    }
  });

  test('the bare new-entry route still works, for any link that predates this', async ({ page }) => {
    // The route was not narrowed: `#/entry/new` remains a blank sermon, so an
    // old bookmark or a saved link still opens what it always did.
    await page.goto('/#/entry/new');
    await page.waitForLoadState('networkidle');
    await expect(page.getByLabel('Kind', { exact: true })).toHaveValue('sermon');
  });

  test('gives the button a tap target worth aiming at, and shows its focus', async ({ page }) => {
    await arrive(page, 390);

    const box = await newEntryButton(page).boundingBox();
    expect(box, 'Start writing did not render').not.toBeNull();
    expect(box!.height, 'Start writing is too short to tap').toBeGreaterThanOrEqual(44);
    expect(box!.width, 'Start writing is too narrow to tap').toBeGreaterThanOrEqual(120);

    await newEntryButton(page).focus();
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const outline = el ? getComputedStyle(el, ':focus-visible').outlineStyle : 'none';
      return { href: el?.getAttribute('href'), outline };
    });
    expect(focused.href, 'focus did not land on the one action').toBe('#/write');
    expect(focused.outline, 'the focused button shows no outline').not.toBe('none');
  });
});

test.describe('it does not repeat the header', () => {
  test('says the app name once, and not as a heading in the page', async ({ page }) => {
    await arrive(page, 390);

    // The name and tagline live in the header. Home carries the name only as a
    // visually hidden h1, which is structure rather than a second banner.
    const h1 = page.locator('main h1');
    await expect(h1).toHaveText('My Life With Christ');

    // `sr-only` is clipped to a 1px box rather than removed, so Playwright
    // rightly calls it visible. What matters is that it takes no space and
    // shows nothing: measure the box rather than trust the class name.
    const box = await h1.boundingBox();
    expect(box, 'the page heading did not render at all').not.toBeNull();
    expect(box!.height, 'the page title is displayed again, repeating the header').toBeLessThanOrEqual(2);

    const taglineInMain = await page.locator('main').getByText('Your walk, remembered.').count();
    expect(taglineInMain, 'the tagline is repeated inside the page').toBe(0);
  });
});

test.describe('it holds together when squeezed', () => {
  for (const width of [320, 360, 390, 768, 1280]) {
    test(`at ${width}px`, async ({ page }) => {
      await arrive(page, width);
      const result = await layout(page);

      expect(result.pageOverflow, `the page scrolls sideways at ${width}px`).toBeLessThanOrEqual(1);
      expect(result.clipped, `something is clipping its own text at ${width}px`).toBe(0);
      expect(result.h1InMain).toBe(1);
      expect(result.h1Anywhere, `more than one h1 at ${width}px`).toBe(1);

      await expect(newEntryButton(page), `New entry vanished at ${width}px`).toBeVisible();
    });
  }

  test('survives the reader enlarging their own text', async ({ page }) => {
    // The real mechanism, not a page-level font override: media queries cannot
    // see `html { font-size: 200% }`. See nav-breakpoint.spec.ts.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.enable');
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 32 } });

    await arrive(page, 320);
    await expect(page.locator('html')).toHaveCSS('font-size', '32px');

    const result = await layout(page);
    expect(result.pageOverflow, 'the page scrolls sideways at doubled text').toBeLessThanOrEqual(1);
    expect(result.clipped, 'something clipped its text at doubled text').toBe(0);

    // The button's own words, not broken apart. This is the failure the old
    // six cards had at this exact size: "Ser / mo / n / not / e", down five
    // lines, with nothing overflowing and every assertion satisfied.
    // The words themselves, not the box: the button's own padding is most of
    // a line at this text size, and measuring the anchor would report three
    // lines for a label sitting on two.
    const lines = await newEntryButton(page).evaluate((el) => {
      const label = el.querySelector('span');
      if (!label) return 99;
      const lineHeight = Number.parseFloat(getComputedStyle(label).lineHeight) || 1;
      return Math.round(label.getBoundingClientRect().height / lineHeight);
    });
    expect(lines, `Start writing is broken across ${lines} lines`).toBeLessThanOrEqual(2);
  });
});

test.describe('what a journal shows of itself', () => {
  test('welcomes an empty journal instead of leaving a gap', async ({ page }) => {
    await arrive(page, 390);

    await expect(page.getByRole('heading', { level: 2, name: 'Recently written' })).toBeVisible();
    await expect(page.getByText('Your journey begins here.')).toBeVisible();
  });

  test('shows a bounded handful of entries, each opening its own', async ({ page }) => {
    await arrive(page, 390);
    await seedEntries(page, SEED_ENTRIES);
    await page.waitForLoadState('networkidle');

    const cards = page.locator('section[aria-labelledby="recent-heading"] a[href^="#/entry/"]');
    const count = await cards.count();
    expect(count, 'Home grew into a second timeline').toBeLessThanOrEqual(3);
    expect(count, 'no recent entries showed at all').toBeGreaterThan(0);

    // Each card goes to the entry it is showing, not merely to the timeline.
    const href = await cards.first().getAttribute('href');
    expect(href).toMatch(/^#\/entry\/[^/]+$/);
    await cards.first().click();
    await expect(page).toHaveURL(new RegExp(href!.replace('#', '\\#')));
    await expect(page.getByRole('heading', { level: 1, name: 'Edit entry' })).toBeVisible();
  });
});

test.describe('the promise that cannot be collapsed', () => {
  test('keeps the durability warning visible whatever Home is doing', async ({ page }) => {
    await arrive(page, 390);

    const warning = page.getByText(/The copy on this device is not a backup — export your journal/);
    await expect(warning).toBeVisible();

    // Still there with the explanation collapsed, which is the state a
    // returning reader is always in.
    await expect(page.getByRole('button', { name: /what is this/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(warning, 'the warning went away with the explanation').toBeVisible();
  });

  test('keeps the disclosure working, and secondary', async ({ page }) => {
    await arrive(page, 390);

    const toggle = page.getByRole('button', { name: /what is this/i });
    await toggle.click();
    await expect(page.getByText(/A place to read the Bible and keep what you hear/)).toBeVisible();

    // Below the thing a person came to do, not above it.
    const order = await page.evaluate(() => {
      const action = document.querySelector('main a[href="#/write"]');
      const intro = [...document.querySelectorAll('main button')].find((b) =>
        /what is this/i.test(b.textContent ?? ''),
      );
      if (!action || !intro) return 'missing';
      return action.compareDocumentPosition(intro) & Node.DOCUMENT_POSITION_FOLLOWING
        ? 'after'
        : 'before';
    });
    expect(order, 'the explanation is back above the action').toBe('after');
  });
});
