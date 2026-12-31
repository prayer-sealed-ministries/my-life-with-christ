/**
 * Continue this story, across every way a journal leaves a device and returns.
 *
 * The owner's rule of 2026-12-31: links must survive export, import, and
 * entries that get a new id on import, and there must never be a loop. A lost
 * link is silent, and a second copy of somebody's entry on every import is
 * worse than a lost link, so both are held here.
 */

import { describe, expect, it } from 'vitest';

import { REFUSED_LINK, storyLink, withoutLoops } from '../lib/story';
import { DexieStorageProvider } from '../storage/db';
import { newId } from '../storage/semantics';
import { buildSharedEntryDocument } from '../share/entry-document';
import type { DraftForm, Entry, EntryDraft, ExportFilter } from '../types';
import { exportEverything } from './download';
import { applyImport, parseImport, previewImport } from './importer';
import { migrateExport } from './migrate';
import { readZip, zipEntryText } from './zip';

const entry = (id: string, overrides: Partial<Entry> = {}): Entry => ({
  id, kind: 'sermon', title: `Title ${id}`, date: '2026-03-01', anchors: [], scriptureRefs: [],
  notes: `Notes ${id}`, reflection: '', links: [], tags: [], forDescendants: false,
  visibility: 'private', createdAt: '2026-03-01T10:00:00.000Z', updatedAt: '2026-03-01T10:00:00.000Z',
  ...overrides,
});
const FORM: DraftForm = {
  kind: 'reflection', title: '', date: '2026-03-01', place: '', speaker: '', sermonSeries: '',
  notes: '', reflection: 'Half a thought', prayer: '', tagsText: '', links: [], anchors: [],
  forDescendants: false, scriptureRefs: [], sourceMaterial: null,
};
const draft = (id: string, form: Partial<DraftForm>): EntryDraft => ({
  id, form: { ...FORM, ...form }, createdAt: '2026-04-01T10:00:00.000Z', updatedAt: '2026-04-01T10:00:00.000Z',
});
const file = (entries: unknown[], more: Record<string, unknown> = {}) =>
  JSON.stringify({ format: 'journey-export', version: 1, exportedAt: '2026-05-01T00:00:00.000Z', entries, ...more });

async function journal(entries: Entry[] = [], drafts: EntryDraft[] = []) {
  const db = new DexieStorageProvider(`story-${newId()}`);
  await db.open();
  await db.putEntries(entries);
  for (const item of drafts) await db.putDraft(item);
  return db;
}
const everything = async (db: DexieStorageProvider) => (await db.readJournalSnapshot()).entries;
/** Who continues whom, by title, which an import never changes. */
async function told(db: DexieStorageProvider) {
  const all = await everything(db);
  return all.map((item) => {
    const link = storyLink(item);
    const earlier = all.find((other) => other.id === link);
    return `${item.title}${link ? ` <- ${earlier?.title ?? 'missing'}` : ''}`;
  }).sort();
}
async function bring(text: string | Uint8Array, db: DexieStorageProvider, mode: 'merge' | 'replace' = 'merge') {
  const incoming = await parseImport(text);
  const preview = previewImport(incoming, await everything(db), mode);
  return { preview, result: await applyImport(incoming, db, mode) };
}
async function archive(db: DexieStorageProvider, filter?: ExportFilter) {
  const { archive: made } = await exportEverything({
    storage: db, outlineBooks: [], topics: [], profile: 'refs-only', filter,
    files: { save: async () => ({ status: 'committed' as const }) },
  });
  const zip = await readZip(made.bytes);
  const read = (match: RegExp) => zip.filter((item) => match.test(item.path)).map(zipEntryText).join('\n=====\n');
  return { bytes: made.bytes, notes: read(/^notes\//), book: read(/^book\//), json: JSON.parse(read(/journey\.json$/)) };
}

/** A sermon, a prayer and a reflection that follow it, and one more after that. */
const STORY = [
  entry('a'), entry('b', { kind: 'prayer', continues: 'a', date: '2026-04-01' }),
  entry('c', { kind: 'reflection', continues: 'a', date: '2026-05-01' }), entry('d', { continues: 'b', date: '2026-06-01' }),
];
const TOLD = ['Title a', 'Title b <- Title a', 'Title c <- Title a', 'Title d <- Title b'];

describe('a story leaves and comes back', () => {
  it('through an archive, whole: chains, mixed kinds, several follow-ups', async () => {
    const from = await journal(STORY, [draft('half', { continues: 'd' })]);
    const { bytes } = await archive(from);
    const to = await journal();
    await bring(bytes, to);
    expect(await told(to)).toEqual(TOLD);
    expect((await to.getDraft('half'))?.form.continues).toBe('d');
  });

  it('and reading the same archive again adds nothing', async () => {
    const db = await journal(STORY);
    const { bytes } = await archive(db);
    const { preview, result } = await bring(bytes, db);
    expect(preview).toMatchObject({ newEntries: 0, unchanged: 4, conflicts: [] });
    expect(result.imported).toBe(0);
    expect(await told(db)).toEqual(TOLD);
  });

  it('keeps a link to an entry that is not in the file, and says so in words', async () => {
    const db = await journal([entry('a', { title: 'ZZSECRET', deletedAt: '2026-12-20T09:00:00.000Z' }), STORY[1]]);
    const { json, notes, book } = await archive(db);
    expect(json.entries[0].continues).toBe('a');
    for (const text of [notes, book]) {
      expect(text).toContain('Continues an earlier entry that is not in this copy.');
      expect(text).not.toContain('ZZSECRET');
    }
  });

  it('is written both ways in the notes and in the book', async () => {
    const { notes, book } = await archive(await journal([entry('a', { title: 'A [first] one' }), ...STORY.slice(1)]));
    const files = notes.split('\n=====\n');
    const [first] = files.filter((text) => text.includes('# A [first] one'));
    expect(first).toMatch(/Continued in: \[Title b, 1 April 2026\]\([^)]+\.md\) · \[Title c, 1 May 2026\]\([^)]+\.md\)/);
    const [second] = files.filter((text) => text.includes('# Title b'));
    expect(second).toContain('\ncontinues: a\n');
    expect(second).toMatch(/Continues: \[A \\\[first\\\] one, 1 March 2026\]\([^)]+\.md\)/);
    // Every link in the book lands on something in the book.
    const targets = [...book.matchAll(/class="cross-ref">Continue[^]*?<\/p>/g)].flatMap((line) => [...line[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]));
    expect(targets).toHaveLength(6);
    for (const id of targets) expect(book).toContain(`id="${id}"`);
  });
});

