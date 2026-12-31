/**
 * A thousand entries, in the view.
 *
 * `journal-search.scale.test.ts` proves the engine returns every match. This
 * proves the screen does not then throw most of them away — which is exactly
 * what it used to do: `searchJournal(..., { limit: 50 })` meant the
 * fifty-first match did not exist as far as the view was concerned, the
 * heading counted the capped list, and there was no control anywhere that
 * could reach the rest.
 *
 * What replaced it is a page at a time with two ways forward: a sentinel that
 * extends the list as somebody scrolls, and a button that does the same. This
 * file presses the button, because jsdom has no `IntersectionObserver` — which
 * is the point of having the button at all.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Entry } from '../types';
import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { DexieStorageProvider } from '../storage/db';
import SearchView from './SearchView';

let dbCounter = 0;
let provider: DexieStorageProvider;

function entry(index: number): Entry {
  return {
    id: `e${index}`,
    kind: 'sermon',
    title: `Sunday ${index}`,
    date: `2026-01-${String((index % 28) + 1).padStart(2, '0')}`,
    anchors: [],
    scriptureRefs: [],
    // One entry carries a word no other entry has, for the case where
    // everything found fits on one page.
    notes:
      index === 999
        ? 'The shepherd goes after the one that wandered off. Frankincense.'
        : 'The shepherd goes after the one that wandered off.',
    reflection: '',
    links: [],
    tags: [],
    forDescendants: false,
    visibility: 'private',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

/**
 * How many JOURNAL result cards are on screen.
 *
 * Scoped to that section: the page also lists outline passages, topics and
 * books, and counting every `listitem` on it measures the furniture.
 */
const journalSection = () =>
  screen.getByRole('heading', { name: /^Your journal \(/ }).closest('section') as HTMLElement;
const cards = () => within(journalSection()).getAllByRole('listitem').length;
const moreButton = () => within(journalSection()).queryByRole('button', { name: /Show \d+ more/ });

beforeEach(async () => {
  dbCounter += 1;
  window.location.hash = '#/search';
  provider = new DexieStorageProvider(`journey-search-scale-${dbCounter}`);
  await provider.open();
  // Written in one go: a thousand round trips through `createEntry` is the
  // test being slow about its fixture rather than about the thing under test.
  await provider.putEntries(Array.from({ length: 1_000 }, (_, index) => entry(index)));
});

afterEach(cleanup);

const mount = (query: string) =>
  render(
    <RouterProvider>
      <StorageContextProvider provider={provider}>
        <SearchView query={query} />
      </StorageContextProvider>
    </RouterProvider>,
  );

describe('a thousand matches', () => {
  it('counts all of them, not the first page', async () => {
    mount('shepherd');
    expect(await screen.findByRole('heading', { name: 'Your journal (1000)' })).toBeInTheDocument();
  });

  it('draws a page of them, and says how many are left', async () => {
    mount('shepherd');
    await screen.findByRole('heading', { name: 'Your journal (1000)' });

    await waitFor(() => expect(cards()).toBe(50));
    expect(screen.getByText('50 of 1000 entries shown.')).toBeInTheDocument();
    expect(moreButton()).toBeInTheDocument();
  });

  it('reaches the rest, a page at a time', async () => {
    mount('shepherd');
    await screen.findByRole('heading', { name: 'Your journal (1000)' });
    await waitFor(() => expect(cards()).toBe(50));

    fireEvent.click(moreButton()!);
    await waitFor(() => expect(cards()).toBe(100));
    expect(screen.getByText('100 of 1000 entries shown.')).toBeInTheDocument();

    // And all the way to the end, which is the claim that matters: every match
    // is reachable, not just counted. Pressed rather than scrolled because
    // jsdom has no IntersectionObserver.
    for (let guard = 0; guard < 25 && moreButton(); guard += 1) {
      fireEvent.click(moreButton()!);
      await waitFor(() => expect(cards()).toBeGreaterThan(100));
    }
    await waitFor(() => expect(cards()).toBe(1_000), { timeout: 20_000 });
    expect(moreButton()).toBeNull();
    // The thousandth entry, by name rather than by count.
    expect(within(journalSection()).getByText('Sunday 999')).toBeInTheDocument();
  }, 40_000);

  it('starts again at the top when the query changes', async () => {
    const { rerender } = mount('shepherd');
    await screen.findByRole('heading', { name: 'Your journal (1000)' });
    await waitFor(() => expect(cards()).toBe(50));
    fireEvent.click(moreButton()!);
    await waitFor(() => expect(cards()).toBe(100));

    rerender(
      <RouterProvider>
        <StorageContextProvider provider={provider}>
          <SearchView query="wandered" />
        </StorageContextProvider>
      </RouterProvider>,
    );

    await waitFor(() => expect(cards()).toBe(50));
    expect(screen.getByText('50 of 1000 entries shown.')).toBeInTheDocument();
  });

  it('offers nothing more to show when everything fits', async () => {
    mount('frankincense');
    await screen.findByRole('heading', { name: 'Your journal (1)' });
    await waitFor(() => expect(cards()).toBe(1));
    expect(moreButton()).toBeNull();
  });
});
