/**
 * Three kinds on the menu, in the built app, and nothing lost by shortening it.
 *
 * The unit tests hold the model and the screen in jsdom. This is the built
 * artefact: a reader opening the editor sees three choices, and a journal that
 * already contains a Bible reading still says Bible reading after an import.
 *
 * That second half is the one worth running against a real build. The kind
 * travels through the archive format, and "the menu got shorter" must not mean
 * "your old entries changed".
 */

import { expect, test } from '@playwright/test';

import { examinedAtLeast } from './floor';
import { dismissWelcome, seedEntries, SEED_ENTRIES } from './seed';

const EDITOR = '#/entry/new';

test.beforeEach(async ({ page }) => {
  await dismissWelcome(page);
});

test('the chooser offers a sermon, a prayer and a reflection — and nothing else', async ({ page }) => {
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

  const values = await page.$$eval('select#kind option, select[id^="kind"] option', (options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  const kinds = values.length
    ? values
    : await page.getByLabel('Kind', { exact: true }).evaluate((select) =>
        [...(select as HTMLSelectElement).options].map((option) => option.value),
      );

  examinedAtLeast(kinds.length, 3, 'options in the kind chooser');
  expect(kinds).toEqual(['sermon', 'prayer', 'reflection']);
});

test('an entry that is already a Bible reading still says so', async ({ page }) => {
  // Seeded after the app has loaded, so Dexie owns the schema — seeding from
  // about:blank is refused outright by the Indexed Database API.
  await page.goto('/');
  const reading = {
    ...SEED_ENTRIES[0],
    id: 'fictional-old-reading',
    kind: 'reading' as const,
    title: 'A fictional morning reading',
  };
  await seedEntries(page, [reading]);

  await page.goto(`/#/entry/${reading.id}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();

  // Selected, not merely present: a <select> whose value matches no option
  // shows the first one, so this would read "Sermon" about a reading.
  await expect(page.getByLabel('Kind', { exact: true })).toHaveValue('reading');
  const kinds = await page.getByLabel('Kind', { exact: true }).evaluate((select) =>
    [...(select as HTMLSelectElement).options].map((option) => option.value),
  );
  expect(kinds).toContain('reading');
});

test('a prayer is not asked who preached it, and a sermon still is', async ({ page }) => {
  await page.goto('/#/entry/new?kind=prayer');
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  await page.getByText('Details', { exact: false }).first().click();
  await expect(page.getByLabel('Speaker')).toHaveCount(0);
  await expect(page.getByLabel('Series')).toHaveCount(0);
  // The panel is still a real panel, not an empty one.
  await expect(page.getByLabel('Tags')).toBeVisible();

  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  await page.getByText('Details', { exact: false }).first().click();
  await expect(page.getByLabel('Speaker')).toBeVisible();
  await expect(page.getByLabel('Series')).toBeVisible();
});

test('a speaker already typed stays on screen when the kind changes', async ({ page }) => {
  await page.goto(`/${EDITOR}`);
  await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  await page.getByText('Details', { exact: false }).first().click();
  await page.getByLabel('Speaker').fill('Pastor Fictional');

  await page.getByLabel('Kind', { exact: true }).selectOption('reflection');

  // Hiding it would leave the name in the entry and off the screen: present in
  // the file, absent from the app, and therefore uneditable and apparently
  // lost.
  await expect(page.getByLabel('Speaker')).toHaveValue('Pastor Fictional');
});
