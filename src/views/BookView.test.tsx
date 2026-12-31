import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import BookView from './BookView';
import { hasOutlines } from '../app/data';
import { loadSections } from '../app/sections';

/*
 * The divisions, through the loader the application itself uses.
 *
 * Top-level await rather than a fixture: this file's assertions are about what
 * a reader sees, and a test that read the section data by some other route
 * would be asserting against data the product might not be serving. The PDF
 * lane's lesson — the test host and the product must share the implementation.
 */
const { findSegment, segmentTitle, segmentsForBook, segmentNote, outlineBooksById } =
  await loadSections();

/** Escape a reference for use inside an accessible-name RegExp. */
const escapeForRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
import { StorageContextProvider } from '../app/storage';
import { segmentRef } from '../lib/passages';
import { DexieStorageProvider } from '../storage/db';
import type { AnchorLookup, EntryQuery } from '../storage/StorageProvider';
import type { Entry } from '../types';

// Vitest is not running with globals, so Testing Library's automatic cleanup
// never registers itself.
afterEach(cleanup);

/**
 * The real Dexie provider, counting reads.
 *
 * The view's contract is that a book costs a fixed number of storage reads, not
 * one per segment — Genesis has 84 of them under the full profile. Counting on
 * the genuine provider proves that against real IndexedDB behaviour rather than
 * against a stub.
 */
class CountingProvider extends DexieStorageProvider {
  listEntriesCalls = 0;
  anchorCalls = 0;

  override async listEntries(query: EntryQuery = {}): Promise<Entry[]> {
    this.listEntriesCalls += 1;
    return super.listEntries(query);
  }

  override async findEntriesForExactAnchor(anchor: AnchorLookup): Promise<Entry[]> {
    this.anchorCalls += 1;
    return super.findEntriesForExactAnchor(anchor);
  }
}

/** Storage that will not open: private browsing, or blocked site data. */
class UnopenableProvider extends DexieStorageProvider {
  override async open(): Promise<void> {
    throw new Error('site data is blocked');
  }
}

let dbCount = 0;
/** A fresh database per test, so nothing leaks between them. */
function newProvider(): CountingProvider {
  dbCount += 1;
  return new CountingProvider(`journey-bookview-${dbCount}`);
}

function renderBook(bookId: string, provider = newProvider()) {
  render(
    <StorageContextProvider provider={provider}>
      <BookView bookId={bookId} />
    </StorageContextProvider>,
  );
  return provider;
}

const GENESIS_SEGMENTS = segmentsForBook('genesis');

/**
 * The links in the Passages list, and nothing else on the page.
 *
 * The chapter list added in December links to passages as well — by design,
 * since a chapter number is a way into the same page — so "every link that
 * looks like a passage" stopped meaning "every passage in the list".
 */
/** One row of the Passages list, by the segment it links to. */
function passageLink(bookId: string, segmentId: string): HTMLElement | null {
  const list = screen.getByRole('list', { name: /^Passages/ });
  return list.querySelector(`a[href="#/passage/${bookId}/${segmentId}"]`);
}

function passageLinks(): HTMLElement[] {
  const list = screen.getByRole('list', { name: /^Passages/ });
  return [...list.querySelectorAll('a')].filter((link) =>
    link.getAttribute('href')?.startsWith('#/passage/'),
  );
}

