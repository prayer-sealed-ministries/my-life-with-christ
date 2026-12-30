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

/** The tab a reader is on: a kind, or everything. */
export type JournalTab = EntryKind | 'all';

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
export function journalTabs(entries: Entry[]): JournalTabCount[] {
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
  const inTab = tab === 'all' ? entries : entries.filter((entry) => entry.kind === tab);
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
