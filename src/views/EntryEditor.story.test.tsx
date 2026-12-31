/**
 * Continue this story, on the screen where it happens.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '../App';
import { FocusProvider } from '../app/focus';
import { NoticeProvider } from '../app/notice';
import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { ThemeProvider } from '../app/theme';
import { DexieStorageProvider } from '../storage/db';
import { newId } from '../storage/semantics';
import type { Entry } from '../types';

let db: DexieStorageProvider;
beforeEach(async () => {
  localStorage.setItem('journey:welcomed', '1');
  db = new DexieStorageProvider(`story-view-${newId()}`);
  await db.open();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// The whole app, so the address, the route, the key and the editor are all the
// real ones: a link nothing passes on is the fault worth catching here.
async function open(hash: string) {
  cleanup();
  window.location.hash = hash;
  render(
    <ThemeProvider>
      <StorageContextProvider provider={db}>
        <RouterProvider><NoticeProvider><FocusProvider><App /></FocusProvider></NoticeProvider></RouterProvider>
      </StorageContextProvider>
    </ThemeProvider>,
  );
}
const sermon = () => db.createEntry({ kind: 'sermon', title: 'ZZ Sermon', notes: 'n', date: '2026-01-04' });
const box = (name: string) => screen.findByRole('textbox', { name });
const write = async (name: string, value: string) => fireEvent.change(await box(name), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));
const others = async (id: string) => (await db.listEntries()).filter((entry) => entry.id !== id);

describe('continuing an entry', () => {
  it('opens a new one that is not a sermon, says what it continues, and saves the link', async () => {
    const first = await sermon();
    await open(`#/entry/${first.id}`);
    fireEvent.click(await screen.findByRole('link', { name: 'Continue this story' }));

    expect((await screen.findByRole('link', { name: 'ZZ Sermon' })).closest('p')).toHaveTextContent('Continues ZZ Sermon, January 4, 2026');
    await write('Reflection', 'Two years on');
    expect(screen.getByLabelText('Kind')).toHaveValue('reflection');
    save();

    await waitFor(async () => expect(await others(first.id)).toHaveLength(1));
    const [next] = await others(first.id);
    expect(next).toMatchObject({ continues: first.id, kind: 'reflection', reflection: 'Two years on' });
    expect(await db.getEntry(first.id)).toEqual(first);

    // And each shows the other.
    await open(`#/entry/${first.id}`);
    await screen.findByText(/^Continued in/);
    expect(screen.getByRole('link', { name: 'Untitled' })).toHaveAttribute('href', `#/entry/${next.id}`);
  });

  it('only looking leaves no unfinished writing behind, and a draft keeps the link', async () => {
    const first = await sermon();
    await open(`#/entry/new?kind=prayer&continues=${first.id}`);
    await screen.findByRole('link', { name: 'ZZ Sermon' });
    await new Promise((settle) => setTimeout(settle, 900));
    expect(await db.listDrafts()).toEqual([]);
    await write('Prayer', 'Half a prayer');
    await waitFor(async () => expect(await db.listDrafts()).toHaveLength(1), { timeout: 4000 });
    const [draft] = await db.listDrafts();
    expect(draft.form.continues).toBe(first.id);
    await open(`#/entry/new?draft=${draft.id}`);
    await screen.findByRole('link', { name: 'ZZ Sermon' });
    save();
    await waitFor(async () => expect((await others(first.id))[0]?.continues).toBe(first.id));
  });

  it('several follow-ups are listed oldest first, and a deleted one is not', async () => {
    const first = await sermon();
    for (const [title, date] of [['ZZ Late', '2026-03-01'], ['ZZ Early', '2026-02-01'], ['ZZ Gone', '2026-02-02']]) {
      const made = await db.createEntry({ title, date, continues: first.id });
      if (title === 'ZZ Gone') await db.setDeletedAt([made.id], new Date().toISOString());
    }
    await open(`#/entry/${first.id}`);
    const list = (await screen.findByText('Continued in')).nextElementSibling!;
    expect([...list.querySelectorAll('a')].map((link) => link.textContent)).toEqual(['ZZ Early', 'ZZ Late']);
  });

  it('an address naming something that is not here starts an ordinary entry', async () => {
    const gone = await sermon();
    await db.setDeletedAt([gone.id], new Date().toISOString());
    for (const id of ['nobody', gone.id]) {
      await open(`#/entry/new?kind=reflection&continues=${id}`);
      await write('Reflection', `Words ${id}`);
      save();
      await waitFor(async () => expect((await db.listEntries()).map((e) => e.reflection)).toContain(`Words ${id}`));
    }
    for (const entry of await db.listEntries()) expect(entry).not.toHaveProperty('continues');
  });
});

describe('when the earlier entry is gone', () => {
  let first: Entry;
  let next: Entry;
  beforeEach(async () => {
    first = await sermon();
    next = await db.createEntry({ title: 'ZZ Next', reflection: 'r', continues: first.id });
    await db.setDeletedAt([first.id], new Date().toISOString());
  });

  it('says it was deleted, without its title, and works again when it is put back', async () => {
    await open(`#/entry/${next.id}`);
    const said = await screen.findByText(/^Continues an entry that was deleted/);
    expect(said.querySelector('a')).toHaveAttribute('href', '#/recently-deleted');
    expect(screen.queryByText(/ZZ Sermon/)).toBeNull();
    // An ordinary save while it is away must not cost the link.
    await write('Title', 'ZZ Next, edited');
    save();
    await waitFor(async () => expect((await db.getEntry(next.id))?.title).toBe('ZZ Next, edited'));
    await db.setDeletedAt([first.id], null);
    await open(`#/entry/${next.id}`);
    await screen.findByRole('link', { name: 'ZZ Sermon' });
  });

  it('and says so when it is gone for good', async () => {
    await db.deleteEntry(first.id);
    await open(`#/entry/${next.id}`);
    await screen.findByText('Continues an earlier entry that is no longer in this journal.');
  });
});

it('a link can be taken off, kept after all, and is gone only once saved', async () => {
  const first = await sermon();
  const next = await db.createEntry({ title: 'ZZ Next', reflection: 'r', continues: first.id });
  await open(`#/entry/${next.id}`);
  const toggle = await screen.findByRole('button', { name: 'Remove link' });
  toggle.focus();
  fireEvent.click(toggle);
  await screen.findByText(/Once you save, this no longer continues/);
  expect(screen.getByRole('button', { name: 'Keep the link' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Keep the link' }));
  await screen.findByText(/^Continues/);
  expect((await db.getEntry(next.id))?.continues).toBe(first.id);

  fireEvent.click(screen.getByRole('button', { name: 'Remove link' }));
  // Unsaved like any other change, so closing the app now does not undo it.
  await waitFor(async () => expect((await db.listDrafts())[0]?.form).toMatchObject({ reflection: 'r' }), { timeout: 4000 });
  expect((await db.listDrafts())[0].form.continues).toBe('');
  save();
  await waitFor(async () => expect(await db.getEntry(next.id)).not.toHaveProperty('continues'));
  await waitFor(() => expect(screen.queryByRole('link', { name: 'ZZ Sermon' })).toBeNull());
  expect((await db.getEntry(next.id))?.reflection).toBe('r');
});

it('unsaved changes written before links existed do not take one off', async () => {
  const first = await sermon();
  const next = await db.createEntry({ title: 'ZZ Next', reflection: 'r', continues: first.id });
  // What an older version leaves behind: the draft says nothing about a link.
  await db.putDraft({
    id: 'older', entryId: next.id, createdAt: next.createdAt, updatedAt: next.updatedAt,
    form: {
      kind: next.kind, title: 'ZZ Next', date: next.date, place: '', speaker: '', sermonSeries: '', notes: '',
      reflection: 'r, and more', prayer: '', tagsText: '', links: [], anchors: [], forDescendants: false,
      scriptureRefs: [], sourceMaterial: null,
    },
  });
  await open(`#/entry/${next.id}`);
  expect(await box('Reflection')).toHaveValue('r, and more');
  await screen.findByRole('link', { name: 'ZZ Sermon' });
  save();
  await waitFor(async () => expect((await db.getEntry(next.id))?.reflection).toBe('r, and more'));
  expect((await db.getEntry(next.id))?.continues).toBe(first.id);
});
