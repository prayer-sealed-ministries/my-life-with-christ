/**
 * What becomes of deleted writing when a journal leaves the device, and when
 * it comes back.
 *
 * The owner's rule of 2026-12-31: exports leave deleted entries out, say how
 * many, and carry them only when asked — in a separate labelled list, never
 * shown as live on import. Each half fails silently in its own direction: a
 * deleted entry that leaks is somebody's private change of mind handed to
 * their family, and one that is dropped without a word is writing that went
 * missing.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { DexieStorageProvider } from '../storage/db';
import { newId } from '../storage/semantics';
import { examinedAtLeast } from '../testing/floor';
import type { DraftForm, Entry, ExportFilter, JourneyExport } from '../types';
import { exportEverything } from './download';
import { applyImport, parseImport, previewImport } from './importer';
import { readZip, zipEntryText } from './zip';

const SECRET = 'ZZSENTINELDELETED';
const UNSAVED = 'ZZSENTINELUNSAVED';
const DELETED_AT = '2026-12-20T09:00:00.000Z';

const entry = (id: string, overrides: Partial<Entry> = {}): Entry => ({
  id,
  kind: 'sermon',
  title: `Title ${id}`,
  date: '2026-03-01',
  anchors: [{ kind: 'topic', topicId: 'grief' }],
  scriptureRefs: [],
  notes: `Notes ${id}`,
  reflection: '',
  links: [],
  tags: [],
  forDescendants: false,
  visibility: 'private',
  createdAt: '2026-03-01T10:00:00.000Z',
  updatedAt: '2026-03-01T10:00:00.000Z',
  ...overrides,
});
const GONE = entry('gone', { title: `${SECRET} title`, notes: `${SECRET} notes`, tags: [SECRET], deletedAt: DELETED_AT });

const FORM: DraftForm = {
  kind: 'sermon', title: '', date: '2026-03-01', place: '', speaker: '', sermonSeries: '',
  notes: '', reflection: '', prayer: '', tagsText: '', links: [], anchors: [],
  forDescendants: false, scriptureRefs: [], sourceMaterial: null,
};

const fresh = async () => {
  const db = new DexieStorageProvider(`deleted-archive-${newId()}`);
  await db.open();
  return db;
};

let db: DexieStorageProvider;
beforeEach(async () => {
  db = await fresh();
  await db.putEntries([entry('live'), GONE]);
  await db.putDraft({
    id: 'unsaved',
    entryId: 'gone',
    form: { ...FORM, notes: UNSAVED },
    createdAt: '2026-12-19T09:00:00.000Z',
    updatedAt: '2026-12-19T09:00:00.000Z',
  });
});

async function run(options: { include?: boolean; filter?: ExportFilter } = {}, from = db) {
  const { archive } = await exportEverything({
    storage: from,
    outlineBooks: [],
    topics: [],
    profile: 'public',
    filter: options.filter,
    includeRecentlyDeleted: options.include,
    files: { save: async () => ({ status: 'committed' as const }) },
  });
  const files = new Map((await readZip(archive.bytes)).map((file) => [file.path, zipEntryText(file)]));
  examinedAtLeast(files.size, 6, 'files in the archive');
  const json = JSON.parse([...files].find(([path]) => path.endsWith('data/journey.json'))![1]) as JourneyExport;
  const readme = [...files].find(([path]) => path.endsWith('README.txt'))![1].replace(/\s+/g, ' ');
  const holding = (text: string) => [...files].filter(([, body]) => body.includes(text)).map(([path]) => path.split('/').pop());
  return { archive, json, readme, holding };
}

describe('an ordinary export', () => {
  it('holds no word of a deleted entry anywhere, nor of the unsaved changes to it', async () => {
    const { json, holding, archive } = await run();
    expect(json.entries.map((e) => e.id)).toEqual(['live']);
    expect('recentlyDeleted' in json).toBe(false);
    expect(holding('Notes live').length, 'the sentinel search can find things').toBeGreaterThan(1);
    expect(holding(SECRET)).toEqual([]);
    expect(holding(UNSAVED)).toEqual([]);
    expect(archive.entryCount).toBe(1);
    expect(archive.excludedCount, 'a full export must not read as partial').toBe(0);
  });

  it('says how many were left out', async () => {
    const { readme, archive } = await run();
    expect(archive.recentlyDeletedOmitted).toBe(1);
    expect(readme).toContain('DELETED ENTRIES ARE NOT IN HERE');
    expect(readme).toContain('1 entry was waiting in Recently Deleted');
  });

  it('says nothing about it when nothing was deleted', async () => {
    await db.deleteEntry('gone');
    expect((await run()).readme).not.toMatch(/recently deleted/i);
  });

  it('leaves them out of a partial export too, whatever was ticked, and still counts them', async () => {
    const { holding, archive } = await run({ include: true, filter: { kinds: ['sermon'] } });
    expect(holding(SECRET)).toEqual([]);
    expect(archive.recentlyDeletedOmitted).toBe(1);
  });
});

/*
 * The same entry open in two tabs: deleted in one, still being written in the
 * other. Those words are a draft of an entry that is not in the file, and the
 * importer used to refuse a whole journal over one of those. The export would
 * have been written, saved, and found to be useless on the day it was needed.
 */
