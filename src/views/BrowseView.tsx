/**
 * Browse the Bible: all 66 books, in canonical order.
 *
 * Every book is listed whether or not the outline layer has anything to say
 * about it. The product promise is that any passage can be reached and written
 * against, and that starts with never hiding a book from the list.
 *
 * The outline entry count is shown only when there is one, rather than being
 * gated on a profile flag. `refs-only` ships no outline layer at all, so the
 * count is zero there and the phrase simply does not appear; that also holds
 * for any future book the outlines do not reach.
 */

import { useId, useMemo, useRef, useState } from 'react';

import { Spinner } from '../components/ui';
import { canonBooks } from '../app/data';
import { useSections } from '../app/sections';
import { Link, useRouter } from '../app/router';
import { parseReferenceQuery, refLabel } from '../lib/search';
import { passageRouteFor } from '../lib/passage-route';
import { Button, EmptyState, Field, LiveRegion } from '../components/ui';

/** A number is never shown without its noun, and never with the wrong one. */
function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Match on the display name and the id both, so "1 sam", "1sam" and "1-samuel"
 * all find 1 Samuel. Punctuation and spacing are stripped from both sides
 * because nobody types "song-of-solomon" the way the data spells it.
 */
function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const TOTAL = canonBooks.length;

export default function BrowseView() {
  // The book list itself comes from versification and needs nothing here; the
  // outline-entry count beside each book is a fact about the divisions, so
  // this is where browsing starts paying for them.
  // Named `divisions`, because `sections` in this file already means the two
  // testament groupings the book list is rendered in.
  const divisions = useSections();
  const [filter, setFilter] = useState('');
  const headingId = useId();
  const searchRef = useRef<HTMLFormElement>(null);
  const { navigate } = useRouter();

  const needle = normalize(filter);
  const matched = useMemo(
    () =>
      needle
        ? canonBooks.filter((book) => normalize(`${book.name} ${book.id}`).includes(needle))
        : canonBooks,
    [needle],
  );

  const sections = [
    { key: 'OT', label: 'Old Testament', books: matched.filter((book) => book.testament === 'OT') },
    { key: 'NT', label: 'New Testament', books: matched.filter((book) => book.testament === 'NT') },
  ];

  /*
    What was typed, read as a reference.

    "John 3" and "1 Sam 17:4" are how people say where they are, and this
    field used to answer both with "no book matches" — it compared the text
    with book NAMES, and a name never has a number after it. The same parser
    the search box uses answers it here, so one spelling cannot work in one
    place and fail in the other.
  */
  const typedRef = useMemo(() => {
    // Only when a PLACE was named, not merely a book. "1 Samuel" is already
    // served by the list below — one tap on the book — and offering "Go to
    // 1 Samuel 1" beside it would be two answers to one question, with the
    // wrong one first.
    const cleaned = filter.trim().replace(/[.,]$/, '');
    if (!/\d\s*$/.test(cleaned)) return null;
    return parseReferenceQuery(cleaned);
  }, [filter]);

  // After every hook, so the hook order cannot change between renders. The
  // list of 66 books is versification and is ready immediately; what waits is
  // the outline-entry count printed beside each one.
  if (!divisions) return <Spinner label="Loading" />;

  // Filtering a list is a silent change for anyone not watching it happen, so
  // the result is announced politely rather than left to be discovered.
  //
  // Keyed on the normalized needle, not on the raw text: "!!!" normalizes away
  // to nothing and every book is still shown, and announcing "66 books match
  // “!!!”" would describe a filter that never ran.
  const announcement = needle
    ? `${countLabel(matched.length, 'book matches', 'books match')} “${filter.trim()}”.`
    : `Showing all ${TOTAL} books.`;

  /**
   * Clearing unmounts the button that was just pressed, which drops focus to
   * the document body and loses a keyboard user's place entirely. Focus goes
   * back to the field the filter belongs to instead. `Field` owns its input's
   * id and forwards no ref, so the input is reached through the wrapper.
   */
  function clearFilter() {
    setFilter('');
    searchRef.current?.querySelector('input')?.focus();
  }

  return (
    <>
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">The Bible</h1>
      <p className="measure mt-2 text-ink-soft">
        All {TOTAL} books, in canonical order. Open a book to read a passage and write about it.
      </p>

      {/*
        Topics, at the top, where somebody looking for them will be.

        The owner's decision of 2026-12-30 moved Topics off the primary
        navigation and into the Bible — four labels is what that row fits, and
        Topics is a way into Scripture rather than a destination somebody heads
        straight for. "Inside Bible" is only true if it can be seen on arrival,
        so this sits above the book list rather than below sixty-six rows.

        A link rather than a card: the page's own subject is the books, and a
        second large target at the top would argue with that.
      */}
      <p className="mt-4">
        <Link
          to={{ name: 'topics' }}
          className="inline-flex min-h-11 items-center rounded-control font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Scripture by topic
          <span aria-hidden="true" className="ml-1">
            →
          </span>
        </Link>
        <span className="measure block text-sm text-ink-soft">
          Forty themes, each gathering the passages that speak to it.
        </span>
      </p>

      <form
        ref={searchRef}
        role="search"
        className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          // Enter on a reference goes there. Enter on a book name does not
          // guess: a filter showing one book is not the same as having chosen
          // it, and opening something the reader did not pick is worse than
          // doing nothing.
          if (typedRef) navigate(passageRouteFor(typedRef, divisions));
        }}
      >
        <Field
          label="Find a book, or type a reference"
          hint="A name like &ldquo;John&rdquo;, or a place like &ldquo;John 3&rdquo; or &ldquo;1 Sam 17:4&rdquo;."
          type="search"
          autoComplete="off"
          enterKeyHint={typedRef ? 'go' : 'search'}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="flex-1"
        />
        {filter ? (
          <Button type="button" onClick={clearFilter}>
            Clear
          </Button>
        ) : null}
      </form>

      {/*
        The reference, offered as a place to go rather than acted on silently.

        A link, so it can be opened in a new tab, read out as a destination,
        and reached by anyone who would never press Enter in a search field.
      */}
      {typedRef ? (
        <p className="mt-3">
          <Link
            to={passageRouteFor(typedRef, divisions)}
            className="inline-flex min-h-11 items-center rounded-control border border-accent bg-accent px-4 font-medium text-accent-ink transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Go to {refLabel(typedRef)}
          </Link>
        </p>
      ) : null}

      <LiveRegion message={announcement} />

      {matched.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={`No book matches “${filter.trim()}”.`}>
            <p>Try part of a book name, such as “john” or “1 sam”.</p>
          </EmptyState>
        </div>
      ) : (
        sections.map((section) =>
          section.books.length === 0 ? null : (
            <section
              key={section.key}
              aria-labelledby={`${headingId}-${section.key}`}
              className="mt-8"
            >
              <h2
                id={`${headingId}-${section.key}`}
                className="font-serif text-xl font-semibold text-ink"
              >
                {section.label}
                {/* The space is written out: Tailwind's margin is not read aloud. */}
                {needle ? (
                  <>
                    {' '}
                    <span className="text-sm font-normal text-ink-soft">
                      ({countLabel(section.books.length, 'book', 'books')})
                    </span>
                  </>
                ) : null}
              </h2>

              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {section.books.map((book) => (
                  <li key={book.id}>
                    <Link
                      to={{ name: 'book', bookId: book.id }}
                      className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-control border border-line bg-surface px-3 py-2.5 text-ink transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <span className="font-medium">{book.name}</span>
                      {/* Separates the name from the counts when the link is
                          read aloud as one string. `sr-only` is absolutely
                          positioned, so it does not sit in the flex row. */}
                      <span className="sr-only">, </span>
                      <span className="text-sm text-ink-soft">
                        {countLabel(book.chapters, 'chapter', 'chapters')}
                        {divisions.entryCountFor(book.id) > 0
                          ? `, ${countLabel(divisions.entryCountFor(book.id), 'outline entry', 'outline entries')}`
                          : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ),
        )
      )}
    </>
  );
}