describe('an entry that gets a new id takes its story with it', () => {
  // The file's `a` is not the one here, so both are kept and the file's gets a new id.
  const theirs = [entry('a', { title: 'Their a' }), ...STORY.slice(1)];

  it('its follow-ups continue the version the file said they did', async () => {
    const db = await journal([entry('a')]);
    const { preview, result } = await bring(file(theirs, { drafts: [draft('half', { continues: 'a' })] }), db);
    expect(preview.newEntries + preview.conflicts.length).toBe(result.imported);
    expect(await told(db)).toEqual(['Their a', 'Title a', 'Title b <- Their a', 'Title c <- Their a', 'Title d <- Title b']);
    expect((await db.getEntry((await db.getDraft('half'))!.form.continues!))?.title).toBe('Their a');
  });

  it('and the same file again adds nothing, even after that version was edited', async () => {
    const db = await journal([entry('a')]);
    await bring(file(theirs), db);
    const before = await told(db);
    let again = await bring(file(theirs), db);
    expect(again.result.imported).toBe(0);
    expect(again.preview).toMatchObject({ newEntries: 0, conflicts: [] });
    expect(await told(db)).toEqual(before);

    const copy = (await everything(db)).find((item) => item.title === 'Their a')!;
    await db.updateEntry(copy.id, { title: 'Their a, edited' });
    again = await bring(file(theirs), db);
    // Their `a` differs from both now, so it is kept once more. Its
    // follow-ups did not change and must not be.
    expect(again.result.imported).toBe(1);
    expect((await everything(db)).filter((item) => item.title === 'Title b')).toHaveLength(1);
  });

  it('a follow-up already here keeps continuing the entry it did', async () => {
    const db = await journal(STORY);
    await bring(file(theirs), db);
    expect(await told(db)).toEqual([...TOLD, 'Their a'].sort());
  });

  it('a follow-up that is itself given a new id still points at the right one', async () => {
    const db = await journal(STORY.slice(0, 2));
    await bring(file([theirs[0], entry('b', { title: 'Their b', continues: 'a' })]), db);
    expect(await told(db)).toEqual(['Their a', 'Their b <- Their a', 'Title a', 'Title b <- Title a']);
  });
});

