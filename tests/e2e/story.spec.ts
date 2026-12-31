import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { SEED_ENTRIES, dismissWelcome, seedEntries } from './seed';

/*
  Continue this story, in the built app against a real database.

  The unit tests hold the rules. This holds what only the running app shows:
  that the way there and back works by hand, that it is still so after a
  restart, and that the sheet a link is added to still fits a phone.
*/
const FIRST = {
  ...SEED_ENTRIES[1], id: 'fictional-first', kind: 'sermon',
  title: 'ZZ A fictional sermon with a title long enough to wrap on a phone', date: '2026-01-04',
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await dismissWelcome(page);
  await seedEntries(page, [FIRST]);
});

const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
};

test('an entry is continued, twice, and each end leads to the other after a restart', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const words of ['ZZ Answered', 'ZZ Years later']) {
    await page.goto(`/#/entry/${FIRST.id}`);
    await page.getByRole('link', { name: 'Continue this story' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'New entry' })).toBeVisible();
    await expect(page.getByText(`Continues ${FIRST.title}`)).toBeVisible();
    await page.getByRole('textbox', { name: 'Title' }).fill(words);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Edit entry' })).toBeVisible();
  }

  await page.reload();
  await page.getByRole('link', { name: FIRST.title }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(FIRST.title);
  await expect(page.getByText('Continued in')).toBeVisible();
  await expect(page.getByRole('link', { name: 'ZZ Answered' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ZZ Years later' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await accessible(page);

  await page.getByRole('link', { name: 'ZZ Answered' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('ZZ Answered');
  await accessible(page);
});

test('deleting the earlier entry is said, not hidden, and putting it back mends the link', async ({ page }) => {
  await page.goto(`/#/entry/new?kind=reflection&continues=${FIRST.id}`);
  await page.getByRole('textbox', { name: 'Title' }).fill('ZZ Follow-up');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit entry' })).toBeVisible();
  const followUp = page.url();

  await page.getByRole('link', { name: FIRST.title }).click();
  await page.getByRole('button', { name: 'Delete this entry' }).click();
  await page.getByRole('button', { name: 'Yes, delete it' }).click();
  await expect(page.getByText('1 entry deleted.')).toBeVisible();

  await page.goto(followUp);
  await expect(page.getByText(/Continues an entry that was deleted/)).toBeVisible();
  await expect(page.getByText(FIRST.title)).toHaveCount(0);
  await accessible(page);

  await page.getByRole('main').getByRole('link', { name: 'Recently deleted' }).click();
  await page.getByRole('button', { name: 'Put it back' }).click();
  await page.goto(followUp);
  await expect(page.getByRole('link', { name: FIRST.title })).toBeVisible();
});
