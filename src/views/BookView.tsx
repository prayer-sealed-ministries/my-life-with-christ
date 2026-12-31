/**
 * One book, as a complete list of journalable passages.
 *
 * `segmentsForBook` returns a gapless run: outline-backed passages where the
 * outlines cover the text, and `uncovered` spans where they do not. Both kinds
 * render as the same link to the same passage view, because a reader who opens
 * Genesis 35 and finds no way to write a note has hit a product bug, not a data
 * limitation. The uncovered rows are labelled in words — the lighter styling is
 * a hint, never the carrier of the meaning.
 *
 * Nothing here assumes the outline layer exists. Under `refs-only` there are no
 * outline entries at all: every segment is a whole chapter, `segmentTitle` hands
 * back the reference, `intro` is empty, and `series` is absent. Each is guarded
 * on the data itself rather than branched on a profile flag, with one exception
 * — the muted treatment for an uncovered row, which only means anything when
 * there are covered rows to contrast it with.
 */

import { Fragment, useMemo } from 'react';

import { hasOutlines, versification } from '../app/data';
import { useSections, type Sections } from '../app/sections';
import { Link } from '../app/router';
import { useStorage, useStorageQuery } from '../app/storage';
import { EmptyState, Spinner, Tag } from '../components/ui';
import { BookTopicList } from '../components/TopicChips';
import { topicsForBook } from '../lib/topic-index';
import { BOOK_NAMES } from '../lib/canon';
import { segmentRef } from '../lib/passages';
import { passageRouteFor } from '../lib/passage-route';
import { entriesAnchoredTo } from '../lib/journal-search';
import type { Entry, PassageSegment } from '../types';

/** Stable identity for the page's initial (empty) read. */
const NO_ENTRIES: Entry[] = [];

