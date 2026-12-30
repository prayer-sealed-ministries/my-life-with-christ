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

import { useId, useMemo, useState } from 'react';

import { Link } from '../app/router';
import { useStorage, useStorageQuery } from '../app/storage';
import { Button, EmptyState, LiveRegion, Spinner, Tag } from '../components/ui';
import { KIND_LABELS } from '../export/context';
import { exportReminder } from '../export/reminder';
import { formatDay, formatMonth, localDate } from '../lib/dates';
import { KIND_COUNT_WORDS, KIND_TAB_LABELS } from '../lib/entry-kinds';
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
    KIND_LABELS[entry.kind] ?? entry.kind,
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
        <span className={`mt-1 block text-sm text-ink-soft ${WRAP}`}>
          {meta.join(' · ')}
        </span>
        {preview ? (
          <span className={`mt-2 block text-sm text-ink-muted ${WRAP}`}>
            {preview}
          </span>
        ) : null}
        {entry.forDescendants ? (
          <span className="mt-2 block">
            {/* Text, not a colour swatch: the flag has to survive a greyscale
                print and a screen reader alike. */}
            <Tag>For my family</Tag>
          </span>
        ) : null}
    </>
  );

  const card = 'block rounded-card border border-line bg-surface p-4 transition-colors';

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
    <div className="mb-6 rounded-card border border-amber-400 bg-amber-50 p-4 dark:border-amber-600/70 dark:bg-amber-950/40">
      <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
        Back up your journal
      </p>
      <p className="mt-1 text-sm text-amber-900 dark:text-amber-100">{message}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          to={{ name: 'data' }}
          className={`${LINK_BUTTON} bg-amber-900 text-white hover:bg-amber-800 dark:bg-amber-100 dark:text-amber-950 dark:hover:bg-surface`}
        >
          Export my journal
        </Link>
        <Button onClick={onDismiss}>Dismiss</Button>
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
    Read first, then delete.

    The entries are read back before they go, because an undo has to restore
    what was there — the same id, the same timestamps, the same anchors — and
    after `deleteEntry` there is nothing left to read. `putEntries` writes them
    verbatim, so Undo restores the entry rather than a copy of it.

    Anything that cannot be read is not deleted. Deleting an entry that could
    not be held would be a delete with no undo, offered under a banner that
    says there is one.
  */
  const deleteSelected = async () => {
    if (deleting) return;
    setDeleting(true);
    setFailure('');
    try {
      const ids = [...selected];
      const held: Entry[] = [];
      for (const id of ids) {
        const entry = await storage.getEntry(id);
        if (entry) held.push(entry);
      }
      for (const entry of held) await storage.deleteEntry(entry.id);
      rememberDeleted(held);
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
      await storage.putEntries(batch.entries);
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
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">My Journal</h1>
      <p className="measure mt-2 text-ink-soft">
        Everything you have written, newest first.
      </p>

      <div className="mt-4">
        <Link
          to={{ name: 'newEntry' }}
          className={`${LINK_BUTTON} w-full border border-accent bg-accent text-accent-ink hover:bg-accent-hover sm:w-auto`}
        >
          New sermon note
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
              Undo is available until you reload or close the app.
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
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Show">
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
      ) : null}

      {/*
        Selecting, and the confirm that follows it.

        Two steps, both on the page, like the editor's own delete.
        `window.confirm` blocks the whole tab and reads badly on a phone.
      */}
      {!loading && entries.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {!selecting ? (
            <Button size="compact" onClick={() => setSelecting(true)}>
              Select entries
            </Button>
          ) : confirming ? (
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

      {/* Sort, beside the search box: both narrow or reorder the same list,
          and a reader looking for one will be looking at the other. */}
      {!loading && entries.length > 0 && tab !== 'drafts' ? (
        <div className="mt-4">
          <label htmlFor={sortId} className="text-sm font-medium text-ink-soft">
            Sort
          </label>
          <select
            id={sortId}
            value={sort}
            onChange={(event) => setSort(event.target.value as JournalSort)}
            className={CONTROL}
          >
            {JOURNAL_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {!loading && entries.length > 0 && tab !== 'drafts' ? (
        <div className="mt-4">
          <label htmlFor={searchId} className="text-sm font-medium text-ink-soft">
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
          <p className="mt-1 text-xs text-ink-muted">
            Your own writing, and any notes your church provided. For Scripture
            and topics, use Search.
          </p>
        </div>
      ) : null}

      <div className="mt-6">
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
                to={{ name: 'newEntry' }}
                className="underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                a new sermon note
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
                            ? ` · ${KIND_LABELS[draft.form.kind as Entry['kind']] ?? draft.form.kind}`
                            : ''}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )
          : null}

        {tab === 'drafts' ? null : years.map((year) => (
          <section key={year.key} className="mt-8 first:mt-0">
            <h2 className="border-b border-line pb-1 font-serif text-xl font-semibold">
              {year.label}
            </h2>
            {year.months.map((month) => (
              <section key={month.key} className="mt-5">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                  {month.label}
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
