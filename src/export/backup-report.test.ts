/**
 * What a backup check may say, and what it may never say.
 *
 * The thing being guarded is a sentence somebody will act on. "Nothing is
 * missing or damaged" has to be false whenever anything is, and "this file
 * could not be read" has to be distinguishable from "this file holds nothing"
 * — the two look alike on screen and mean opposite things.
 */

import { describe, expect, it } from 'vitest';

import {
  backupVerdict,
  describeBackup,
  SAMPLE_SIZE,
  unreadableBackup,
} from './backup-report';
import type { ParsedImport } from './importer';
import type { Entry } from '../types';

function entry(overrides: Partial<Entry> & { id: string }): Entry {
  return {
    kind: 'sermon',
    title: 'The Beatitudes',
    date: '2026-03-01',
    anchors: [],
    scriptureRefs: [],
    notes: 'Notes.',
    reflection: '',
    links: [],
    tags: [],
    forDescendants: false,
    visibility: 'private',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    ...overrides,
  };
}

const parsed = (overrides: Partial<ParsedImport> = {}): ParsedImport =>
  ({
    source: 'archive',
    entries: [entry({ id: 'a' })],
    drafts: [],
    warnings: [],
    exportedAt: '2026-12-25T09:00:00.000Z',
    ...overrides,
  }) as ParsedImport;

describe('a backup that is fine', () => {
  const report = describeBackup(
    parsed({
      entries: [
        entry({ id: 'a', date: '2024-01-07' }),
        entry({ id: 'b', kind: 'prayer', date: '2026-05-02' }),
        entry({ id: 'c', kind: 'prayer', date: '2025-09-14' }),
      ],
    }),
  );

  it('says so in one sentence', () => {
    expect(backupVerdict(report)).toBe('This backup was read, and nothing is missing or damaged.');
  });

  it('counts what is in it, and says what kind', () => {
    expect(report.entryCount).toBe(3);
    expect(report.draftCount).toBe(0);
    expect(report.byKind).toEqual([
      { kind: 'prayer', count: 2 },
      { kind: 'sermon', count: 1 },
    ]);
  });

  it('says what it covers, from the dates it actually carries', () => {
    expect(report.earliest).toBe('2024-01-07');
    expect(report.latest).toBe('2026-05-02');
  });

  it('shows a few entries, newest first', () => {
    expect(report.sample).toHaveLength(3);
    expect(report.sample[0].date).toBe('2026-05-02');
  });

  it('names the format rather than leaving somebody to guess', () => {
    expect(report.format).toBe('a .zip archive');
    expect(describeBackup(parsed({ source: 'json' })).format).toBe('a journey.json file');
    expect(describeBackup(parsed({ source: 'protected' })).format).toBe(
      'a password-protected transfer',
    );
  });

  it('shows no more than a handful, however big the journal', () => {
    const many = describeBackup(
      parsed({
        entries: Array.from({ length: 200 }, (_, index) =>
          entry({ id: `e${index}`, date: `2026-01-${String((index % 28) + 1).padStart(2, '0')}` }),
        ),
      }),
    );
    expect(many.entryCount).toBe(200);
    expect(many.sample).toHaveLength(SAMPLE_SIZE);
  });
});

describe('a backup with something to know about it', () => {
  it('will not call an empty file fine', () => {
    const report = describeBackup(parsed({ entries: [], drafts: [] }));
    expect(report.readable).toBe(true);
    expect(report.entryCount).toBe(0);
    expect(backupVerdict(report)).toMatch(/something to know/);
    expect(report.concerns.some((c) => c.kind === 'empty' && c.serious)).toBe(true);
  });

  it('says plainly when it holds only part of a journal', () => {
    const report = describeBackup(parsed({ filter: { kinds: ['prayer'] } } as Partial<ParsedImport>));
    const partial = report.concerns.find((c) => c.kind === 'partial');
    expect(partial?.serious).toBe(true);
    expect(partial?.message).toMatch(/partial export/i);
    expect(backupVerdict(report)).toMatch(/something to know/);
  });

  it('mentions an older format without calling it a problem', () => {
    const report = describeBackup(parsed({ migratedFrom: 1 }));
    const note = report.concerns.find((c) => c.kind === 'migrated');
    expect(note?.serious).toBe(false);
    expect(note?.message).toContain('format 1');
    // Still a clean verdict: an old backup that reads is a good backup.
    expect(backupVerdict(report)).toMatch(/nothing is missing or damaged/);
  });

  it('counts entries with no date, and does not alarm about them', () => {
    const report = describeBackup(
      parsed({ entries: [entry({ id: 'a' }), entry({ id: 'b', date: '' })] }),
    );
    const note = report.concerns.find((c) => c.kind === 'undated');
    expect(note?.message).toMatch(/^1 entry has no date/);
    expect(note?.serious).toBe(false);
    expect(report.earliest).toBe('2026-03-01');
  });

  it('counts untitled entries, and says nothing was lost', () => {
    const report = describeBackup(
      parsed({ entries: [entry({ id: 'a', title: '   ' }), entry({ id: 'b' })] }),
    );
    expect(report.concerns.find((c) => c.kind === 'untitled')?.message).toMatch(/1 entry has no title/);
  });

  it('passes on the importer’s own warnings', () => {
    const report = describeBackup(parsed({ warnings: ['A link row had no URL and was dropped.'] }));
    expect(report.concerns.some((c) => c.message === 'A link row had no URL and was dropped.')).toBe(
      true,
    );
  });
});

describe('a file that could not be read', () => {
  it('is never reported as an empty journal', () => {
    const report = unreadableBackup(new Error('Unexpected end of file.'));
    expect(report.readable).toBe(false);
    expect(backupVerdict(report)).toBe('This file could not be read as a backup.');
    expect(report.sample).toHaveLength(0);
    expect(report.concerns[0].serious).toBe(true);
  });

  it('tells somebody to keep a backup that failed its own manifest', () => {
    const integrity = Object.assign(new Error('This backup could not be verified and was not restored.'), {
      name: 'ArchiveIntegrityError',
    });
    const report = unreadableBackup(integrity);
    expect(report.concerns[0].kind).toBe('unverifiable');
    expect(report.concerns[0].message).toMatch(/Keep the file/);
  });

  it('says nothing was changed when the file is not a journal at all', () => {
    const report = unreadableBackup(new Error('That file is not a journal export.'));
    expect(report.concerns[0].kind).toBe('not-a-journal');
    expect(report.concerns[0].message).toMatch(/Nothing on this device was changed/);
  });
});

describe('a backup that carries recently deleted entries', () => {
  const deleted = entry({ id: 'z', title: 'ZZ Deleted', deletedAt: '2026-12-20T09:00:00.000Z' });

  it('counts them apart, and never samples them as part of the journal', () => {
    const report = describeBackup(parsed({ recentlyDeleted: [deleted] }));
    expect(report.entryCount).toBe(1);
    expect(report.recentlyDeletedCount).toBe(1);
    expect(report.sample.map((item) => item.title)).not.toContain('ZZ Deleted');
    expect(report.concerns.find((c) => c.kind === 'recently-deleted')?.message).toMatch(/not back among your entries/);
    // Worth knowing, and not a fault in the file.
    expect(backupVerdict(report)).toMatch(/nothing is missing or damaged/);
  });

  it('does not call a backup holding only deleted entries empty', () => {
    const report = describeBackup(parsed({ entries: [], recentlyDeleted: [deleted] }));
    expect(report.concerns.map((c) => c.kind)).not.toContain('empty');
  });
});
