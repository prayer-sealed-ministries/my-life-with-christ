/**
 * A thousand entries, and every one of them findable.
 *
 * Two questions, both the owner's, both answered by measurement rather than by
 * reasoning about the code:
 *
 *   1. Does search cover what somebody would search BY — a title, a word they
 *      wrote, a passage, a topic, a speaker, a tag?
 *   2. Does it still answer at a thousand entries, and does it return all of
 *      them rather than the first fifty?
 *
 * The 50 was real and it was not a rendering detail: `searchJournal` was
 * called with `limit: 50`, so the fifty-first match did not exist as far as the
 * view was concerned, and the heading counted the capped list. A journal is
 * meant to be a lifetime; the fifty-first Sunday is not a corner case.
 */

import { describe, expect, it } from 'vitest';

import { searchJournal } from './journal-search';
import type { Entry } from '../types';

/** One ordinary entry, with every searchable field carrying something. */
function entry(index: number, overrides: Partial<Entry> = {}): Entry {
  const year = 2016 + (index % 10);
  return {
    id: `e${index}`,
    kind: 'sermon',
    title: `Sunday ${index}`,
    date: `${year}-03-${String((index % 28) + 1).padStart(2, '0')}`,
    anchors: [],
    scriptureRefs: [],
    notes: 'The shepherd goes after the one that wandered off.',
    reflection: '',
    prayer: undefined,
    links: [],
    tags: ['sunday'],
    speaker: 'Pastor Whitfield',
    place: 'First Baptist',
    sermonSeries: 'The Gospel of Luke',
    forDescendants: false,
    visibility: 'private',
    createdAt: `${year}-03-01T10:00:00.000Z`,
    updatedAt: `${year}-03-01T10:00:00.000Z`,
    ...overrides,
  } as Entry;
}

const THOUSAND: Entry[] = Array.from({ length: 1_000 }, (_, index) => entry(index));

describe('what a search can be made of', () => {
  const journal: Entry[] = [
    entry(0, { id: 'by-title', title: 'The Prodigal Son' }),
    entry(1, { id: 'by-word', notes: 'He was moved with compassion and ran to him.' }),
    entry(2, {
      id: 'by-passage',
      title: 'Untitled',
      notes: 'Nothing here names it.',
      anchors: [
        {
          kind: 'scripture',
          book: 'luke',
          chapterStart: 15,
          verseStart: 11,
          chapterEnd: 15,
          verseEnd: 32,
        },
      ],
    }),
    entry(3, {
      id: 'by-typed-reference',
      title: 'A reference typed by hand',
      notes: 'Nothing here names it either.',
      scriptureRefs: ['Philippians 4:6'],
    }),
    entry(4, {
      id: 'by-topic',
      title: 'Untitled too',
      notes: 'The topic is attached, not written.',
      anchors: [{ kind: 'topic', topicId: 'grief' }],
    }),
    entry(5, { id: 'by-speaker', speaker: 'Pastor Alvarez' }),
    entry(6, { id: 'by-tag', tags: ['baptism'] }),
    entry(7, { id: 'by-place', place: 'Hillside Chapel' }),
    entry(8, { id: 'by-series', sermonSeries: 'Letters to the Churches' }),
  ];

  const found = (query: string) => searchJournal(query, journal).map((hit) => hit.entry.id);

  it('finds an entry by its title', () => {
    expect(found('prodigal')).toContain('by-title');
  });

  it('finds an entry by a word inside it', () => {
    expect(found('compassion')).toContain('by-word');
  });

  it('finds an entry by a passage it is anchored to but never names', () => {
    expect(found('Luke 15')).toContain('by-passage');
  });

  it('finds an entry by a reference the reader typed', () => {
    expect(found('Philippians 4')).toContain('by-typed-reference');
  });

  it('finds an entry by a topic it is filed under', () => {
    expect(found('grief')).toContain('by-topic');
  });

  it('finds an entry by its speaker', () => {
    expect(found('Alvarez')).toContain('by-speaker');
  });

  it('finds an entry by a tag', () => {
    expect(found('baptism')).toContain('by-tag');
  });

  it('finds an entry by the place and by the series', () => {
    expect(found('Hillside')).toContain('by-place');
    expect(found('Letters to the Churches')).toContain('by-series');
  });
});

describe('a thousand entries', () => {
  it('returns every match, not the first fifty', () => {
    const hits = searchJournal('shepherd', THOUSAND);
    // A floor: a search that matched a handful would make the assertion below
    // true for the wrong reason.
    expect(THOUSAND.length).toBe(1_000);
    expect(hits).toHaveLength(1_000);
  });

  it('still honours an explicit limit, because the caller may want one', () => {
    expect(searchJournal('shepherd', THOUSAND, { limit: 10 })).toHaveLength(10);
  });

  it('answers in a reasonable time', () => {
    const started = performance.now();
    const hits = searchJournal('shepherd wandered', THOUSAND);
    const elapsed = performance.now() - started;
    expect(hits.length).toBe(1_000);
    // Generous, because this runs on whatever CI gives it. The point is the
    // order of magnitude: a whole-journal scan of a thousand entries is tens
    // of milliseconds, not seconds, and nothing here needs an index.
    expect(elapsed).toBeLessThan(3_000);
  });

  it('ranks a title match above a body match, at scale', () => {
    const journal = [...THOUSAND, entry(1_000, { id: 'titled', title: 'The shepherd himself' })];
    expect(searchJournal('shepherd', journal)[0].entry.id).toBe('titled');
  });

  it('narrows by kind and by year without losing the rest of the matches', () => {
    const byYear = searchJournal('shepherd', THOUSAND, { year: '2016' });
    expect(byYear.length).toBeGreaterThan(50);
    expect(byYear.every((hit) => hit.entry.date.startsWith('2016'))).toBe(true);

    const prayers = searchJournal('shepherd', THOUSAND, { kinds: ['prayer'] });
    expect(prayers).toHaveLength(0);
  });
});
