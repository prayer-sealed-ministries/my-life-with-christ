/**
 * Narrowing the journal: which kind, and which words.
 *
 * A pure decision, separated from the view for the usual reason — the
 * interesting cases here are about counting and about what "no results" means,
 * and neither needs a rendered page to be sure of.
 *
 * The matching is `ownText`/`providedText` from `provided-notes.ts`, the same
 * pair the Search view uses. Two notions of "does this entry match" would
 * disagree eventually, and the disagreement would look like a missing entry.
 */

import { ENTRY_KINDS } from './entry-kinds';
import { matchedOnlyInProvided, ownText, providedText } from './provided-notes';
import type { Entry, EntryKind } from '../types';

/** The tab a reader is on: a kind, everything, or the unfinished. */
export type JournalTab = EntryKind | 'all' | 'drafts';

/**
 * The order the list is in.
 *
 * Newest first is the default and stays the default: the entry somebody wants
 * next is almost always the one they just made. The other two exist because
 * the companion has them and one journal is written in both — and because
 * "oldest first" is the order the exported book reads in, so somebody checking
 * their own story against it should be able to see it that way here.
 */
export type JournalSort = 'newest' | 'oldest' | 'title';

export const JOURNAL_SORTS: Array<{ value: JournalSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'title', label: 'By title' },
];

/**
 * Sort a list that is already newest-first.
 *
 * `listEntries` hands back newest first, with its own tie-break; this never
 * re-derives that. "Oldest" is the reverse of what arrived rather than a
 * second comparator, so the two can never disagree about two entries on the
 * same day — which is exactly where a re-derived tie-break drifts.
 */
export function sortJournal(entries: Entry[], sort: JournalSort): Entry[] {
  if (sort === 'newest') return entries;
  if (sort === 'oldest') return [...entries].reverse();
  return [...entries].sort((a, b) => {
    const left = (a.title || '').trim();
    const right = (b.title || '').trim();
    // Untitled entries keep their date order rather than clumping at the top:
    // an empty string sorts before everything, which would bury them.
    if (!left && !right) return 0;
    if (!left) return 1;
    if (!right) return -1;
    return left.localeCompare(right, undefined, { sensitivity: 'base' });
  });
}

export interface JournalTabCount {
  tab: JournalTab;
  /** How many entries this tab would show, ignoring the search box. */
  count: number;
}

/**
 * The tabs to offer, with their counts.
 *
 * "All" is always first and always there, even for an empty journal — it is
 * the state the view is in, and a tab strip that disappears when the last
 * entry of a kind is deleted would move everything else sideways under the
 * reader's finger.
 *
 * Every other tab exists only if the journal actually holds that kind. That is
 * what makes retired kinds behave: somebody with Bible readings still gets a
 * Bible reading tab, and somebody who never wrote one never sees it. A fixed
 * list of three would have hidden a whole kind of writing behind "All".
 *
 * Canonical order, not frequency. A list that reorders itself as you write is
 * a list you have to read every time.
 */
export function journalTabs(entries: Entry[], draftCount = 0): JournalTabCount[] {
  const counts = new Map<EntryKind, number>();
  for (const entry of entries) {
    counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  }
  return [
    { tab: 'all' as const, count: entries.length },
    ...ENTRY_KINDS.filter((kind) => counts.has(kind)).map((kind) => ({
      tab: kind as JournalTab,
      count: counts.get(kind) ?? 0,
    })),
    // Unfinished writing is still writing. Always offered, even at zero, so
    // the strip does not move under a reader's finger when the last draft is
    // finished — and so somebody who left something half-written knows where
    // it went.
    { tab: 'drafts' as const, count: draftCount },
  ];
}

export interface JournalMatches {
  entries: Entry[];
  /**
   * Entries that matched only because a church's handout did.
   *
   * Carried out rather than hidden, so the view can say so. An entry surfaced
   * because somebody else's outline matched is not an answer to "where did I
   * write that", and presenting it as one wastes a reader's time twice.
   */
  providedOnly: Set<string>;
  /** How many the kind alone would have shown, before the words narrowed it. */
  inTab: number;
}

/** The query length below which searching would return nearly everything. */
export const MIN_QUERY = 2;

/**
 * The entries to show, for a tab and a query.
 *
 * Order is the caller's: this never sorts. The timeline groups by month and
 * the grouping has to see the same list, in the same order, that the count
 * describes.
 */
export function filterJournal(entries: Entry[], tab: JournalTab, query: string): JournalMatches {
  const inTab =
    tab === 'all' || tab === 'drafts' ? entries : entries.filter((entry) => entry.kind === tab);
  const needle = query.trim().toLowerCase();
  if (needle.length < MIN_QUERY) {
    return { entries: inTab, providedOnly: new Set(), inTab: inTab.length };
  }

  const providedOnly = new Set<string>();
  const matches = inTab.filter((entry) => {
    if (ownText(entry).includes(needle)) return true;
    if (providedText(entry).includes(needle)) {
      providedOnly.add(entry.id);
      return true;
    }
    return false;
  });
  // Belt to the braces above: the same question, asked through the shared
  // helper, so the two can never answer differently.
  for (const entry of matches) {
    if (matchedOnlyInProvided(entry, needle)) providedOnly.add(entry.id);
  }
  return { entries: matches, providedOnly, inTab: inTab.length };
}
