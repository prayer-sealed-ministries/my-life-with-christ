/**
 * Deleting and undoing, in the built app.
 *
 * The unit tests drive the component. These two claims need the real thing:
 * that the undo survives moving between screens — delete from the editor,
 * land on My Journal, put it back — and that an entry restored this way is
 * the entry, not a copy, which is only really answered by reading it back
 * through the running app.
 */

import { expect, test, type Page } from '@playwright/test';

import { assertRendered } from './floor';
import { dismissWelcome, seedEntries, SEED_ENTRIES } from './seed';

/** Open My Journal and wait for it to be there before the floor judges it. */
async function openJournal(page: Page) {
  await page.goto('/#/timeline');
  await page.getByRole('heading', { level: 1, name: 'My Journal' }).waitFor();
  await assertRendered(page, 'timeline');
}

const ENTRY = {
  ...SEED_ENTRIES[0],
  id: 'fictional-delete-me',
  title: 'ZZ A fictional entry to delete',
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await dismissWelcome(page);
  await seedEntries(page, [ENTRY, { ...SEED_ENTRIES[1], id: 'fictional-keeper', title: 'ZZ Keeper' }]);
});

test('an entry deleted from My Journal can be put straight back', async ({ page }) => {
  await openJournal(page);
  await expect(page.getByText(ENTRY.title)).toBeVisible();

  // Selecting starts behind the small menu since 2026-12-31, so that two
  // entries fit on a phone without scrolling.
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: 'Select entries' }).click();
  await page
    .locator('li')
    .filter({ hasText: ENTRY.title })
    .getByRole('checkbox')
    .check();
  await page.getByRole('button', { name: 'Delete (1)' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();

  await expect(page.getByText(ENTRY.title)).toHaveCount(0);
  await expect(page.getByText('1 entry deleted.')).toBeVisible();
  // The one that was not ticked is still there.
  await expect(page.getByText('ZZ Keeper')).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText(ENTRY.title)).toBeVisible();
  // Offered once: a button still on screen would be offering work already done.
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test('the offer survives the walk from the editor back to the journal', async ({ page }) => {
  await page.goto(`/#/entry/${ENTRY.id}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete this entry' }).click();
  // The wording must not promise what it cannot do, nor hide what it can.
  await expect(page.getByText(/My Journal will offer to put it back/)).toBeVisible();
  await page.getByRole('button', { name: 'Yes, delete it' }).click();

  // The editor navigates to My Journal, which is where the offer appears.
  await expect(page.getByRole('heading', { level: 1, name: 'My Journal' })).toBeVisible();
  await expect(page.getByText('1 entry deleted.')).toBeVisible();
  await expect(page.getByText(ENTRY.title)).toHaveCount(0);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText(ENTRY.title)).toBeVisible();

  // And it is the entry, not a new one wearing its words: its own address
  // still opens it.
  await page.goto(`/#/entry/${ENTRY.id}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(ENTRY.title);
});

test('a reload ends the offer, exactly as it says it will', async ({ page }) => {
  await openJournal(page);
  // Selecting starts behind the small menu since 2026-12-31, so that two
  // entries fit on a phone without scrolling.
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: 'Select entries' }).click();
  await page.locator('li').filter({ hasText: ENTRY.title }).getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Delete (1)' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByText('1 entry deleted.')).toBeVisible();

  await page.reload();
  await page.getByRole('heading', { level: 1, name: 'My Journal' }).waitFor();
  await assertRendered(page, 'timeline');
  // Said on the banner, and true. An offer that outlived its own promise
  // would be worse than one that never appeared.
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await expect(page.getByText(ENTRY.title)).toHaveCount(0);
});
