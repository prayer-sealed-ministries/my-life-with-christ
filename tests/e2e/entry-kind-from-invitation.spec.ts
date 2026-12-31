/**
 * Pressing the button, in the built app, and reading what opened.
 *
 * The unit sweep covers all 40 topics by reading each link's href. This covers
 * the half that cannot: that the editor the router actually reaches is set to
 * the kind the link asked for, and that the topic came with it. An href can be
 * perfect and the editor ignore it, which is the shape of defect this
 * repository has shipped before.
 */

import { expect, test, type Page } from '@playwright/test';

import { assertRendered } from './floor';
import { dismissWelcome } from './seed';


/**
 * Wait for the editor, whatever kind it opened as.
 *
 * A prayer has no Notes box and a reflection leads with its own, so "the Notes
 * box is visible" stopped meaning "the editor is ready". The Kind control is
 * on every sheet and says which box to expect.
 */
async function editorReady(page: Page) {
  const kind = page.getByLabel('Kind', { exact: true });
  await expect(kind).toBeVisible({ timeout: 15_000 });
  const value = await kind.inputValue();
  const label = value === 'prayer' ? 'Prayer' : value === 'reflection' ? 'Reflection' : 'Notes';
  await expect(page.getByRole('textbox', { name: label, exact: true })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await dismissWelcome(page);
});

/** Wait for the view to be there before the floor judges whether it rendered. */
async function open(page: Page, hash: string, view: string, anchor: string) {
  await page.goto(`/${hash}`);
  await page.locator(anchor).first().waitFor({ state: 'visible' });
  await assertRendered(page, view);
}

test('“Write about a topic” opens a reflection, filed under that topic', async ({ page }) => {
  // Whichever topic the page lists first, rather than a hardcoded id: the
  // topic list is data, and a test naming one topic would pass while the
  // others broke. All 40 are swept by the unit test.
  await open(page, '#/topics', 'topics', 'a[href^="#/topic/"]');
  await page.locator('a[href^="#/topic/"]').first().click();

  const invitation = page.getByRole('link', { name: /^Write about / });
  await expect(invitation).toBeVisible();
  const topicName = (await invitation.textContent())!.replace(/^Write about /, '').trim();
  expect(topicName.length, 'the invitation named no topic').toBeGreaterThan(0);

  await invitation.click();
  await editorReady(page);

  // The two halves of the claim: the kind, and that the topic survived.
  await expect(page.getByLabel('Kind', { exact: true })).toHaveValue('reflection');
  await expect(page.getByText(`Topic: ${topicName}`)).toBeVisible();
});

test('“Add entry for this passage” opens a reflection, filed under the passage', async ({ page }) => {
  await open(page, '#/browse', 'browse', 'a[href^="#/book/"]');
  await page.locator('a[href^="#/book/"]').first().click();
  await page.locator('a[href^="#/passage/"]').first().waitFor({ state: 'visible' });
  await page.locator('a[href^="#/passage/"]').first().click();

  const add = page.getByRole('link', { name: 'Add entry for this passage' }).first();
  await expect(add).toBeVisible();
  await add.click();

  await editorReady(page);
  await expect(page.getByLabel('Kind', { exact: true })).toHaveValue('reflection');
  // The passage came too, and shows as a tag that can be taken off again.
  await expect(page.getByRole('button', { name: /^Remove / }).first()).toBeVisible();
});

test('an invitation that says sermon still opens a sermon', async ({ page }) => {
  /*
    The other direction. A fix that changed the default kind would satisfy
    both tests above and quietly turn this one into a reflection.

    The invitation moved on 2026-12-31: every button that starts an entry says
    "New entry" and opens the choice, so the one whose own words say SERMON is
    the card on that page. The rule is unchanged — only an invitation that
    says sermon opens sermon notes — and this is now where it is said.
  */
  await page.goto('/#/write');
  const card = page.locator('main').getByRole('link', { name: /^Start sermon notes/ });
  await card.waitFor({ state: 'visible' });
  await card.click();

  await editorReady(page);
  await expect(page.getByLabel('Kind', { exact: true })).toHaveValue('sermon');

  // And the generic one does not: it asks.
  await page.goto('/#/timeline');
  const generic = page.locator('main').getByRole('link', { name: 'New entry' }).first();
  await generic.waitFor({ state: 'visible' });
  await generic.click();
  await expect(page).toHaveURL(/#\/write$/);
});
