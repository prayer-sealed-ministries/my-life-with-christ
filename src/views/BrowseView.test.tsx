import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { RouterProvider } from '../app/router';
import { afterEach, describe, expect, it } from 'vitest';

import BrowseView from './BrowseView';
import { canonBooks, hasOutlines } from '../app/data';
import { loadSections } from '../app/sections';

/* Entry counts are a fact about the divisions, so they come from the loader. */
const { entryCountFor } = await loadSections();

const OT_COUNT = canonBooks.filter((book) => book.testament === 'OT').length;

/** The polite announcement region, wherever it sits in the tree. */
function announcement(): string {
  const region = document.querySelector('[aria-live="polite"]');
  return region?.textContent ?? '';
}

/**
 * The books, and only the books.
 *
 * The page gained a link to Topics above the list on 2026-12-30 — the owner's
 * decision moved Topics off the primary navigation and into the Bible, which
 * is only true if it can be seen on arrival. Every assertion here is about the
 * book list, so each one says so rather than counting every anchor on the
 * page and happening to be right.
 */
function bookLinks(): HTMLElement[] {
  // `queryAllByRole`, not `getAllByRole`: a filter that matches no book must
  // return an empty list rather than throw, because "no book matches" is one
  // of the states asserted below.
  return screen
    .queryAllByRole('link')
    .filter((link) => (link.getAttribute('href') ?? '').startsWith('#/book/'));
}

function typeFilter(value: string) {
  fireEvent.change(screen.getByLabelText('Find a book, or type a reference'), { target: { value } });
}

// Vitest is not running with globals, so Testing Library's automatic cleanup
// never registers itself. Without this, every render piles up in one document.
afterEach(cleanup);

/**
 * The real router, because this view now reads it.
 *
 * "Go to John 3" navigates, and a view that navigates is a view that needs a
 * router — a stub would be a second implementation of the thing being tested.
 */
function renderBrowse() {
  return render(
    <RouterProvider>
      <BrowseView />
    </RouterProvider>,
  );
}

