/**
 * Every chapter, as a number you can press.
 *
 * A book's passages are the outline's divisions, and under the `public`
 * profile a long book has eighty of them. "Open 1 Samuel 17" meant reading a
 * list of titles looking for the one whose range happens to cover it — the
 * numbers are the index a reader already has in their head, and the page did
 * not offer them.
 *
 * The list is built from versification, not from the outline layer, so it is
 * complete under every data profile including the one that ships no outlines
 * at all. Each number lands on whichever passage holds that chapter's first
 * verse, which under `refs-only` is the chapter itself.
 */

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import BookView from './BookView';
import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { DexieStorageProvider } from '../storage/db';
import { versification } from '../app/data';

let dbCounter = 0;

function renderBook(bookId: string) {
  dbCounter += 1;
  const provider = new DexieStorageProvider(`journey-chapters-${dbCounter}`);
  window.location.hash = `#/bible/${bookId}`;
  return render(
    <RouterProvider>
      <StorageContextProvider provider={provider}>
        <BookView bookId={bookId} />
      </StorageContextProvider>
    </RouterProvider>,
  );
}

const chapterList = () => screen.getByRole('list', { name: /^Chapters/ });

afterEach(cleanup);

describe('the chapter list', () => {
  it('offers every chapter of the book, in order', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    const expected = versification.genesis.length;
    expect(expected).toBe(50);

    await waitFor(() => expect(chapterList()).toBeInTheDocument());
    const numbers = within(chapterList())
      .getAllByRole('link')
      .map((link) => link.textContent?.trim());
    expect(numbers).toHaveLength(expected);
    expect(numbers.slice(0, 3)).toEqual(['1', '2', '3']);
    expect(numbers[expected - 1]).toBe('50');
  });

  it('names each number for anyone who cannot see the heading above it', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });
    await waitFor(() => expect(chapterList()).toBeInTheDocument());

    // "17" read aloud on its own says nothing; "Genesis 17" says where it goes.
    expect(within(chapterList()).getByRole('link', { name: 'Genesis 17' })).toBeInTheDocument();
  });

  it('lands each chapter on a passage that holds its first verse', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });
    await waitFor(() => expect(chapterList()).toBeInTheDocument());

    const links = within(chapterList()).getAllByRole('link');
    for (const link of links) {
      // Never a dead end: a passage where the data knows one, the book itself
      // where it does not.
      expect(link.getAttribute('href')).toMatch(/^#\/(passage\/genesis\/|bible\/genesis)/);
    }
    expect(links[0].getAttribute('href')).toContain('/passage/genesis/');
  });

  it('is complete for a one-chapter book too', async () => {
    renderBook('jude');
    await screen.findByRole('heading', { level: 1, name: 'Jude' });
    await waitFor(() => expect(chapterList()).toBeInTheDocument());

    expect(within(chapterList()).getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Chapters (1 chapter)' })).toBeInTheDocument();
  });

  it('sits above the passages, because it is the coarser way in', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });
    await waitFor(() => expect(chapterList()).toBeInTheDocument());

    const headings = screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent);
    const chapters = headings.findIndex((text) => text?.startsWith('Chapters'));
    const passages = headings.findIndex((text) => text?.startsWith('Passages'));
    expect(chapters).toBeGreaterThanOrEqual(0);
    expect(chapters).toBeLessThan(passages);
  });
});