describe('never a loop', () => {
  const loops = async (db: DexieStorageProvider) => withoutLoops(await everything(db)).refused.length;

  it('a file that goes round in a circle keeps every entry and loses one link', async () => {
    for (const mode of ['merge', 'replace'] as const) {
      const circle = [entry('a', { continues: 'c' }), entry('b', { continues: 'a' }), entry('c', { continues: 'b' })];
      const db = await journal();
      const incoming = await parseImport(file(circle));
      expect(incoming.warnings.join(' ')).toMatch(/Entry c: .*led back to itself/);
      await bring(file(circle), db, mode);
      expect(await told(db)).toEqual(['Title a <- Title c', 'Title b <- Title a', 'Title c']);
      expect((await db.getEntry('c'))?._unmigrated).toEqual({ [REFUSED_LINK]: 'b' });
      expect(await loops(db)).toBe(0);
      expect((await bring(file(circle), db)).result.imported).toBe(0);
    }
  });

  it('an entry that continues itself does not', async () => {
    const { entries } = migrateExport(JSON.parse(file([entry('a', { continues: 'a' })])));
    expect(storyLink(entries[0])).toBeUndefined();
  });

  it('nor does one closed by a deleted entry', async () => {
    const { entries, recentlyDeleted } = migrateExport(JSON.parse(file(
      [entry('a', { continues: 'b' })],
      { recentlyDeleted: [entry('b', { continues: 'a', deletedAt: '2026-12-20T09:00:00.000Z' })] },
    )));
    expect([entries, recentlyDeleted].map((list) => list.length)).toEqual([1, 1]);
    expect(withoutLoops([...entries, ...recentlyDeleted]).refused).toEqual([]);
    expect(storyLink(recentlyDeleted[0])).toBeUndefined();
  });

  it('nor two files, or a file and a journal, that are each fine alone', async () => {
    const db = await journal([entry('a', { continues: 'b' })]);
    const half = file([entry('b', { continues: 'a' })]);
    const { preview } = await bring(half, db);
    expect(preview.warnings.join(' ')).toMatch(/1 entry continues a story that leads back to itself/);
    expect(await told(db)).toEqual(['Title a <- Title b', 'Title b']);
    // And the entry it kept is recognised the next time, not kept again.
    const again = await bring(half, db);
    expect(again.result.imported).toBe(0);
    expect(again.preview.unchanged).toBe(1);
  });
});

describe('versions of the app that do not know about stories', () => {
  // Exactly what such a version writes: the unknown field, moved aside.
  const aside = entry('b', { _unmigrated: { continues: 'a', other: 1 } });

  it('a file one of them wrote still has its links', async () => {
    const { entries } = migrateExport(JSON.parse(file([entry('a'), aside])));
    expect(entries[1]).toEqual(entry('b', { continues: 'a', _unmigrated: { other: 1 } }));
  });

  it('a draft that passed through one of them is the same draft, not a second one', async () => {
    const mine = draft('half', { continues: 'a' });
    const db = await journal([entry('a')], [mine]);
    const back = { ...mine, _unmigrated: { form: { continues: 'a' } } };
    const { result } = await bring(file([entry('a')], { drafts: [back] }), db);
    expect(result.draftsImported).toBe(0);
    expect(await db.listDrafts()).toEqual([mine]);
    // Anything else it was keeping is still kept.
    const { drafts } = migrateExport(JSON.parse(file([entry('a')], { drafts: [{ ...back, _unmigrated: { form: { continues: 'a', other: 1 } } }] })));
    expect(drafts[0]._unmigrated).toEqual({ form: { other: 1 } });
  });

  it('a journal one of them imported shows them once it is updated, and recognises the file', async () => {
    const db = await journal([entry('a'), aside]);
    expect(await told(db)).toEqual(['Title a', 'Title b <- Title a']);
    const { result } = await bring(file([entry('a'), entry('b', { continues: 'a', _unmigrated: { other: 1 } })]), db);
    expect(result.imported).toBe(0);
    const off = await db.updateEntry('b', { continues: undefined });
    expect(storyLink(off)).toBeUndefined();
    expect(off._unmigrated).toEqual({ other: 1 });
  });
});

describe('a link that cannot be read', () => {
  it('never costs the journal, and is kept to one side', async () => {
    const { entries, drafts, warnings } = migrateExport(JSON.parse(file(
      [entry('a', { continues: 7 as unknown as string })],
      { drafts: [draft('half', { continues: ['a'] as unknown as string })] },
    )));
    expect(storyLink(entries[0])).toBeUndefined();
    expect(entries[0]._unmigrated).toEqual({ continues: 7 });
    expect(drafts[0]._unmigrated).toEqual({ form: { continues: ['a'] } });
    expect(warnings).toHaveLength(2);
  });
});

it('sharing one entry says nothing about the others in its story', () => {
  const shared = JSON.stringify(buildSharedEntryDocument(entry('b', { continues: 'ZZEARLIER' }), {
    includeScripture: true, includeDetails: true, includeNotes: true, includeReflection: true,
    includePrayer: true, includeProvidedNotes: true, includeLinks: true,
  }));
  expect(shared).toContain('Notes b');
  expect(shared).not.toMatch(/ZZEARLIER|ontinue/);
});