describe('a draft written after its entry was deleted', () => {
  const LATER = {
    id: 'later',
    entryId: 'gone',
    form: { ...FORM, notes: 'Written after the deletion' },
    createdAt: '2026-12-21T09:00:00.000Z',
    updatedAt: '2026-12-21T09:00:00.000Z',
  };

  it('travels as writing of its own, in a backup that opens again', async () => {
    await db.putDraft(LATER);
    const { json, archive } = await run();
    expect(json.drafts?.map((d) => [d.id, 'entryId' in d])).toEqual([['later', false]]);

    const target = await fresh();
    await applyImport(await parseImport(archive.bytes), target, 'merge');
    expect((await target.listDrafts()).map((d) => d.form.notes)).toEqual(['Written after the deletion']);
  });

  it('keeps its entry when the entry travels too', async () => {
    await db.putDraft(LATER);
    const { json, archive } = await run({ include: true });
    expect(json.drafts?.map((d) => d.entryId)).toEqual(['gone', 'gone']);
    await expect(parseImport(archive.bytes)).resolves.toBeTruthy();
  });

  it('does not make a file already written that way unopenable', async () => {
    // The website wrote these until 2026-12-31: a draft of an entry that had
    // been deleted, or that was not among the ones chosen.
    const parsed = await parseImport(JSON.stringify({
      format: 'journey-export', version: 1, exportedAt: '2026-12-30T09:00:00.000Z',
      entries: [entry('live')], drafts: [LATER],
    }));
    expect(parsed.entries.map((e) => e.id)).toEqual(['live']);
    expect(parsed.drafts.map((d) => [d.form.notes, 'entryId' in d])).toEqual([['Written after the deletion', false]]);
    expect(parsed.warnings.join(' ')).toMatch(/unfinished draft/i);
  });
});

