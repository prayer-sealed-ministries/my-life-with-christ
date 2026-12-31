/**
 * The only code that destroys writing nobody asked about at that moment.
 *
 * So most of this is about what it must leave alone.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { DexieStorageProvider } from '../storage/db';
import { daysLeftBeforeSweep, newId } from '../storage/semantics';
import type { DraftForm, Entry } from '../types';
import { destroyDeleted, sweepRecentlyDeleted } from './sweep-deleted';

const NOW = new Date('2026-12-31T12:00:00.000Z');
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

let db: DexieStorageProvider;
beforeEach(async () => {
  db = new DexieStorageProvider(`sweep-${newId()}`);
  await db.open();
});

async function put(title: string, deletedAt?: string): Promise<Entry> {
  const made = await db.createEntry({ title, notes: `Words of ${title}` });
  if (deletedAt) await db.setDeletedAt([made.id], deletedAt);
  return made;
}
const titles = async () => (await db.listEntries({ deleted: 'include' })).map((e) => e.title).sort();

describe('what the sweep takes', () => {
  it('takes what has had its thirty days, and nothing else', async () => {
    await put('live');
    await put('today', ago(0));
    await put('almost', ago(29.99));
    await put('exactly', ago(30));
    await put('long ago', ago(200));

    expect(await sweepRecentlyDeleted(db, NOW)).toEqual({ swept: 2, skipped: false });
    expect(await titles()).toEqual(['almost', 'live', 'today']);
  });

  it('never takes an entry the screen still gives a day', () => {
    // The screen and the sweep ask one function. This holds them to it across
    // the hour where rounding the other way would show "0 days" too soon.
    for (const days of [0, 1, 28.5, 29, 29.01, 29.999, 30, 31]) {
      const left = daysLeftBeforeSweep({ deletedAt: ago(days) } as Entry, NOW);
      expect(left === 0, `${days} days after deletion`).toBe(days >= 30);
    }
  });

  it('leaves alone a date it cannot read, for ever', async () => {
    await put('corrupt', 'last Tuesday');
    expect((await sweepRecentlyDeleted(db, NOW)).swept).toBe(0);
    expect(await titles()).toEqual(['corrupt']);
  });

  it('does nothing when the journal cannot be read', async () => {
    await put('due', ago(40));
    const list = db.listEntries.bind(db);
    db.listEntries = async () => { throw new Error('fictional'); };
    expect(await sweepRecentlyDeleted(db, NOW)).toEqual({ swept: 0, skipped: true });
    db.listEntries = list;
    expect(await titles()).toEqual(['due']);
  });

  it('carries on past one that will not delete', async () => {
    const stuck = await put('stuck', ago(40));
    await put('due', ago(40));
    const remove = db.deleteEntry.bind(db);
    db.deleteEntry = async (id) => {
      if (id === stuck.id) throw new Error('fictional');
      return remove(id);
    };
    expect((await sweepRecentlyDeleted(db, NOW)).swept).toBe(1);
    expect(await titles()).toEqual(['stuck']);
  });
});

describe('looking again before destroying', () => {
  it('spares an entry restored since the list was read', async () => {
    const made = await put('restored elsewhere', ago(40));
    const list = db.listEntries.bind(db);
    db.listEntries = async (query) => {
      const found = await list(query);
      // Another tab, in the gap between the sweep's read and its delete.
      await db.setDeletedAt([made.id], null);
      return found;
    };
    expect((await sweepRecentlyDeleted(db, NOW)).swept).toBe(0);
    db.listEntries = list;
    expect((await db.getEntry(made.id))?.notes).toBe('Words of restored elsewhere');
  });

  it('will not destroy a live entry, whoever asks', async () => {
    const made = await put('live');
    expect(await destroyDeleted(db, made.id)).toBe(false);
    expect(await titles()).toEqual(['live']);
  });

  it('lets go of words written after the deletion, and takes the ones before', async () => {
    const made = await put('two tabs', ago(40));
    const form = (notes: string) => ({ kind: 'sermon', title: '', notes }) as DraftForm;
    const at = ago(41);
    await db.putDraft({ id: 'before', entryId: made.id, form: form('deleted too'), createdAt: at, updatedAt: at });
    await db.putDraft({ id: 'after', entryId: made.id, form: form('typed since'), createdAt: at, updatedAt: ago(39) });

    expect(await destroyDeleted(db, made.id)).toBe(true);
    const left = (await db.readJournalSnapshot()).drafts;
    expect(left.map((d) => [d.id, d.form.notes, d.entryId])).toEqual([['after', 'typed since', undefined]]);
  });
});
