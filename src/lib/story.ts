/**
 * Continue this story: one entry that follows on from another.
 *
 * ONE FIELD, ONE DIRECTION
 *
 * The later entry holds the id of the earlier one, in `continues`. The earlier
 * entry holds nothing. "Continued in" is worked out by looking for entries that
 * point here, because two fields can disagree with each other and one cannot.
 * So one entry may have several follow-ups, and a follow-up may have its own.
 *
 * NEVER A LOOP
 *
 * In the app a loop cannot be made: a link is set only when an entry is
 * created, and nothing can already continue an entry that did not exist. A
 * saved entry can drop its link and never point it somewhere else
 * (`applyPatch` holds that). What is left is a file: one edited by hand, or one
 * joined to a journal that already holds the other half. `withoutLoops` is
 * asked about every entry that arrives, and leaves off the link that would
 * close the circle. The entry itself is always kept.
 *
 * A LINK TO SOMETHING THAT IS NOT HERE IS NOT A MISTAKE
 *
 * The earlier entry may be in Recently Deleted, or in the half of the journal
 * that was not exported. The id is kept, the screen says the entry is not
 * here, and if it comes back the link works again.
 */

import type { Entry } from '../types';

type Linked = Pick<Entry, 'continues' | '_unmigrated'>;

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/**
 * The entry this one continues, if it continues one.
 *
 * Also read from `_unmigrated`, which is where a version of this app from
 * before the feature put it when it imported a linked entry. The link has to
 * come back when that phone is updated, not only when the file is read again.
 */
export function storyLink(entry: Linked): string | undefined {
  if (entry.continues !== undefined) return text(entry.continues);
  return text(entry._unmigrated?.continues);
}

/** The same entry, continuing `earlier`, or nothing when that is null. */
export function withStoryLink<T extends Linked>(entry: T, earlier: string | null): T {
  const { continues: _link, _unmigrated: carried, ...rest } = entry;
  const next = { ...rest } as T;
  if (carried !== undefined) {
    if (text(carried.continues) === undefined) next._unmigrated = carried;
    else {
      const { continues: _older, ...others } = carried;
      if (Object.keys(others).length > 0) next._unmigrated = others;
    }
  }
  if (earlier !== null) next.continues = earlier;
  return next;
}

/** Who continues whom, the other way round. Order follows the list given. */
export function followUps<T extends Linked>(entries: readonly T[]): Map<string, T[]> {
  const later = new Map<string, T[]>();
  for (const entry of entries) {
    const earlier = storyLink(entry);
    if (earlier === undefined) continue;
    const known = later.get(earlier);
    if (known) known.push(entry);
    else later.set(earlier, [entry]);
  }
  return later;
}

/** Where a link that would have closed a loop is kept, so nothing is dropped unseen. */
export const REFUSED_LINK = 'continuesRefused';

function leadsTo(from: string, target: string, links: ReadonlyMap<string, string>): boolean {
  const seen = new Set<string>();
  for (let at: string | undefined = from; at !== undefined && !seen.has(at); at = links.get(at)) {
    if (at === target) return true;
    seen.add(at);
  }
  return false;
}

/**
 * The arriving entries, minus any link that would close a circle.
 *
 * `settled` is what is already in the journal and is never changed. Links are
 * taken in order, so the same file always gives the same answer, which is what
 * lets a second import of it recognise its own entries.
 */
export function withoutLoops(
  arriving: readonly Entry[],
  settled: readonly Entry[] = [],
): { entries: Entry[]; refused: Entry[] } {
  const links = new Map<string, string>();
  for (const entry of settled) {
    const earlier = storyLink(entry);
    if (earlier !== undefined) links.set(entry.id, earlier);
  }
  const refused: Entry[] = [];
  const entries = arriving.map((entry) => {
    const earlier = storyLink(entry);
    if (earlier === undefined) return entry;
    if (!leadsTo(earlier, entry.id, links)) {
      links.set(entry.id, earlier);
      return entry;
    }
    refused.push(entry);
    const unlinked = withStoryLink(entry, null);
    return { ...unlinked, _unmigrated: { ...unlinked._unmigrated, [REFUSED_LINK]: earlier } };
  });
  return { entries, refused };
}

/** An id, as it was before an import had to give the entry a new one. */
const originalId = (id: string | undefined): string | undefined => id?.split('~conflict-')[0];

/**
 * Do these two copies of one entry continue the same thing?
 *
 * Not simply the same id. When an import keeps both versions of the earlier
 * entry, the arriving one gets a new id and the link follows it; and a link
 * that would have closed a loop is kept off to one side. Read again, the same
 * file still says what it always said, and calling that a difference would
 * leave a duplicate of the later entry on every import.
 */
export function continuesTheSame(a: Entry, b: Entry): boolean {
  const said = (entry: Entry) =>
    originalId(storyLink(entry) ?? text(entry._unmigrated?.[REFUSED_LINK]));
  return said(a) === said(b);
}

/** The entry with every trace of its link removed, for comparing the rest. */
export function withoutStory(entry: Entry): Entry {
  const bare = withStoryLink(entry, null);
  if (text(bare._unmigrated?.[REFUSED_LINK]) === undefined) return bare;
  const { [REFUSED_LINK]: _refused, ...others } = bare._unmigrated!;
  const { _unmigrated: _carried, ...rest } = bare;
  return Object.keys(others).length > 0 ? { ...rest, _unmigrated: others } : rest;
}