describe('BookView', () => {
  it('names the book and links every segment to its passage', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    // Scoped to the passages LIST: the view also carries topic chips and a
    // chapter list, both of which link to passages too, and counting every
    // anchor on the page would break whenever a neighbouring section gained
    // one.
    const links = passageLinks();

    expect(links).toHaveLength(GENESIS_SEGMENTS.length);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      GENESIS_SEGMENTS.map((segment) => `#/passage/genesis/${segment.id}`),
    );
    // Real anchors, not clickable divs.
    for (const link of links) expect(link.tagName).toBe('A');
  });

  it('starts at h1, uses h2 beneath it, and has exactly one h1', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Topics in this book',
      'Chapters (50 chapters)',
      `Passages (${GENESIS_SEGMENTS.length} passages)`,
    ]);
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
  });

  it('shows the book intro only when the data profile carries it', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    // Asserted against whatever intro THIS profile ships, read from the data
    // rather than written into the test. The purchased prose was previously a
    // literal here, which both tied the test to one profile and put licensed
    // text in a file that has no need of it.
    const intro = outlineBooksById.get('genesis')?.intro ?? '';
    if (intro) {
      const opening = intro.split(/(?<=[.!?])\s+/)[0].slice(0, 40);
      expect(screen.getByText(new RegExp(opening.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    } else {
      // No intro in this build: render nothing, not an empty box.
      const main = document.querySelector('main');
      expect(main?.querySelectorAll('p[data-intro]').length ?? 0).toBe(0);
    }
  });

  it('titles every segment with segmentTitle, and never prints the reference twice', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    const links = passageLinks();
    GENESIS_SEGMENTS.forEach((segment, index) => {
      const title = segmentTitle(segment);
      expect(links[index]).toHaveTextContent(title);
      if (title === segment.ref) {
        // Title and reference are the same string; it must appear once.
        expect(links[index].textContent?.match(/Genesis \d/g)).toHaveLength(1);
      } else {
        expect(links[index]).toHaveTextContent(segment.ref);
        // The row is read aloud as one string. Without punctuation the title
        // runs into the reference: "The CreationGenesis 1".
        expect(links[index].textContent).toContain(`, ${segment.ref}`);
      }
    });
  });

  // Gated on the shape: `public` ships the BSB sections, which partition the
  // canon completely, so it has no uncovered span to assert about.
  it.skipIf(!GENESIS_SEGMENTS.some((segment) => segment.kind === 'uncovered'))(
    'makes an uncovered passage as clickable as an outline one, and says what it is',
    async () => {
      renderBook('genesis');
      await screen.findByRole('heading', { level: 1, name: 'Genesis' });

      // Genesis 35:1-15 is the case the product promise is written about — the
      // outlines do not cover it and the reader must still be able to write —
      // so it is preferred where it exists. But it only exists under `full`:
      // `refs-only` divides Genesis into whole chapters, where the uncovered
      // span is the chapter. The shape is what matters, so the segment is
      // found rather than named.
      const gap =
        findSegment('genesis', 'genesis-35-1-15') ??
        GENESIS_SEGMENTS.find((segment) => segment.kind === 'uncovered')!;
      expect(gap.kind).toBe('uncovered');

      // Anchored, stopped at a word boundary, and scoped to the Passages
      // list: under `refs-only` the reference is `Genesis 1`, which is a
      // prefix of `Genesis 10` through `Genesis 19`, and the chapter list
      // names its numbers the same way — "Genesis 1" is a chapter button too.
      const link = within(screen.getByRole('list', { name: /^Passages/ })).getByRole('link', {
        name: new RegExp(`^${escapeForRegExp(gap.ref)}\\b`),
      });
      expect(link).toHaveAttribute('href', `#/passage/genesis/${gap.id}`);
      expect(link.tagName).toBe('A');
      // The promise that an uncovered passage is still journalable is made
      // either way, but not twice: on the row where there are covered rows to
      // contrast against, and once above the list under `refs-only`, where
      // every row is uncovered and per-row wording would say nothing.
      if (hasOutlines) {
        expect(link).toHaveTextContent(segmentNote(gap)!);
        // Separated when spoken, rather than running on from the reference.
        expect(link.textContent).toContain(`, ${segmentNote(gap)}`);
      } else {
        expect(link.textContent).not.toContain(segmentNote(gap)!);
        expect(screen.getByText(/read it and add your own note/i)).toBeInTheDocument();
      }

      // Same element, same affordance as its outline-backed neighbour. Scoped
      // for the same reason as above: under `refs-only` the first segment's
      // title is a reference, which the chapter list also uses as a name.
      const covered = within(screen.getByRole('list', { name: /^Passages/ })).getByRole('link', {
        name: new RegExp(`^${escapeForRegExp(segmentTitle(GENESIS_SEGMENTS[0]))}\\b`),
      });
      expect(link.tagName).toBe(covered.tagName);
      expect(link.className.includes('min-h-11')).toBe(true);
      expect(covered.className.includes('min-h-11')).toBe(true);
    },
  );

  it.skipIf(hasOutlines)('browses whole chapters when no outline layer ships', async () => {
    renderBook('genesis');
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    const links = passageLinks();
    expect(links).toHaveLength(50);
    expect(links[0]).toHaveTextContent('Genesis 1');
    expect(links[0]).toHaveAttribute('href', '#/passage/genesis/genesis-1');
    // Said once for the list rather than repeated on all fifty rows.
    expect(screen.getByText(/Open any chapter to read it and add your own note/)).toBeInTheDocument();
  });


  /*
   * The series / classic-story test that stood here has been removed.
   *
   * It needed a division carrying `series` or `classicStory`. The only scheme
   * that ever set those fields was a licensed third-party one that is no
   * longer in this repository; the BSB sections set neither on any of their
   * 3,016 entries, and `refs-only` has no divisions at all. So it was skipped
   * under every profile, which `npm run test:profiles` reports as a test that
   * measures nothing — and it is right.
   *
   * The fields stay on the type and the view still renders the chips, because
   * an archive or a future scheme may carry them. What is gone is a test that
   * could only ever have been green by not running.
   */

  it('counts the journal entries on each passage from a single read', async () => {
    const provider = newProvider();
    await provider.open();

    const target = GENESIS_SEGMENTS[3];
    await provider.createEntry({
      title: 'Sunday morning',
      anchors: [{ kind: 'scripture', ...segmentRef(target, 'genesis') }],
    });
    await provider.createEntry({
      title: 'A second look',
      anchors: [{ kind: 'scripture', ...segmentRef(target, 'genesis') }],
    });
    provider.listEntriesCalls = 0;
    provider.anchorCalls = 0;

    renderBook('genesis', provider);
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    const link = passageLink('genesis', target.id);
    await waitFor(() => expect(link).toHaveTextContent('2 journal entries'));

    // The neighbour is untouched: it does not overlap the anchored range.
    const neighbour = document.querySelector(
      `a[href="#/passage/genesis/${GENESIS_SEGMENTS[4].id}"]`,
    );
    expect(neighbour).not.toBeNull();
    expect(neighbour).not.toHaveTextContent('journal entr');

    // Dozens of segments, and the whole book answered without a per-segment query.
    expect(provider.anchorCalls).toBe(0);
    expect(provider.listEntriesCalls).toBeLessThan(3);
  });

  it('counts an entry anchored to a single verse inside the passage', async () => {
    // The defect this replaced: counting matched only an anchor whose range was
    // byte-for-byte the segment's, so a note on one verse counted for nothing
    // and the book page said "no entries" about a passage that had one. The
    // passage page then listed it, and the two disagreed on screen.
    const provider = newProvider();
    await provider.open();

    const target = GENESIS_SEGMENTS.find((segment) => {
      const ref = segmentRef(segment, 'genesis');
      return ref.chapterStart === ref.chapterEnd && ref.verseEnd - ref.verseStart >= 2;
    });
    expect(target, 'no multi-verse segment in Genesis under this profile').toBeTruthy();
    const ref = segmentRef(target!, 'genesis');

    await provider.createEntry({
      title: 'One verse of it',
      anchors: [
        {
          kind: 'scripture',
          book: 'genesis',
          chapterStart: ref.chapterStart,
          verseStart: ref.verseStart + 1,
          chapterEnd: ref.chapterStart,
          verseEnd: ref.verseStart + 1,
        },
      ],
    });

    renderBook('genesis', provider);
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    const link = passageLink('genesis', target!.id);
    await waitFor(() => expect(link).toHaveTextContent('1 journal entry'));
  });

  it('counts an entry once even when it anchors to the same passage twice', async () => {
    const provider = newProvider();
    await provider.open();

    const target = GENESIS_SEGMENTS[3];
    const ref = segmentRef(target, 'genesis');
    await provider.createEntry({
      title: 'Anchored twice',
      anchors: [
        { kind: 'scripture', ...ref },
        // The same range again, this time also carrying an outline id.
        { kind: 'scripture', ...ref, outlineEntryId: target.id },
      ],
    });

    renderBook('genesis', provider);
    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    const link = passageLink('genesis', target.id);
    await waitFor(() => expect(link).toHaveTextContent('1 journal entry'));
  });

  it('summarises the journal for the book once storage has been read', async () => {
    const provider = newProvider();
    await provider.open();
    await provider.createEntry({
      title: 'Sunday morning',
      anchors: [{ kind: 'scripture', ...segmentRef(GENESIS_SEGMENTS[0], 'genesis') }],
    });

    renderBook('genesis', provider);

    // Announced, not silent: the summary is a live status, not a hidden change.
    const status = await screen.findByRole('status');
    await waitFor(() => expect(status).toHaveTextContent('1 journal entry in Genesis.'));
  });

  it('says the journal could not be read rather than showing it as empty', async () => {
    render(
      <StorageContextProvider provider={new UnopenableProvider('journey-bookview-broken')}>
        <BookView bookId="genesis" />
      </StorageContextProvider>,
    );

    await screen.findByRole('heading', { level: 1, name: 'Genesis' });

    // An unreadable journal is not an empty one, and the difference matters:
    // "no entries yet" would invite the reader to conclude their notes are gone.
    const status = await screen.findByRole('status');
    await waitFor(() => expect(status).toHaveTextContent(/could not be opened/));
    expect(status).not.toHaveTextContent('No journal entries in Genesis yet.');

    // The book is still fully browsable; only the counts are in doubt.
    expect(passageLinks()).toHaveLength(GENESIS_SEGMENTS.length);
  });

  it('says plainly when a book id is unknown, and offers the way back', async () => {
    renderBook('narnia');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Book not found');
    expect(screen.getByText(/There is no book called/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to the list of books/ })).toHaveAttribute(
      'href',
      '#/browse',
    );
  });
});