describe('an export asked to include them', () => {
  it('keeps them in one labelled list, in one file', async () => {
    const { json, holding, readme, archive } = await run({ include: true });
    expect(json.entries.map((e) => e.id)).toEqual(['live']);
    expect(json.recentlyDeleted).toEqual([GONE]);
    expect(holding(SECRET), 'not the book, the notes, the indexes or the CSV').toEqual(['journey.json']);
    expect(json.drafts?.map((d) => d.id)).toEqual(['unsaved']);
    expect(readme).toContain('DELETED ENTRIES ARE IN HERE, KEPT APART');
    expect(archive.entryCount).toBe(1);
    expect(archive.recentlyDeletedCount).toBe(1);
  });

  for (const mode of ['merge', 'replace'] as const) {
    it(`comes back exactly, and still deleted, by ${mode}`, async () => {
      const { archive } = await run({ include: true });
      const parsed = await parseImport(archive.bytes);
      const target = await fresh();

      const preview = previewImport(parsed, [], mode);
      expect([preview.incoming, preview.incomingRecentlyDeleted]).toEqual([1, 1]);
      expect(preview.warnings.join(' ')).toMatch(/will not appear in your journal/);

      const result = await applyImport(parsed, target, mode);
      expect([result.imported, result.recentlyDeletedImported]).toEqual([1, 1]);
      expect((await target.listEntries()).map((e) => e.id)).toEqual(['live']);
      expect(await target.listEntries({ deleted: 'only' })).toEqual([GONE]);
      expect(await target.listDrafts(), 'the deleted words on the front page').toEqual([]);
    });
  }

  it('does not smuggle them into every later export', async () => {
    // An envelope field the reader does not recognise is kept as opaque
    // metadata and written out again for ever. This one must be recognised.
    const { archive } = await run({ include: true });
    const target = await fresh();
    await applyImport(await parseImport(archive.bytes), target, 'merge');
    expect((await target.readJournalSnapshot()).envelopeMetadata).toEqual([]);

    await target.deleteEntry('gone');
    expect((await run({}, target)).holding(SECRET), 'deleted for good, and still exported').toEqual([]);
  });
});

describe('reading a file that disagrees with itself', () => {
  const file = (overrides: Partial<JourneyExport>) =>
    JSON.stringify({ format: 'journey-export', version: 1, exportedAt: '2026-12-25T09:00:00.000Z', entries: [], ...overrides });

  it('believes the entry when a deleted one is listed among the live', async () => {
    const parsed = await parseImport(file({ entries: [GONE] }));
    expect([parsed.entries.length, parsed.recentlyDeleted.length]).toEqual([0, 1]);
  });

  it('believes the list when the entry has no date, and gives it one', async () => {
    const { deletedAt: _none, ...undated } = GONE;
    const parsed = await parseImport(file({ recentlyDeleted: [undated] }));
    expect(parsed.entries).toEqual([]);
    expect(parsed.recentlyDeleted[0].deletedAt).toBe('2026-12-25T09:00:00.000Z');
    expect(parsed.warnings.join(' ')).toMatch(/no deletion date/);
  });

  it('refuses a list that is not a list', async () => {
    await expect(parseImport(file({ recentlyDeleted: 'gone' as never }))).rejects.toThrow(/nothing was restored/);
  });

  it('reads a backup from before any of this as it always did', async () => {
    const parsed = await parseImport(file({ entries: [entry('old')] }));
    expect(parsed.entries).toEqual([entry('old')]);
    expect(parsed.recentlyDeleted).toEqual([]);
  });
});

describe('merging when the two sides disagree only about deletion', () => {
  const merge = async (here: Entry, there: Entry) => {
    const target = await fresh();
    await target.putEntries([here]);
    const { deletedAt } = there;
    const parsed = await parseImport(JSON.stringify({
      format: 'journey-export', version: 1, exportedAt: '2026-12-25T09:00:00.000Z',
      ...(deletedAt ? { entries: [], recentlyDeleted: [there] } : { entries: [there] }),
    }));
    const result = await applyImport(parsed, target, 'merge');
    return { result, all: await target.listEntries({ deleted: 'include' }) };
  };

  it('brings back an entry the backup holds live, as itself and not as a copy', async () => {
    const { all, result } = await merge(entry('x', { deletedAt: DELETED_AT }), entry('x'));
    expect(all).toEqual([entry('x')]);
    expect(result.conflictsPreserved).toBe(0);
  });

  it('never deletes a live entry because a backup had it deleted', async () => {
    const { all } = await merge(entry('x'), entry('x', { deletedAt: DELETED_AT }));
    expect(all).toEqual([entry('x')]);
  });

  it('keeps both when the words differ as well', async () => {
    const { all } = await merge(entry('x', { deletedAt: DELETED_AT, notes: 'Mine' }), entry('x', { notes: 'Theirs' }));
    expect(all.map((e) => [e.notes, Boolean(e.deletedAt)]).sort()).toEqual([['Mine', true], ['Theirs', false]]);
  });
});
