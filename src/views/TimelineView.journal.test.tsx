/**
 * My Journal: the tabs, the counts, and the search box.
 *
 * `journal-filter.test.ts` owns the decisions. This owns the screen, and in
 * particular the three things a pure function cannot be asked:
 *
 *   - that the count a screen reader hears describes the list actually shown,
 *     which is the kind of mismatch only a sighted reader ever notices;
 *   - that "nothing matches" reads differently from "nothing written", because
 *     an unexplained empty list reads as a lost journal;
 *   - that a tab disappearing does not strand the reader on it.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { DexieStorageProvider } from '../storage/db';
import { examinedAtLeast } from '../testing/floor';
import type { EntryKind } from '../types';
import TimelineView from './TimelineView';

let db: DexieStorageProvider;
let counter = 0;

beforeEach(async () => {
  window.location.hash = '#/timeline';
  db = new DexieStorageProvider(`journal-view-${(counter += 1)}`);
  await db.open();
});
afterEach(cleanup);

async function seed(rows: Array<{ kind: EntryKind; title: string; notes?: string }>) {
  for (const row of rows) {
    await db.createEntry({
      kind: row.kind,
      title: row.title,
      notes: row.notes ?? '',
      date: '2026-10-11',
    });
  }
}

function mount() {
  return render(
    <RouterProvider>
      <StorageContextProvider provider={db}>
        <TimelineView />
      </StorageContextProvider>
    </RouterProvider>,
  );
}

const ready = (title: string) => screen.findByText(title);
const filters = () => screen.getByRole('group', { name: 'Show' });
const filterButton = (name: RegExp) => within(filters()).getByRole('button', { name });
const liveText = () =>
  [...document.querySelectorAll('[aria-live="polite"]')].map((node) => node.textContent ?? '');

describe('the journal is called My Journal', () => {
  it('says so in its own heading', async () => {
    await seed([{ kind: 'sermon', title: 'ZZ Sunday' }]);
    mount();
    await ready('ZZ Sunday');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('My Journal');
    // And not the book, which is a different artefact one word away.
    expect(document.body.textContent).not.toContain('My Journey With Christ');
  });
});

describe('the tabs', () => {
  it('offers one per kind written, with counts, and All first', async () => {
    await seed([
      { kind: 'sermon', title: 'ZZ One' },
      { kind: 'sermon', title: 'ZZ Two' },
      { kind: 'prayer', title: 'ZZ Three' },
    ]);
    mount();
    await ready('ZZ One');

    const names = within(filters())
      .getAllByRole('button')
      .map((button) => button.textContent?.trim());
    expect(names).toEqual(['All (3)', 'Sermon Notes (2)', 'Prayer (1)']);
    examinedAtLeast(names.length, 3, 'filters offered');
  });

  it('narrows the list, and says which one is chosen', async () => {
    await seed([
      { kind: 'sermon', title: 'ZZ Sermon' },
      { kind: 'prayer', title: 'ZZ Prayer' },
    ]);
    mount();
    await ready('ZZ Sermon');

    fireEvent.click(filterButton(/^Prayer/));
    await waitFor(() => expect(screen.queryByText('ZZ Sermon')).toBeNull());
    expect(screen.getByText('ZZ Prayer')).toBeTruthy();
    // Pressed, not merely coloured: colour alone carries no meaning for a
    // screen reader, and this is the only signal of which filter is on.
    expect(filterButton(/^Prayer/)).toHaveAttribute('aria-pressed', 'true');
    expect(filterButton(/^All/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('offers a kind no longer on the write menu, when one was written', async () => {
    await seed([
      { kind: 'reading', title: 'ZZ An older reading' },
      { kind: 'reflection', title: 'ZZ A reflection' },
    ]);
    mount();
    await ready('ZZ An older reading');

    const names = within(filters())
      .getAllByRole('button')
      .map((button) => button.textContent?.trim());
    expect(names).toContain('Bible reading (1)');
  });

  it('shows no filters at all for an empty journal', async () => {
    mount();
    await screen.findByText('Nothing written yet');
    expect(screen.queryByRole('group', { name: 'Show' })).toBeNull();
  });
});

describe('the search box', () => {
  it('narrows inside the chosen filter', async () => {
    await seed([
      { kind: 'sermon', title: 'ZZ Prodigal', notes: 'He ran to meet him.' },
      { kind: 'sermon', title: 'ZZ Shepherd', notes: 'He left the ninety-nine.' },
      { kind: 'prayer', title: 'ZZ Prodigal prayer' },
    ]);
    mount();
    await ready('ZZ Prodigal');

    fireEvent.change(screen.getByLabelText('Search your journal'), {
      target: { value: 'ninety-nine' },
    });
    await waitFor(() => expect(screen.queryByText('ZZ Prodigal')).toBeNull());
    expect(screen.getByText('ZZ Shepherd')).toBeTruthy();
  });

  it('tells a screen reader how many of how many are showing', async () => {
    await seed([
      { kind: 'sermon', title: 'ZZ One', notes: 'alpha' },
      { kind: 'sermon', title: 'ZZ Two', notes: 'beta' },
    ]);
    mount();
    await ready('ZZ One');
    expect(liveText().join(' ')).toContain('2 entries in your journal.');

    fireEvent.change(screen.getByLabelText('Search your journal'), { target: { value: 'alpha' } });
    // The count must describe the list on screen. Announcing the whole journal
    // while a filter shows one is a mismatch only a sighted reader can catch.
    await waitFor(() => expect(liveText().join(' ')).toContain('Showing 1 of 2 entries.'));
  });
});

describe('nothing matching is not nothing written', () => {
  it('says so, and offers the way back', async () => {
    await seed([{ kind: 'sermon', title: 'ZZ Only entry' }]);
    mount();
    await ready('ZZ Only entry');

    fireEvent.change(screen.getByLabelText('Search your journal'), {
      target: { value: 'nothingmatchesthis' },
    });

    await screen.findByText('Nothing here matches');
    // Specifically NOT the empty-journal wording, which would tell somebody
    // with a full journal that they had written nothing.
    expect(screen.queryByText('Nothing written yet')).toBeNull();
    expect(document.body.textContent).toContain('None of your 1 entry matches those words.');

    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }));
    await waitFor(() => expect(screen.getByText('ZZ Only entry')).toBeTruthy());
  });

  it('names the kind when a kind is chosen, so the number is not a mystery', async () => {
    await seed([
      { kind: 'sermon', title: 'ZZ A sermon' },
      { kind: 'prayer', title: 'ZZ A prayer' },
    ]);
    mount();
    await ready('ZZ A sermon');

    fireEvent.click(filterButton(/^Sermon/));
    fireEvent.change(screen.getByLabelText('Search your journal'), {
      target: { value: 'nothingmatchesthis' },
    });

    await screen.findByText('Nothing here matches');
    // "None of 0" reads as an empty journal. The number has to be the number
    // the chosen filter actually holds.
    expect(document.body.textContent).toContain(
      'None of your 1 sermon note matches those words.',
    );
  });

  it('still says nothing written when nothing is written', async () => {
    mount();
    await screen.findByText('Nothing written yet');
    expect(screen.queryByText('Nothing here matches')).toBeNull();
  });
});
