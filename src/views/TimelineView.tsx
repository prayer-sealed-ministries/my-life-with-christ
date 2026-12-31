/**
 * The journal, newest first.
 *
 * This is the view the whole product points at. The most recent writing is at
 * the top, because the entry somebody wants next is almost always the one they
 * just made — the long view of a life lived in order is what the exported book
 * is for. Two things live here and nowhere else.
 *
 * First, the export reminder. Browser storage is not a backup, and the app has
 * to say so — but never while someone is writing. The timeline is the moment a
 * person is looking back rather than composing, so the banner surfaces here.
 *
 * Second, fast capture. Most sermon notes are typed on a phone, in a pew, in the
 * first thirty seconds of a sermon. "New sermon note" is a full-width target at
 * the top of the page for exactly that reason.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { Link } from '../app/router';
import { useStorage, useStorageQuery } from '../app/storage';
import { Button, EmptyState, LiveRegion, Spinner, Tag } from '../components/ui';
import { exportReminder } from '../export/reminder';
import { formatDay, formatMonth, localDate } from '../lib/dates';
import { ENTRY_KIND_LABELS, KIND_COUNT_WORDS, KIND_TAB_LABELS } from '../lib/entry-kinds';
import {
  filterJournal,
  journalTabs,
  JOURNAL_SORTS,
  MIN_QUERY,
  sortJournal,
  type JournalSort,
  type JournalTab,
} from '../lib/journal-filter';
import {
  deletedMessage,
  forgetDeleted,
  peekDeleted,
  rememberDeleted,
  takeDeleted,
} from '../lib/recently-deleted';
import { markdownToPlainText } from '../lib/markdown';
import { RECENTLY_DELETED_DAYS } from '../storage/semantics';
import { CONTROL } from '../components/styles';
import type { Entry, EntryDraft } from '../types';

/**
 * A focus ring named against the page, not against the control.
 *
 * The global rule in index.css draws focus in currentColor, which is right for
 * ordinary text but wrong for a filled control: a control whose own ink matches
 * the page behind it draws a ring nobody can see (2.4.7). The accent button's
 * ink is accent-ink, which is very nearly the page colour in one theme or the
 * other, so the controls here name `ink` — which contrasts with the page in
 * both themes by construction.
 */
const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** Long unbroken text — a pasted URL in a title or a note — must wrap, not scroll the page. */
const WRAP = 'break-words';

/** First line or so of the notes, flattened for a one-glance preview. */
function excerpt(text: string, limit = 140): string {
  // Through the Markdown reader rather than straight off the string: a preview
  // is one line of plain words, and "**He opened by saying**" should read as
  // words, not as punctuation. The stored field is untouched; only this glance.
  const flat = markdownToPlainText(text).replace(/\s+/g, ' ').trim();
  if (flat.length <= limit) return flat;
  return `${flat.slice(0, limit).trimEnd()}…`;
}

interface MonthGroup {
  /** Unique across the whole list. See the note in groupByMonth. */
  key: string;
  /** What decides whether the next entry joins this group. */
  bucket: string;
  label: string;
  entries: Entry[];
}

interface YearGroup {
  key: string;
  bucket: string;
  label: string;
  months: MonthGroup[];
}

/**
 * Group chronological entries into years and months.
 *
 * An entry whose date is missing or is not a calendar day — which an import from
 * another version could produce — is not dropped; it collects under "Undated" so
 * nothing written can silently vanish. Its own stored date still shows verbatim
 * on the row, so the record is visible even when it cannot be grouped.
 *
 * The React key is the group's position as well as its bucket, because an
 * undated run is not necessarily contiguous: a stored date of "" sorts before
 * every real date and one of "unknown" sorts after, so "Undated" can legitimately
 * open twice in one list. Keying on the bucket alone collides, and React's answer
 * to a collision is to duplicate or omit a child — which would lose an entry.
 */
