/**
 * The chooser, which is the only way Home starts an entry now.
 *
 * It had no test at all until 2026-12-30 — written, exported, routed and
 * unasserted, which is the shape of the attribution bug this repository keeps
 * as a warning: a component can be correct and reached by nothing, or reached
 * and quietly wrong, and neither shows up as a failure.
 *
 * It matters more than it did. Home's six cards named their kinds in their
 * own hrefs; now one button leads here, and if a card here pointed at the
 * bare `#/entry/new` the reader would be handed a sermon for a prayer.
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import WriteView from './WriteView';
import { RouterProvider } from '../app/router';
import { OFFERED_ENTRY_KINDS } from '../lib/entry-kinds';
import { examinedAtLeast } from '../testing/floor';

afterEach(cleanup);

const renderWrite = () =>
  render(
    <RouterProvider>
      <WriteView />
    </RouterProvider>,
  );

describe('WriteView', () => {
  it('offers one card per kind the editor will actually accept', () => {
    renderWrite();

    const hrefs = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href') ?? '')
      .filter((href) => href.startsWith('#/entry/new'));

    examinedAtLeast(hrefs.length, 3, 'choices on the chooser');
    // Order is the website's, so one journal reads the same in both editions.
    expect(hrefs).toEqual([
      '#/entry/new?kind=sermon',
      '#/entry/new?kind=reflection',
      '#/entry/new?kind=prayer',
    ]);

    // Every kind the editor offers is reachable from here, and nothing else.
    const kinds = hrefs.map((href) => href.split('kind=')[1]);
    expect([...kinds].sort()).toEqual([...OFFERED_ENTRY_KINDS].sort());
  });

  it('never leads to a blank entry whose kind is decided by a default', () => {
    renderWrite();

    // `#/entry/new` with no kind opens a sermon. A card here that reached it
    // would look identical from the outside and hand a sermon to somebody who
    // chose Prayer.
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href'), 'a choice leads to the default kind').not.toBe(
        '#/entry/new',
      );
    }
  });

  it('says what each choice is, in words of its own', () => {
    renderWrite();

    for (const name of ['Start sermon notes', 'Reflection', 'Prayer']) {
      const link = screen.getByRole('link', { name: new RegExp(`^${name}`) });
      // A name and a description, not a name alone: this is the page that has
      // to tell somebody which of three things they came to do.
      expect(link.textContent?.trim().length ?? 0).toBeGreaterThan(name.length + 10);
    }
  });

  it('keeps exactly one h1, which names the page', () => {
    renderWrite();

    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Write');
  });
});