function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function SegmentItem({
  segment,
  bookId,
  journalCount,
  sections,
}: {
  segment: PassageSegment;
  bookId: string;
  journalCount: number;
  sections: Sections;
}) {
  const { segmentTitle, segmentNote } = sections;
  const title = segmentTitle(segment);
  // Profile-aware wording, and null for an outline-backed passage.
  const note = segmentNote(segment);
  // Only distinguish an uncovered row where there are covered rows to contrast
  // it with. Under `refs-only` every segment is a chapter, and muting all fifty
  // of them would say "something is missing here" about the whole Bible.
  const muted = hasOutlines && segment.kind === 'uncovered';
  // Under `refs-only` the title *is* the reference; do not print it twice.
  const showRef = title !== segment.ref;
  // Absent under `refs-only`, where no outline entry ships at all.
  const series = segment.kind === 'outline' ? segment.entry.series : null;
  const classicStory = segment.kind === 'outline' && segment.entry.classicStory;
  // Built as one list so each chip can carry its own spoken separator. Without
  // one they run together — "Series: MiracleClassic story".
  const tags = [
    series ? `Series: ${series}` : null,
    classicStory ? 'Classic story' : null,
    journalCount > 0 ? countLabel(journalCount, 'journal entry', 'journal entries') : null,
  ].filter((label): label is string => label !== null);

  return (
    <li>
      <Link
        to={{ name: 'passage', bookId, segmentId: segment.id }}
        // A row in a contents list, not a card. Matthew alone has 153 of these,
        // and a border and a radius around each one put 153 boxes on a page whose
        // job is to be read down. The list rule below separates them for a
        // fraction of the ink, which is what makes the BSB headings read as part
        // of the Bible rather than as application chrome.
        //
        // An uncovered span keeps its distinction, carried by the muted title
        // and by `note` below rather than by a dashed box — never by colour
        // alone, since the note says it in words.
        className="block min-h-11 px-3 py-3 transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <span
          className={`block font-medium ${
            muted ? 'text-ink-soft' : 'text-ink'
          }`}
        >
          {title}
        </span>

        {/* The row is read aloud as one string, and without punctuation the
            title runs straight into the reference — "Creation Story Days
            1-6Genesis 1". `sr-only` is absolutely positioned, so the separator
            never affects the layout. */}
        {showRef ? (
          <>
            <span className="sr-only">, </span>
            <span className="mt-0.5 block text-sm text-ink-soft">
              {segment.ref}
            </span>
          </>
        ) : null}

        {/* Under `refs-only` every segment is uncovered, so the same sentence
            on all fifty rows says nothing. It is stated once above the list
            instead; here it earns its place by marking the exceptions. */}
        {note && hasOutlines ? (
          <>
            <span className="sr-only">, </span>
            <span className="mt-0.5 block text-sm text-ink-soft">{note}</span>
          </>
        ) : null}

        {tags.length > 0 ? (
          <span className="mt-2 flex flex-wrap gap-1.5">
            {tags.map((label) => (
              <Fragment key={label}>
                <span className="sr-only">, </span>
                <Tag>{label}</Tag>
              </Fragment>
            ))}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function NotFound({ bookId }: { bookId: string }) {
  return (
    <>
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Book not found</h1>
      <div className="mt-4">
        <EmptyState title={`There is no book called “${bookId}”.`}>
          <p>
            <Link
              to={{ name: 'browse' }}
              className="underline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Back to the list of books
            </Link>
          </p>
        </EmptyState>
      </div>
    </>
  );
}

export default function BookView({ bookId }: { bookId: string }) {
  // Browsing a book IS the divisions, so this is one of the surfaces that
  // legitimately waits for them.
  const sections = useSections();
  // Explicitly optional: the id comes from the URL and may be anything.
  const name: string | undefined = BOOK_NAMES[bookId];
  const segments = useMemo(() => sections?.segmentsForBook(bookId) ?? [], [bookId, sections]);
  /*
    How many chapters this book has, from versification rather than from the
    outline layer — the list of chapters must be complete under every data
    profile, including the one that ships no outlines at all.
  */
  const chapterCount = versification[bookId]?.length ?? 0;
  // Empty under `refs-only`, where the author's prose is not in the build.
  const intro = sections?.outlineBooksById.get(bookId)?.intro ?? '';
  const bookTopics = useMemo(() => topicsForBook(bookId), [bookId]);

  // A journal that could not be opened must never be reported as an empty one;
  // private browsing and blocked site data both land here.
  const { error: storageError } = useStorage();

  // One indexed read for the whole book; matched to segments below.
  const { data: entries, loading } = useStorageQuery(
    (storage) => storage.listEntries({ books: [bookId] }),
    [bookId],
    NO_ENTRIES,
  );

  /*
   * How many entries each segment's page will actually list.
   *
   * This used to key entries by their exact verse range, mirroring the storage
   * primitive the passage view then used. Both were wrong in the same way: a
   * note anchored to John 15:5 counted for no segment unless a segment
   * happened to be exactly John 15:5, so the book page could say "no entries"
   * about a passage the reader had written on.
   *
   * Now it asks the same question the passage page answers — does any anchor
   * OVERLAP this segment — through the one shared predicate. The two surfaces
   * cannot disagree, because they are the same function.
   *
   * Still one read for the whole book. This is segments × entries-in-this-book
   * of pure arithmetic, which is nothing next to the round trips it replaces:
   * a long book has 80+ segments, and 80 queries for an already-indexed read is
   * what makes a phone feel broken in a pew.
   */
  const countsBySegment = useMemo(() => {
    const counts = new Map<string, number>();
    for (const segment of segments) {
      // entriesAnchoredTo counts an entry once however many of its anchors
      // overlap, which is what a reader means by "how many entries".
      counts.set(segment.id, entriesAnchoredTo(entries, segmentRef(segment, bookId)).length);
    }
    return counts;
  }, [entries, segments, bookId]);

  /*
   * The wait, placed after every hook so the hook order never changes.
   *
   * Before the not-found check, and that order matters: without the divisions
   * a book has no segments, and "not found" would be the wrong answer to
   * "not yet".
   */
  if (!sections) return <Spinner label="Loading" />;
  if (!name || segments.length === 0) return <NotFound bookId={bookId} />;

  const paragraphs = intro.split(/\n{2,}/).map((text) => text.trim()).filter(Boolean);

  const journalSummary = storageError
    ? `${storageError} Entry counts may be missing.`
    : loading
      ? 'Checking your journal…'
      : entries.length === 0
        ? `No journal entries in ${name} yet.`
        : `${countLabel(entries.length, 'journal entry', 'journal entries')} in ${name}.`;

  return (
    <>
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">{name}</h1>

      {paragraphs.length > 0 ? (
        <div className="mt-4 space-y-3 text-ink-soft">
          {paragraphs.map((text, index) => (
            <p key={index} className="leading-relaxed">
              {text}
            </p>
          ))}
        </div>
      ) : null}

      {/* Every topic touching any part of this book, with how much of it is
          here. Independent of the outline layer by design. */}
      <BookTopicList topics={bookTopics} headingId="book-topics" />

      {/*
        Every chapter, as a number you can press.

        A book's passages are the outline's divisions, and under `public` a
        long book has eighty of them — so "open 1 Samuel 17" meant reading a
        list looking for the one whose range covers it. The numbers are the
        index a reader already has in their head; each lands on whichever
        passage holds that chapter's first verse, which under `refs-only` is
        the chapter itself.
      */}
      <h2 id="chapters" className="mt-8 font-serif text-xl font-semibold">
        Chapters{' '}
        <span className="text-sm font-normal text-ink-soft">
          ({countLabel(chapterCount, 'chapter', 'chapters')})
        </span>
      </h2>
      <ul aria-labelledby="chapters" className="mt-3 flex flex-wrap gap-2">
        {Array.from({ length: chapterCount }, (_, index) => index + 1).map((chapter) => (
          <li key={chapter}>
            <Link
              to={passageRouteFor({ book: bookId, chapterStart: chapter, verseStart: 1 }, sections)}
              aria-label={`${name} ${chapter}`}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-control border border-line bg-surface px-3 text-ink tabular-nums transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {chapter}
            </Link>
          </li>
        ))}
      </ul>

      <h2 id="passages" className="mt-8 font-serif text-xl font-semibold">
        Passages{' '}
        <span className="text-sm font-normal text-ink-soft">
          ({countLabel(segments.length, 'passage', 'passages')})
        </span>
      </h2>

      {/* A visible status line rather than a hidden one: the count is useful to
          everyone, and role="status" announces it once it has been read. A
          storage failure is reported in this same region rather than a second
          one, so it is announced once; the red is redundant to the words. */}
      <p
        role="status"
        className={`mt-1 text-sm ${
          storageError
            ? 'text-red-800 dark:text-red-300'
            : 'text-ink-soft'
        }`}
      >
        {journalSummary}
      </p>

      {/* The per-row version of this belongs on the exceptions. With no outline
          layer there are no exceptions, so the promise is made once, here. */}
      {hasOutlines ? null : (
        <p className="mt-1 text-sm text-ink-soft">
          Open any chapter to read it and add your own note.
        </p>
      )}

      <ul aria-labelledby="passages" className="mt-4 divide-y divide-line border-y border-line">
        {segments.map((segment) => (
          <SegmentItem
            sections={sections}
            key={segment.id}
            segment={segment}
            bookId={bookId}
            journalCount={countsBySegment.get(segment.id) ?? 0}
          />
        ))}
      </ul>
    </>
  );
}
