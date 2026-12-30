/**
 * Which tabs appear, and what the words narrow to.
 *
 * The cases worth being sure of are about counting and about what an empty
 * result means — a tab that vanishes under a reader's finger, a kind of
 * writing hidden behind "All", a count that describes a different list from
 * the one on screen.
 */

import { describe, expect, it } from 'vitest';

import { filterJournal, journalTabs, MIN_QUERY, sortJournal } from './journal-filter';
import { examinedAtLeast } from '../testing/floor';
import type { Entry, EntryKind } from '../types';

let seq = 0;
function entry(kind: EntryKind, fields: Partial<Entry> = {}): Entry {
  seq += 1;
  return {
    id: `fictional-${seq}`,
    kind,
    title: `Fictional ${kind} ${seq}`,
    date: '2026-10-11',
    notes: '',
    reflection: '',
    prayer: '',
    place: '',
    speaker: '',
    sermonSeries: '',
    tags: [],
    links: [],
    anchors: [],
    scriptureRefs: [],
    forDescendants: false,
    visibility: 'private',
    createdAt: '2026-10-11T00:00:00.000Z',
    updatedAt: '2026-10-11T00:00:00.000Z',
    ...fields,
  } as Entry;
}

describe('which tabs appear', () => {
  it('always offers All, even for an empty journal', () => {
    // Drafts are always offered too, even at zero, so the strip does not move
    // under a reader's finger when the last one is finished.
    expect(journalTabs([])).toEqual([
      { tab: 'all', count: 0 },
      { tab: 'drafts', count: 0 },
    ]);
  });

  it('offers a tab only for a kind the journal actually holds', () => {
    const tabs = journalTabs([entry('sermon'), entry('sermon'), entry('prayer')]);
    expect(tabs.map((t) => t.tab)).toEqual(['all', 'sermon', 'prayer', 'drafts']);
    expect(tabs.map((t) => t.count)).toEqual([3, 2, 1, 0]);
  });

  it('offers a retired kind when somebody wrote one', () => {
    // The reason the list is derived rather than fixed at three: a journal
    // with Bible readings in it must not hide a whole kind behind "All".
    const tabs = journalTabs([entry('reading'), entry('reflection')]);
    expect(tabs.map((t) => t.tab)).toEqual(['all', 'reading', 'reflection', 'drafts']);
  });

  it('keeps canonical order, not the order they were written', () => {
    const tabs = journalTabs([entry('letter'), entry('prayer'), entry('sermon')]);
    expect(tabs.map((t) => t.tab)).toEqual(['all', 'sermon', 'prayer', 'letter', 'drafts']);
  });

  it('counts every entry exactly once', () => {
    const journal = [entry('sermon'), entry('prayer'), entry('prayer'), entry('reading')];
    const tabs = journalTabs(journal);
    const all = tabs.find((t) => t.tab === 'all')!.count;
    const summed = tabs
      .filter((t) => t.tab !== 'all' && t.tab !== 'drafts')
      .reduce((n, t) => n + t.count, 0);
    expect(all).toBe(journal.length);
    expect(summed, 'the per-kind counts do not add up to the whole journal').toBe(all);
    examinedAtLeast(tabs.length, 4, 'tabs produced');
  });
});

describe('what the words narrow to', () => {
  const sermon = entry('sermon', { title: 'The prodigal son', notes: 'He ran to meet him.' });
  const prayer = entry('prayer', { title: 'For Tuesday', prayer: 'For a quiet heart.' });
  const journal = [sermon, prayer];

  it('shows the whole tab when the query is too short to mean anything', () => {
    for (const query of ['', ' ', 'a']) {
      const result = filterJournal(journal, 'all', query);
      expect(result.entries, `"${query}" narrowed the list`).toHaveLength(2);
      expect(result.inTab).toBe(2);
    }
    expect(MIN_QUERY).toBe(2);
  });

  it('narrows by the words, inside the tab', () => {
    expect(filterJournal(journal, 'all', 'prodigal').entries).toEqual([sermon]);
    expect(filterJournal(journal, 'prayer', 'prodigal').entries).toEqual([]);
    expect(filterJournal(journal, 'prayer', 'quiet').entries).toEqual([prayer]);
  });

  it('reports what the tab held before the words narrowed it', () => {
    // So the view can say "none of your 12 sermons" rather than "none of 0",
    // which reads as an empty journal.
    const result = filterJournal(journal, 'sermon', 'nothingmatchesthis');
    expect(result.entries).toEqual([]);
    expect(result.inTab).toBe(1);
  });

  it('searches what a reader wrote, not only the title', () => {
    expect(filterJournal(journal, 'all', 'ran to meet').entries).toEqual([sermon]);
    expect(filterJournal(journal, 'all', 'quiet heart').entries).toEqual([prayer]);
  });

  it('says when an entry came back only because a handout matched', () => {
    const handout = entry('sermon', {
      title: 'Sunday',
      notes: 'My own words.',
      sourceMaterial: {
        format: 'markdown',
        filename: 'fictional.md',
        importedAt: '2026-10-11T00:00:00.000Z',
        parserVersion: 1,
        body: 'A phrase only the church wrote.',
      },
    } as Partial<Entry>);

    const result = filterJournal([handout], 'all', 'only the church');
    expect(result.entries).toEqual([handout]);
    expect(result.providedOnly.has(handout.id)).toBe(true);

    // And not flagged when the reader's own words are the reason.
    const own = filterJournal([handout], 'all', 'my own words');
    expect(own.entries).toEqual([handout]);
    expect(own.providedOnly.size).toBe(0);
  });

  it('never reorders what it is given', () => {
    // The timeline groups by month; a filter that sorted would make the count
    // describe a different list from the one on screen.
    const many = [entry('sermon'), entry('prayer'), entry('sermon'), entry('reflection')];
    expect(filterJournal(many, 'all', '').entries).toEqual(many);
    expect(filterJournal(many, 'sermon', '').entries).toEqual([many[0], many[2]]);
  });
});

describe('the order the list is in', () => {
  const a = entry('sermon', { title: 'Beta' });
  const b = entry('prayer', { title: 'Alpha' });
  const c = entry('reflection', { title: '' });
  const newestFirst = [a, b, c];

  it('leaves newest first exactly as it arrived', () => {
    // `listEntries` already sorts, with its own tie-break. Re-deriving that
    // here is how two correct-looking comparators come to disagree about two
    // entries written on one Sunday.
    expect(sortJournal(newestFirst, 'newest')).toBe(newestFirst);
  });

  it('reverses for oldest first, rather than sorting again', () => {
    expect(sortJournal(newestFirst, 'oldest')).toEqual([c, b, a]);
  });

  it('sorts by title, and does not bury the untitled', () => {
    const sorted = sortJournal(newestFirst, 'title');
    expect(sorted.map((e) => e.title)).toEqual(['Alpha', 'Beta', '']);
  });

  it('never changes which entries are in the list', () => {
    for (const sort of ['newest', 'oldest', 'title'] as const) {
      const sorted = sortJournal(newestFirst, sort);
      expect(new Set(sorted.map((e) => e.id))).toEqual(new Set(newestFirst.map((e) => e.id)));
      expect(sorted).toHaveLength(newestFirst.length);
    }
  });
});
