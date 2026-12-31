/**
 * The screen that gives writing back, and the one control that destroys it.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { forgetDeleted, peekDeleted, rememberDeleted } from '../lib/recently-deleted';
import { SWEEP_DELAY_MS } from '../lib/sweep-deleted';
import { DexieStorageProvider } from '../storage/db';
import { newId } from '../storage/semantics';
import EntryEditor from './EntryEditor';
import RecentlyDeletedView from './RecentlyDeletedView';
import TimelineView from './TimelineView';

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

let db: DexieStorageProvider;
beforeEach(async () => {
  forgetDeleted();
  window.location.hash = '#/recently-deleted';
  db = new DexieStorageProvider(`recently-deleted-view-${newId()}`);
  await db.open();
});
afterEach(() => {
  cleanup();
  forgetDeleted();
  vi.restoreAllMocks();
});

const mount = (view = <RecentlyDeletedView />) =>
  render(
    <RouterProvider>
      <StorageContextProvider provider={db}>{view}</StorageContextProvider>
    </RouterProvider>,
  );
async function put(title: string, daysAgo: number) {
  const made = await db.createEntry({ title, notes: `Words of ${title}` });
  await db.setDeletedAt([made.id], ago(daysAgo));
  return made;
}
const row = async (title: string) => within((await screen.findByText(title)).closest('li') as HTMLElement);

describe('what it says', () => {
  it('gives the days left, and says when removal really happens', async () => {
    await put('ZZ New', 0.1);
    await put('ZZ Old', 29.5);
    await put('ZZ Due', 45);
    mount();
    expect((await row('ZZ New')).getByText('30 days left')).toBeInTheDocument();
    expect((await row('ZZ Old')).getByText('1 day left')).toBeInTheDocument();
    expect((await row('ZZ Due')).getByText('Goes when the app is next opened')).toBeInTheDocument();
    expect(screen.getByText(/Nothing is removed while the app is closed/)).toBeInTheDocument();
  });

  it('says so when there is nothing', async () => {
    mount();
    expect(await screen.findByText('Nothing here')).toBeInTheDocument();
  });
});

describe('putting one back', () => {
  it('returns the entry that was there', async () => {
    const made = await put('ZZ Back', 3);
    mount();
    fireEvent.click((await row('ZZ Back')).getByRole('button', { name: 'Put it back' }));
    await waitFor(async () => expect(await db.getEntry(made.id)).toEqual(made));
    await waitFor(() => expect(screen.queryByText('ZZ Back')).not.toBeInTheDocument());
  });

  it('does not write its own old copy over words saved since', async () => {
    const made = await put('ZZ Stale', 3);
    mount();
    const stale = await row('ZZ Stale');
    // Another tab restores it and carries on writing. This list has not moved.
    await db.updateEntry(made.id, { notes: 'Better words' });
    fireEvent.click(stale.getByRole('button', { name: 'Put it back' }));
    await waitFor(() => expect(screen.queryByText('ZZ Stale')).not.toBeInTheDocument());
    expect((await db.getEntry(made.id))?.notes).toBe('Better words');
  });

  it('withdraws the Undo on My Journal, which has nothing left to offer', async () => {
    const made = await put('ZZ Both ways', 0);
    rememberDeleted([made]);
    mount();
    fireEvent.click((await row('ZZ Both ways')).getByRole('button', { name: 'Put it back' }));
    await waitFor(() => expect(peekDeleted()).toBeNull());
  });
});

describe('deleting forever', () => {
  it('asks first, and keeps it if the answer is no', async () => {
    await put('ZZ Asked', 3);
    mount();
    const asked = await row('ZZ Asked');
    fireEvent.click(asked.getByRole('button', { name: 'Delete forever' }));
    expect(asked.getByText(/It cannot be undone/)).toBeInTheDocument();
    expect(await db.listEntries({ deleted: 'only' })).toHaveLength(1);
    fireEvent.click(asked.getByRole('button', { name: 'Keep it' }));
    expect(asked.getByRole('button', { name: 'Put it back' })).toBeInTheDocument();
    expect(await db.listEntries({ deleted: 'only' })).toHaveLength(1);
  });

  it('then destroys that one and no other', async () => {
    const made = await put('ZZ Gone', 3);
    await put('ZZ Stays', 3);
    mount();
    const gone = await row('ZZ Gone');
    fireEvent.click(gone.getByRole('button', { name: 'Delete forever' }));
    fireEvent.click(gone.getByRole('button', { name: 'Yes, delete forever' }));
    await waitFor(async () => expect(await db.getEntry(made.id)).toBeUndefined());
    expect((await db.listEntries({ deleted: 'only' })).map((e) => e.title)).toEqual(['ZZ Stays']);
  });
});

describe('the way in, and the way round', () => {
  it('is in My Journal’s menu, and on the page when the journal is empty', async () => {
    mount(<TimelineView />);
    expect(await screen.findByRole('link', { name: 'Recently deleted' })).toHaveAttribute('href', '#/recently-deleted');
    cleanup();
    await db.createEntry({ title: 'ZZ One' });
    mount(<TimelineView />);
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('link', { name: 'Recently deleted' })).toHaveAttribute('href', '#/recently-deleted');
  });

  it('an old link to a deleted entry offers the way back, not an editor', async () => {
    const made = await put('ZZ Linked', 3);
    mount(<EntryEditor entryId={made.id} />);
    expect(await screen.findByText('This entry was deleted.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Recently deleted' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Notes')).not.toBeInTheDocument();
  });
});

describe('the sweep is wired in, and out of the way', () => {
  it('runs once the launch is over, and reads nothing before that', async () => {
    const due = await put('ZZ Due', 45);
    const later = vi.spyOn(globalThis, 'setTimeout');
    const list = vi.spyOn(db, 'listEntries');
    mount(<p>Nothing that reads the journal</p>);
    const scheduled = () => later.mock.calls.find(([, delay]) => delay === SWEEP_DELAY_MS);
    await waitFor(() => expect(scheduled(), 'the sweep was never scheduled').toBeTruthy());
    expect(list, 'startup paid for the sweep').not.toHaveBeenCalled();

    (scheduled()![0] as () => void)();
    await waitFor(async () => expect(await db.getEntry(due.id)).toBeUndefined());
  });
});