describe('BrowseView', () => {
  it('lists all 66 books in canonical order, each linking to its book route', () => {
    renderBrowse();

    const links = bookLinks();
    expect(links).toHaveLength(canonBooks.length);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      canonBooks.map((book) => `#/book/${book.id}`),
    );

    // Canonical, not alphabetical: Genesis first, Malachi last in the OT.
    expect(links[0]).toHaveAttribute('href', '#/book/genesis');
    expect(links[OT_COUNT - 1]).toHaveAttribute('href', '#/book/malachi');
    expect(links[OT_COUNT]).toHaveAttribute('href', '#/book/matthew');
    expect(links[links.length - 1]).toHaveAttribute('href', '#/book/revelation');
  });

  it('starts at h1 and uses h2 for the two testaments, skipping no level', () => {
    renderBrowse();

    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('The Bible');

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Old Testament',
      'New Testament',
    ]);
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
  });

  it('shows each book’s chapter count, and its outline entry count when there is one', () => {
    renderBrowse();

    const genesis = screen.getByRole('link', { name: /Genesis/ });
    const obadiah = screen.getByRole('link', { name: /Obadiah/ });

    // Chapter counts come from the KJV versification and hold under every profile.
    expect(genesis).toHaveTextContent(/50 chapters/);
    // Obadiah is one chapter: the singular has to be right.
    expect(obadiah).toHaveTextContent(/1 chapter(?!s)/);

    if (hasOutlines) {
      // The division count is the profile's, not a constant: the purchased
      // outlines divide Genesis 78 ways and the BSB sections 135. What has to
      // hold is that the row states the count the data actually carries, and
      // pluralises it correctly.
      const genesisEntries = entryCountFor('genesis');
      expect(genesisEntries).toBeGreaterThan(1);
      expect(genesis).toHaveTextContent(
        new RegExp(`50 chapters, ${genesisEntries} outline entries`),
      );

      // The singular needs a book with exactly one division. Obadiah is that
      // book under `full`; the BSB sections give every book at least two, so
      // the singular is asserted where it exists and the plural form of the
      // same row is asserted where it does not. The chapter count above
      // exercises the singular under every profile either way.
      const singular = canonBooks.find((book) => entryCountFor(book.id) === 1);
      if (singular) {
        const row = screen.getByRole('link', { name: new RegExp(`^${singular.name}\\b`) });
        expect(row).toHaveTextContent(/, 1 outline entry(?!\w)/);
      } else {
        const obadiahEntries = entryCountFor('obadiah');
        expect(obadiahEntries).toBeGreaterThan(1);
        expect(obadiah).toHaveTextContent(
          new RegExp(`1 chapter, ${obadiahEntries} outline entries`),
        );
      }
    } else {
      // `refs-only` ships no outline layer, so there is nothing to count.
      expect(genesis).not.toHaveTextContent(/outline entr/);
      expect(obadiah).not.toHaveTextContent(/outline entr/);
    }
  });

  it('narrows the list as you type and announces the result count politely', () => {
    renderBrowse();

    typeFilter('john');

    const links = bookLinks();
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#/book/john',
      '#/book/1-john',
      '#/book/2-john',
      '#/book/3-john',
    ]);
    expect(screen.queryByRole('link', { name: /Genesis/ })).toBeNull();

    const region = document.querySelector('[aria-live="polite"]');
    expect(region).not.toBeNull();
    expect(announcement()).toMatch(/4 books match/);

    // The Old Testament section disappears when nothing in it matches.
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'New Testament (4 books)',
    ]);
  });

  it('matches the id spelling too, and gets the singular announcement right', () => {
    renderBrowse();

    typeFilter('1sam');

    expect(bookLinks()).toHaveLength(1);
    expect(screen.getByRole('link', { name: /1 Samuel/ })).toHaveAttribute('href', '#/book/1-samuel');
    expect(announcement()).toMatch(/1 book matches/);
  });

  it('keeps a keyboard user’s place when the filter is cleared', () => {
    renderBrowse();

    typeFilter('john');

    const clear = screen.getByRole('button', { name: 'Clear' });
    clear.focus();
    fireEvent.click(clear);

    // Clearing unmounts the button that was just pressed. Focus must land back
    // on the field, not on <body>, which would lose the user's place entirely.
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Find a book, or type a reference'));
  });

  it('does not claim matches for punctuation that filters nothing', () => {
    renderBrowse();

    // "!!!" normalizes away to nothing, so every book is still on screen. The
    // announcement has to describe what is shown, not what was typed.
    typeFilter('!!!');

    expect(bookLinks()).toHaveLength(canonBooks.length);
    expect(announcement()).toMatch(/Showing all 66 books/);
  });

  it('offers Topics at the top, because that is where it lives now', () => {
    renderBrowse();

    const topics = screen.getByRole('link', { name: /Scripture by topic/ });
    expect(topics).toHaveAttribute('href', '#/topics');

    // Above the book list, not below sixty-six rows: "inside Bible" is only
    // true if a reader meets it on arrival.
    const firstBook = bookLinks()[0];
    expect(
      topics.compareDocumentPosition(firstBook) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the Topics link sits below the book list',
    ).toBeTruthy();
  });

  it('keeps Topics on screen while the book list is filtered away', () => {
    renderBrowse();
    typeFilter('zzzz');

    expect(bookLinks()).toHaveLength(0);
    expect(screen.getByRole('link', { name: /Scripture by topic/ })).toBeInTheDocument();
  });

  it('says so when nothing matches, and clears back to the full list', () => {
    renderBrowse();

    typeFilter('zzzz');

    expect(bookLinks()).toHaveLength(0);
    expect(screen.getByText(/No book matches/)).toBeInTheDocument();
    expect(announcement()).toMatch(/0 books match/);

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(bookLinks()).toHaveLength(canonBooks.length);
    expect(announcement()).toMatch(/Showing all 66 books/);
  });
});
