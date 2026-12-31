/**
 * Deleting from My Journal, and putting it back.
 *
 * The thing being protected is somebody's writing, so the assertions are
 * mostly about what must NOT happen: nothing goes without a second tap, a
 * failed delete leaves the journal untouched, and an Undo restores the entry
 * rather than a copy of it — same id, same dates, same anchors.
 *
 * `recently-deleted.test.ts` owns the holder. This owns the screen and the
 * round trip through storage.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { forgetDeleted } from '../lib/recently-deleted';
import { DexieStorageProvider } from '../storage/db';
import { examinedAtLeast } from '../testing/floor';
import type { Entry } from '../types';
import TimelineView from './TimelineView';

let db: DexieStorageProvider;
let counter = 0;

beforeEach(async () => {
  window.location.hash = '#/timeline';
  forgetDeleted();
  db = new DexieStorageProvider(`journal-delete-${(counter += 1)}`);
  await db.open();
});
afterEach(() => {
  cleanup();
  forgetDeleted();
});

async function seed(titles: string[]): Promise<Entry[]> {
  const made: Entry[] = [];
  for (const title of titles) {
    made.push(
      await db.createEntry({ kind: 'sermon', title, notes: `Notes for ${title}`, date: '2026-10-11' }),
    );
  }
  return made;
}

const mount = () =>
  render(
    <RouterProvider>
      <StorageContextProvider provider={db}>
        <TimelineView />
      </StorageContextProvider>
    </RouterProvider>,
  );

const row = (title: string) => screen.getByText(title).closest('li') as HTMLElement;
/*
  Selecting starts behind the small menu now.

  The owner's rule of 2026-12-31 moved it there so that two entries fit on an
  iPhone 12 without scrolling: the journal's own controls were taking the
  first screen and a half. The flow after it is unchanged, which is what every
  test below is about.
*/
const startSelecting = () => {
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
  fireEvent.click(screen.getByRole('button', { name: 'Select entries' }));
};
const tick = (title: string) => fireEvent.click(within(row(title)).getByRole('checkbox'));

describe('selecting', () => {
  it('turns the rows into checkboxes, and back', async () => {
    await seed(['ZZ One', 'ZZ Two']);
    mount();
    await screen.findByText('ZZ One');

    // Ordinarily the whole card is a link, which is what a reader taps almost
    // every time.
    expect(within(row('ZZ One')).getByRole('link')).toBeTruthy();

    startSelecting();
    await waitFor(() => expect(within(row('ZZ One')).getByRole('checkbox')).toBeTruthy());
    // And not a link as well: a row that both opens and ticks is a row where
    // the wrong one happens.
    expect(within(row('ZZ One')).queryByRole('link')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(within(row('ZZ One')).getByRole('link')).toBeTruthy());
  });

  it('will not delete until something is chosen', async () => {
    await seed(['ZZ One']);
    mount();
    await screen.findByText('ZZ One');
    startSelecting();

    expect(screen.getByRole('button', { name: /^Delete/ })).toBeDisabled();
    tick('ZZ One');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete (1)' })).toBeEnabled());
  });
});

describe('deleting', () => {
  it('asks first, and keeps everything if the answer is no', async () => {
    await seed(['ZZ One', 'ZZ Two']);
    mount();
    await screen.findByText('ZZ One');
    startSelecting();
    tick('ZZ One');

    fireEvent.click(screen.getByRole('button', { name: 'Delete (1)' }));
    await screen.findByText('Delete this entry?');
    fireEvent.click(screen.getByRole('button', { name: 'Keep them' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete (1)' })).toBeTruthy());
    expect(await db.listEntries()).toHaveLength(2);
  });

  it('deletes what was ticked, and nothing else', async () => {
    const made = await seed(['ZZ One', 'ZZ Two', 'ZZ Three']);
    mount();
    await screen.findByText('ZZ One');
    startSelecting();
    tick('ZZ One');
    tick('ZZ Three');

    fireEvent.click(screen.getByRole('button', { name: 'Delete (2)' }));
    await screen.findByText('Delete these 2 entries?');
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    await waitFor(async () => {
      const left = await db.listEntries();
      expect(left.map((entry) => entry.title)).toEqual(['ZZ Two']);
    });
    examinedAtLeast(made.length, 3, 'entries seeded');
  });
});

describe('undo', () => {
  it('puts back the entry that was there, not a copy of it', async () => {
    const [one] = await seed(['ZZ One', 'ZZ Two']);
    mount();
    await screen.findByText('ZZ One');
    startSelecting();
    tick('ZZ One');
    fireEvent.click(screen.getByRole('button', { name: 'Delete (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await screen.findByText('1 entry deleted.');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(async () => {
      const back = await db.getEntry(one.id);
      expect(back, 'the entry did not come back').toBeTruthy();
      // The whole claim: the same entry, not a new one wearing its words. A
      // fresh id would orphan every anchor and change what the export holds.
      expect(back).toEqual(one);
    });
  });

  it('offers the undo once, and then not again', async () => {
    await seed(['ZZ One']);
    mount();
    await screen.findByText('ZZ One');
    startSelecting();
    tick('ZZ One');
    fireEvent.click(screen.getByRole('button', { name: 'Delete (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await screen.findByText('1 entry deleted.');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    // An Undo button still on screen would be offering work already undone.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull());
  });

  it('says plainly how long the offer lasts', async () => {
    await seed(['ZZ One']);
    mount();
    await screen.findByText('ZZ One');
    startSelecting();
    tick('ZZ One');
    fireEvent.click(screen.getByRole('button', { name: 'Delete (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    // An offer that quietly expires is worse than one that never appeared.
    await screen.findByText(/until you reload or close the app/);
  });

  /*
    Named "Keep deleted" rather than "Dismiss".

    The export reminder on this screen has a Dismiss of its own, so a query
    for "Dismiss" matched one or two controls depending on which banner was
    up — which is why this test failed intermittently under a full-suite run
    and passed alone. The ambiguity was real for a reader too.
  */
  it('can be kept deleted, and then the entry stays gone', async () => {
    await seed(['ZZ One']);
    mount();
    await screen.findByText('ZZ One');
    startSelecting();
    tick('ZZ One');
    fireEvent.click(screen.getByRole('button', { name: 'Delete (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await screen.findByText('1 entry deleted.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep deleted' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull());
    expect(await db.listEntries()).toHaveLength(0);
  });
});

describe('when storage refuses', () => {
  it('says nothing was deleted, and nothing was', async () => {
    const made = await seed(['ZZ One', 'ZZ Two']);
    mount();
    await screen.findByText('ZZ One');

    // One transaction reads and marks them, so a failure anywhere in it must
    // leave every ticked entry live rather than some of them.
    const original = db.setDeletedAt.bind(db);
    db.setDeletedAt = async () => {
      throw new Error('fictional storage failure');
    };

    startSelecting();
    tick('ZZ One');
    fireEvent.click(screen.getByRole('button', { name: 'Delete (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await screen.findByText('Nothing was deleted. Your journal is unchanged.');
    db.setDeletedAt = original;
    expect(await db.listEntries()).toHaveLength(made.length);
  });
});