function groupByMonth(entries: Entry[]): YearGroup[] {
  const years: YearGroup[] = [];

  for (const entry of entries) {
    const dated = localDate(entry.date) !== null;
    const yearBucket = dated ? entry.date.slice(0, 4) : 'undated';
    const monthBucket = dated ? entry.date.slice(0, 7) : 'undated';

    let year = years.at(-1);
    if (!year || year.bucket !== yearBucket) {
      year = {
        key: `${yearBucket}#${years.length}`,
        bucket: yearBucket,
        label: dated ? yearBucket : 'Undated',
        months: [],
      };
      years.push(year);
    }

    let month = year.months.at(-1);
    if (!month || month.bucket !== monthBucket) {
      month = {
        key: `${monthBucket}#${year.key}#${year.months.length}`,
        bucket: monthBucket,
        // An undated group can hold several different unreadable dates, so it
        // takes fixed wording rather than the first entry's raw string.
        label: dated ? formatMonth(entry.date) : 'No date recorded',
        entries: [],
      };
      year.months.push(month);
    }

    month.entries.push(entry);
  }

  return years;
}

const LINK_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 text-sm font-medium transition-colors ${FOCUS}`;

function EntryRow({
  entry,
  selecting,
  selected,
  onToggle,
}: {
  entry: Entry;
  selecting: boolean;
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  // An unknown kind falls back to the raw value: an entry written by a newer
  // version should still say what it is rather than losing the field.
  const meta = [
    ENTRY_KIND_LABELS[entry.kind] ?? entry.kind,
    formatDay(entry.date),
    entry.speaker,
    entry.place,
  ].filter((part): part is string => Boolean(part));
  const preview = excerpt(entry.notes);

  const body = (
    <>
        <span className={`block font-medium text-ink ${WRAP}`}>
          {entry.title || 'Untitled entry'}
        </span>
        {/*
          The facts on one line, with the mark beside them.

          Kind, date, speaker and place is easily three lines on a phone, and
          "For my family" was a fourth — so two cards with everything filled in
          were taller than the screen the owner asked to see two cards on. The
          line ends in an ellipsis rather than wrapping; the entry itself is one
          tap away and carries all of it.
        */}
        <span className="mt-1 flex items-start gap-2 text-sm text-ink-soft">
          <span className={`min-w-0 flex-1 line-clamp-1 ${WRAP}`}>{meta.join(' · ')}</span>
          {entry.forDescendants ? (
            /* Text, not a colour swatch: the flag has to survive a greyscale
               print and a screen reader alike. */
            <Tag>For my family</Tag>
          ) : null}
        </span>
        {preview ? (
          /*
            One line of the entry, not however many it happens to run to.

            A card is a way back into an entry, not a reading of it. The first
            line of a sermon note can be three lines long on a phone, and two
            such cards were taller than the screen — so the owner's measure
            (two entries without scrolling) failed on the entries most worth
            seeing. `line-clamp` ends it with an ellipsis rather than cutting
            mid-word, and the whole card still opens the whole entry.

            Measured at 390x844 with the export reminder showing: two cards
            end at 782px of the 787px the bottom bar leaves.
          */
          <span className={`mt-1 line-clamp-1 text-sm text-ink-muted ${WRAP}`}>
            {preview}
          </span>
        ) : null}

    </>
  );

  const card = 'block rounded-card border border-line bg-surface p-3 transition-colors';

  /*
    While selecting, the card is a checkbox and not a link.

    Not a link WITH a checkbox beside it: a row that both opens an entry and
    ticks it is a row where the wrong one happens, and on a phone the two
    targets would be a few millimetres apart. The whole card is the label, so
    the target is the card.
  */
  if (selecting) {
    return (
      <li>
        <label className={`${card} flex cursor-pointer items-start gap-3 hover:bg-raised`}>
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggle(entry.id)}
            className="mt-1 size-5 shrink-0"
          />
          <span className="min-w-0 flex-1">{body}</span>
        </label>
      </li>
    );
  }

  return (
    <li>
      <Link to={{ name: 'entry', id: entry.id }} className={`${card} hover:bg-raised ${FOCUS}`}>
        {body}
      </Link>
    </li>
  );
}

function ExportReminderBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    /*
      Every word of the warning, in less of the screen.

      Not one syllable is cut: this is the sentence the whole export promise
      rests on. What changed is the room around it — the padding, the gap
      before the buttons, and the buttons' own width — because on a phone this
      banner was 390px tall and stood between a reader and their journal.
    */
    <div className="mb-4 rounded-card border border-amber-400 bg-amber-50 p-3 dark:border-amber-600/70 dark:bg-amber-950/40">
      <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
        Back up your journal
      </p>
      <p className="mt-1 text-xs leading-relaxed text-amber-900 dark:text-amber-100">{message}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link
          to={{ name: 'data' }}
          className={`${LINK_BUTTON} px-3 text-xs bg-amber-900 text-white hover:bg-amber-800 dark:bg-amber-100 dark:text-amber-950 dark:hover:bg-surface`}
        >
          Export my journal
        </Link>
        <Button size="compact" className="px-3 text-xs" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </div>
  );
}

/**
 * What a screen reader is told about the list, in one sentence.
 *
 * It has to describe the list actually on screen. Announcing "48 entries"
 * while a filter shows three is the kind of thing only a sighted reader can
 * catch, and it is the reason this is a function with its own tests rather
 * than a template literal in the middle of a view.
 */
/**
 * What an empty result says, when the journal itself is not empty.
 *
 * Built from the counting words rather than the type name: a label is "Sermon
 * Notes" and a count is "7 sermon notes", and running the two together gave
 * "None of your 7 sermon notes entries", which is both wrong and slightly
 * insulting to read.
 */
function noMatchMessage(inTab: number, tab: JournalTab): string {
  if (inTab === 0) {
    return tab === 'all'
      ? 'You have not written anything yet.'
      : tab === 'drafts'
        ? 'Nothing is unfinished.'
        : `You have not written any ${KIND_COUNT_WORDS[tab].many} yet.`;
  }
  const what =
    tab === 'all' || tab === 'drafts'
      ? inTab === 1
        ? 'entry'
        : 'entries'
      : inTab === 1
        ? KIND_COUNT_WORDS[tab].one
        : KIND_COUNT_WORDS[tab].many;
  // "None of your 1 sermon note matches" / "None of your 7 sermon notes match".
  return `None of your ${inTab} ${what} ${inTab === 1 ? 'matches' : 'match'} those words.`;
}

function countMessage(shown: number, total: number, tab: JournalTab, query: string): string {
  const noun = (n: number) => (n === 1 ? 'entry' : 'entries');
  if (tab === 'all' && query.trim().length < MIN_QUERY) {
    return `${total} ${noun(total)} in your journal.`;
  }
  return `Showing ${shown} of ${total} ${noun(total)}.`;
}

/*
  The fade over a sliding row's edge, in two layers.

  The first version was one layer of the page colour, and it was invisible:
  the tab underneath is a near-white card on a near-white page, so washing the
  page colour over it changes nothing a reader can see. Measured on the built
  app — the last column of pixels differed from the page background by under
  one part in a hundred.

  So the wash is paired with a shade drawn from the ink colour, which is dark
  in the light theme and light in the dark one. The wash softens the clipped
  words; the shade is what says there is more that way. Both end at a
  transparent version of their own colour rather than at `transparent`, which
  is transparent BLACK and greys the middle of a gradient on its way there.
*/
const EDGE_FADE = {
  right: [
    'linear-gradient(to left, var(--app) 10%, color-mix(in srgb, var(--app), transparent 100%))',
    'linear-gradient(to left, color-mix(in srgb, var(--ink), transparent 80%), color-mix(in srgb, var(--ink), transparent 100%))',
  ].join(', '),
  left: [
    'linear-gradient(to right, var(--app) 10%, color-mix(in srgb, var(--app), transparent 100%))',
    'linear-gradient(to right, color-mix(in srgb, var(--ink), transparent 80%), color-mix(in srgb, var(--ink), transparent 100%))',
  ].join(', '),
};

export default function TimelineView() {
  const { settings, updateSettings, storage, touch } = useStorage();
  const { data: entries, loading } = useStorageQuery<Entry[]>(
    (storage) => storage.listEntries(),
    [],
    [],
  );
  const [dismissed, setDismissed] = useState(false);
  const [tab, setTab] = useState<JournalTab>('all');
  const [sort, setSort] = useState<JournalSort>('newest');
  const [query, setQuery] = useState('');
  const sortId = useId();
  const searchId = useId();
  const moreActionsId = useId();
  const moreActionsRef = useRef<HTMLButtonElement>(null);
  const [moreActions, setMoreActions] = useState(false);

  /*
    Which way there are more tabs, for the fade painted over the row below.

    Measured from the element rather than guessed from the count: how many
    tabs fit depends on the reader's text size, which no breakpoint knows.
  */
  const tabRowRef = useRef<HTMLDivElement>(null);
  const [tabEdges, setTabEdges] = useState({ left: false, right: false });
  const measureTabEdges = useCallback(() => {
    const row = tabRowRef.current;
    if (!row) return;
    const ahead = row.scrollWidth - row.clientWidth - row.scrollLeft;
    setTabEdges((current) => {
      const next = { left: row.scrollLeft > 1, right: ahead > 1 };
      return current.left === next.left && current.right === next.right ? current : next;
    });
  }, []);

  useEffect(() => {
    measureTabEdges();
    const row = tabRowRef.current;
    if (!row || typeof ResizeObserver !== 'function') return;
    // The row's own size changes with the reader's text size, and its content
    // changes as kinds are written for the first time.
    const observer = new ResizeObserver(measureTabEdges);
    observer.observe(row);
    return () => observer.disconnect();
  });

  /*
    Escape closes the small menu and hands the keyboard back to the button.

    On the document rather than on the menu: a key listener on a plain
    container promises an interactivity it does not have, and Escape has to
    work from whichever item inside it has focus.
  */
  useEffect(() => {
    if (!moreActions) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMoreActions(false);
      moreActionsRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [moreActions]);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [undoable, setUndoable] = useState(() => peekDeleted());
  const [failure, setFailure] = useState('');

  const { data: drafts } = useStorageQuery<EntryDraft[]>(
    (storage) => storage.listDrafts(),
    [],
    [],
  );
  const tabs = useMemo(() => journalTabs(entries, drafts.length), [entries, drafts.length]);
  const matched = useMemo(() => filterJournal(entries, tab, query), [entries, tab, query]);
  const shown = useMemo(
    () => ({ ...matched, entries: sortJournal(matched.entries, sort) }),
    [matched, sort],
  );

  /*
    A tab that disappears takes the reader with it.
    
    Deleting the last prayer removes the Prayer tab, and a reader left standing
    on it would see an empty list with no way to tell whether their journal was
    empty or their filter was. So the view falls back to All rather than
    rendering a selection that no longer exists.
  */
  const activeTab = tabs.some((option) => option.tab === tab) ? tab : 'all';

  const years = useMemo(() => groupByMonth(shown.entries), [shown.entries]);

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
    setConfirming(false);
  };

  /*
    Set aside, not destroyed.

    Deleting puts an entry in Recently Deleted: the words, the id, the
    timestamps and the anchors all stay exactly as they were, and `deletedAt`
    is the only thing that changes. Undo stays what it was, an immediate way
    back that needs no screen, and it clears that same field.

    All of the ticked entries or none of them. `setDeletedAt` is one
    transaction, so anything that cannot be read stops the whole delete: a
    delete with no undo, offered under a banner promising one, is worse than a
    delete that did not happen.
  */
  const deleteSelected = async () => {
    if (deleting) return;
    setDeleting(true);
    setFailure('');
    try {
      rememberDeleted(await storage.setDeletedAt([...selected], new Date().toISOString()));
      setUndoable(peekDeleted());
      stopSelecting();
      touch();
    } catch {
      setFailure('Nothing was deleted. Your journal is unchanged.');
    } finally {
      setDeleting(false);
    }
  };

  const undo = async () => {
    const batch = takeDeleted();
    setUndoable(null);
    if (!batch) return;
    try {
      await storage.setDeletedAt(batch.entries.map((entry) => entry.id), null);
      touch();
    } catch {
      // Put it back on offer rather than swallowing it: the entries are still
      // in memory, and a reader who sees the banner return knows to try again.
      rememberDeleted(batch.entries, batch.at);
      setUndoable(peekDeleted());
      setFailure('That could not be put back. Try Undo again.');
    }
  };
  const reminder = exportReminder(settings, entries.length);
  const showReminder = !loading && reminder.show && !dismissed;

  const dismiss = () => {
    // Hide it immediately; the write is what makes it stay hidden. If the write
    // fails the banner simply returns next visit, which is the safe direction.
    setDismissed(true);
    void updateSettings({ reminderDismissedAt: new Date().toISOString() }).catch(() => {});
  };

  return (
    <div>
      {/*
        The heading and the way in share one row, and the subtitle is gone.

        Measured on an iPhone 12 at normal text: the first entry used to start
        951px down a 844px screen, so a reader arriving at their own journal
        saw none of it. A title, a sentence under it restating the sort order,
        a full-width button, two rows of tabs, a Select button, and a labelled
        Sort and Search stacked one above the other came first. Every one of
        those is still here; they are arranged to leave room for the thing the
        page is for.
      */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-xl font-semibold sm:text-2xl">My Journal</h1>
        {/* "New entry", everywhere, and it opens the choice rather than a
            sermon: the owner's rule of 2026-12-31. */}
        <Link
          to={{ name: 'write' }}
          className={`${LINK_BUTTON} border border-accent bg-accent text-accent-ink hover:bg-accent-hover`}
        >
          New entry
        </Link>
      </div>

      {/*
        Filters, not tabs in the ARIA sense.

        They look like tabs and they behave like a set of choices over one
        list, which is what `aria-pressed` says. The tab role carries a
        keyboard contract — arrow keys move between tabs, Tab leaves the strip
        — and claiming it without honouring it is worse for a screen-reader
        user than not claiming it: the promise is announced and then broken.
      */}
      {/*
        The undo offer.

        It survives moving between screens, because deleting from the editor
        lands the reader here — and it does not survive a reload, which is said
        plainly rather than implied. An offer that quietly expires is worse
        than one that never appeared.
      */}
      {undoable ? (
        <div className="mt-4 rounded-card border border-line-strong bg-raised p-4">
          <p className="text-sm text-ink">
            {deletedMessage(undoable.entries.length)}{' '}
            <span className="text-ink-soft">
              Undo is available until you reload or close the app. After that,{' '}
              {undoable.entries.length === 1 ? 'it waits' : 'they wait'} in{' '}
              <Link to={{ name: 'recentlyDeleted' }} className="underline focus-visible:outline-2">
                Recently deleted
              </Link>{' '}
              for {RECENTLY_DELETED_DAYS} days.
            </span>
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => void undo()}>
              Undo
            </Button>
            {/*
              "Keep deleted", not "Dismiss".

              The export reminder on this same screen already has a Dismiss
              button, and two controls with one name is ambiguous for everyone
              — a screen-reader user hears "Dismiss, button" twice with
              nothing to tell them apart, and a test asking for "Dismiss"
              matched one or two of them depending on which banner happened to
              be up. It also says what it does: the entry stays gone.
            */}
            <Button
              variant="ghost"
              onClick={() => {
                forgetDeleted();
                setUndoable(null);
              }}
            >
              Keep deleted
            </Button>
          </div>
        </div>
      ) : null}

      {failure ? (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
          {failure}
        </p>
      ) : null}

      {!loading && entries.length > 0 ? (
        /*
          One line, scrolled sideways rather than wrapped.

          Five tabs wrap to two rows on a phone and cost 48px of the screen the
          list needs. `overflow-x-auto` on this row only — the page itself must
          never scroll sideways, which `reflow.spec.ts` holds at 320px.
        */
        <div className="relative -mx-5 mt-2">
          <div
            ref={tabRowRef}
            className="flex gap-2 overflow-x-auto px-5 pb-1"
            role="group"
            aria-label="Show"
            onScroll={measureTabEdges}
          >
          {tabs.map((option) => {
            const selected = option.tab === activeTab;
            const label =
              option.tab === 'all'
                ? 'All'
                : option.tab === 'drafts'
                  ? 'Drafts'
                  : // Plural, because a tab names a collection rather than a
                    // single entry: "Prayers", not "Prayer".
                    KIND_TAB_LABELS[option.tab];
            return (
              <Button
                key={option.tab}
                variant={selected ? 'primary' : 'secondary'}
                size="compact"
                className="shrink-0"
                aria-pressed={selected}
                onClick={() => setTab(option.tab)}
              >
                {/* The count is part of the name a screen reader reads out, so
                    it is plain text rather than a styled span nobody hears. */}
                {label} ({option.count})
              </Button>
            );
          })}
          </div>
          {/*
            A fade over whichever edge still has tabs behind it.

            The row slides rather than wrapping, and the only thing saying so
            was a tab clipped at the screen edge — which reads as a layout
            fault rather than an invitation. Painted over the row rather than
            behind it, because each tab carries its own background and would
            hide a background gradient entirely.

            Shown only while there is something that way, so it never promises
            a tab that is not there. Hidden from assistive technology: the
            tabs themselves are all in the accessibility tree whatever the
            scroll position, and a fade is a fact about pixels.
          */}
          {tabEdges.left ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-8"
              style={{ backgroundImage: EDGE_FADE.left }}
            />
          ) : null}
          {tabEdges.right ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8"
              style={{ backgroundImage: EDGE_FADE.right }}
            />
          ) : null}
        </div>
      ) : null}

      {/*
        Selecting, and the confirm that follows it.

        Two steps, both on the page, like the editor's own delete.
        `window.confirm` blocks the whole tab and reads badly on a phone.
      */}
      {!loading && entries.length > 0 && selecting ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {confirming ? (
            <>
              <p className="text-sm text-ink">
                Delete {selected.size === 1 ? 'this entry' : `these ${selected.size} entries`}?
              </p>
              <Button variant="danger" disabled={deleting} onClick={() => void deleteSelected()}>
                {deleting ? 'Deleting…' : 'Yes, delete'}
              </Button>
              <Button disabled={deleting} onClick={() => setConfirming(false)}>
                Keep them
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="danger"
                size="compact"
                disabled={selected.size === 0}
                onClick={() => setConfirming(true)}
              >
                Delete {selected.size > 0 ? `(${selected.size})` : ''}
              </Button>
              <Button size="compact" onClick={stopSelecting}>
                Cancel
              </Button>
              {/* Said out loud, because a count a reader can only get by
                  counting ticks is a count they will not get. */}
              <LiveRegion
                message={
                  selected.size === 0
                    ? 'No entries selected.'
                    : `${selected.size} selected.`
                }
              />
            </>
          )}
        </div>
      ) : null}

      {/*
        Search and sort on one row, with everything rarer behind the ⋯.

        They were stacked, each with its label above it and a two-line note
        under the search box: 150px of chrome between the tabs and the list.
        Both labels are still real `<label>` elements and still visible —
        shrunk, not hidden, because a control named only by a placeholder is
        the thing this repository's a11y pass exists to forbid.

        What the note said has moved to Help, under My Journal: the search
        covers your own writing and any provided notes, and Scripture and
        topics are what the Search view is for.
      */}
      {!loading && entries.length > 0 && tab !== 'drafts' ? (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-40">
            <label htmlFor={searchId} className="block text-xs font-medium text-ink-soft">
              Search your journal
            </label>
            <input
              id={searchId}
              type="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="mt-1 block w-full min-w-0 max-w-full min-h-11 rounded-control border border-line-strong bg-surface px-3 py-2 text-base text-ink"
            />
          </div>
          <div className="min-w-0 shrink-0">
            <label htmlFor={sortId} className="block text-xs font-medium text-ink-soft">
              Sort
            </label>
            <select
              id={sortId}
              value={sort}
              onChange={(event) => setSort(event.target.value as JournalSort)}
              className={`${CONTROL} mt-1 w-auto`}
            >
              {JOURNAL_SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {/*
            The rarely-used actions, one tap away rather than on the page.

            A disclosure rather than a menu role: there is no menu keyboard
            contract to honour here, and claiming one without honouring it is
            worse for a screen-reader user than not claiming it. `aria-expanded`
            says what this does, and Escape closes it.
          */}
          {!selecting ? (
            <div className="relative shrink-0 self-end">
              <Button
                ref={moreActionsRef}
                size="compact"
                aria-expanded={moreActions}
                aria-controls={moreActionsId}
                aria-label="More actions"
                className="min-h-11"
                onClick={() => setMoreActions((open) => !open)}
              >
                <span aria-hidden="true">⋯</span>
              </Button>
              {moreActions ? (
                <div
                  id={moreActionsId}
                  role="group"
                  aria-label="More actions"
                  className="absolute right-0 z-10 mt-1 w-44 rounded-card border border-line bg-surface p-1 shadow-lg"
                >
                  <Button
                    variant="ghost"
                    className="w-full justify-start"
                    onClick={() => {
                      setMoreActions(false);
                      setSelecting(true);
                    }}
                  >
                    Select entries
                  </Button>
                  <Link
                    to={{ name: 'recentlyDeleted' }}
                    className={`${LINK_BUTTON} w-full justify-start text-ink-soft hover:bg-raised hover:text-ink`}
                  >
                    Recently deleted
                  </Link>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4">
        {/* Both regions are rendered unconditionally: a live region inserted at
            the same moment its text arrives is not reliably announced. It has to
            be there first, empty, and then change. The reminder gets its own
            rather than being folded into the count, so dismissing it does not
            re-announce the count as a side effect. */}
        <LiveRegion message={showReminder ? `Back up your journal. ${reminder.message}` : ''} />

        {showReminder ? (
          <ExportReminderBanner message={reminder.message} onDismiss={dismiss} />
        ) : null}

        {loading ? <Spinner label="Loading your journal" /> : null}

        <LiveRegion
          message={loading ? '' : countMessage(shown.entries.length, entries.length, activeTab, query)}
        />

        {!loading && entries.length > 0 && shown.entries.length === 0 ? (
          <EmptyState title="Nothing here matches">
            <p>{noMatchMessage(shown.inTab, activeTab)}</p>
            {/* The way out, said rather than left to be worked out. An empty
                list with no explanation reads as a lost journal. */}
            <p className="mt-2">
              <Button
                variant="ghost"
                size="compact"
                onClick={() => {
                  setTab('all');
                  setQuery('');
                }}
              >
                Show everything
              </Button>
            </p>
          </EmptyState>
        ) : null}

        {!loading && entries.length === 0 ? (
          <EmptyState title="Nothing written yet">
            <p>
              Your first note can be three words typed during a sermon. Start with{' '}
              <Link
                to={{ name: 'write' }}
                className="underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                a new entry
              </Link>
              , or write against a passage from{' '}
              <Link
                to={{ name: 'browse' }}
                className="underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                the Bible
              </Link>
              .
            </p>
            {/* The one place this is most wanted. Somebody looking at an empty
                journey is exactly the person with a folder of sermon notes
                already written somewhere else. */}
            <p className="mt-2">
              Already have notes elsewhere?{' '}
              <Link
                to={{ name: 'import' }}
                className="underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Import them from a document
              </Link>
              .
            </p>
            {/* Deleting the last entry empties the page and takes the ⋯ menu
                with it, so the way back has to be here too. */}
            <p className="mt-2">
              Deleted something you want back? Look in{' '}
              <Link
                to={{ name: 'recentlyDeleted' }}
                className="underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Recently deleted
              </Link>
              .
            </p>
          </EmptyState>
        ) : null}

        {/*
          Unfinished writing, in its own tab.

          It stays on Home as well — "Continue writing" is how most people
          come back to a half-written note, and taking it away to put it in a
          tab would move it further from where they left off, not closer. This
          is the place to find the ones that are not the most recent.
        */}
        {!loading && tab === 'drafts'
          ? drafts.length === 0
            ? (
                <EmptyState title="Nothing is unfinished">
                  <p>A note you start and leave will wait for you here.</p>
                </EmptyState>
              )
            : (
                <ul className="space-y-3">
                  {drafts.map((draft) => (
                    <li key={draft.id}>
                      <Link
                        to={{ name: 'newEntry', draft: draft.id }}
                        className={`block rounded-card border border-line bg-surface p-4 transition-colors hover:bg-raised ${FOCUS}`}
                      >
                        <span className={`block font-medium text-ink ${WRAP}`}>
                          {draft.form?.title?.trim() || 'Untitled draft'}
                        </span>
                        <span className="mt-1 block text-sm text-ink-soft">
                          Unfinished
                          {draft.form?.kind
                            ? ` · ${ENTRY_KIND_LABELS[draft.form.kind as Entry['kind']] ?? draft.form.kind}`
                            : ''}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )
          : null}

        {/*
          One heading per month, carrying its year.

          It used to be a year heading with a rule under it and a month
          heading under that — two lines and 50px of a phone screen to say
          "December 2026", repeated for every month in the same year. The
          grouping is unchanged; what a reader sees is the month they are
          looking at, named in full.
        */}
        {tab === 'drafts' ? null : years.map((year) => (
          <section key={year.key} className="mt-6 first:mt-0">
            <h2 className="sr-only">{year.label}</h2>
            {year.months.map((month) => (
              <section key={month.key} className="mt-5 first:mt-0">
                <h3 className="border-b border-line pb-1 font-serif text-base font-semibold">
                  {month.label}
                  {year.label === 'Undated' ? '' : ` ${year.label}`}
                </h3>
                <ul className="mt-2 space-y-3">
                  {month.entries.map((entry) => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      selecting={selecting}
                      selected={selected.has(entry.id)}
                      onToggle={toggle}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
