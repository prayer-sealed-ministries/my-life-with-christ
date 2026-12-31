/**
 * One entry, saved twice.
 *
 * Four ways this could happen were measured on 2026-12-31 against the built
 * app, and none of them does it: a double tap on Save, Save pressed while the
 * recovery draft is still being written, a reload in the middle of a save, and
 * the same journal open in two tabs. A fifth does.
 *
 * A recovery draft outlives the sheet it came from, which is deliberate —
 * starting a new entry must never disturb unfinished work. But nothing says a
 * draft is waiting when a fresh sheet is started, so the same sermon gets
 * written again and saved; and the leftover draft, offered from Home and from
 * the Drafts tab, then saves a second entry carrying the identical words.
 *
 * The guard is the smallest one that catches every route to that outcome: a
 * save that would CREATE an entry whose words already exist says so once and
 * keeps the draft. Pressing Save again keeps the copy, because two copies of a
 * sermon is a judgement only the person writing it can make.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import EntryEditor from './EntryEditor';
import { FocusProvider } from '../app/focus';
import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { DexieStorageProvider } from '../storage/db';

let db: DexieStorageProvider;
let counter = 0;

beforeEach(async () => {
  window.location.hash = '#/entry/new';
  db = new DexieStorageProvider(`duplicate-${(counter += 1)}`);
  await db.open();
});
afterEach(cleanup);

function mount(kindParam?: 'prayer' | 'reflection') {
  return render(
    <RouterProvider>
      <FocusProvider>
        <StorageContextProvider provider={db}>
          <EntryEditor kindParam={kindParam} />
        </StorageContextProvider>
      </FocusProvider>
    </RouterProvider>,
  );
}

const save = () => screen.getByRole('button', { name: 'Save' });

/** Write a sermon sheet with these words, and press Save once. */
async function write(title: string, notes: string) {
  const titleBox = await screen.findByLabelText('Title', { exact: false });
  fireEvent.change(titleBox, { target: { value: title } });
  const notesBox = await screen.findByLabelText('Notes', { exact: true });
  fireEvent.change(notesBox, { target: { value: notes } });
}

describe('an entry whose words are already in the journal', () => {
  it('is not created silently, and the writing is kept while the reader decides', async () => {
    await db.createEntry({
      kind: 'sermon',
      title: 'The sower and the seed',
      notes: 'The seed is the word of God.',
      date: '2026-12-20',
    });

    mount();
    await write('The sower and the seed', 'The seed is the word of God.');
    fireEvent.click(save());

    expect(await screen.findByText(/already have an entry with these words/i)).toBeInTheDocument();
    expect(await db.listEntries()).toHaveLength(1);
    // The words are still on the screen: nothing was cleared, discarded or
    // navigated away from while the reader decides.
    expect(screen.getByLabelText('Notes', { exact: true })).toHaveValue('The seed is the word of God.');
  });

  it('names the entry it means, so the reader can tell which one', async () => {
    await db.createEntry({
      kind: 'sermon',
      title: 'The sower and the seed',
      notes: 'The seed is the word of God.',
      date: '2026-12-20',
    });

    mount();
    await write('The sower and the seed', 'The seed is the word of God.');
    fireEvent.click(save());

    const warning = await screen.findByText(/already have an entry with these words/i);
    expect(warning.textContent).toContain('The sower and the seed');
    expect(warning.textContent).toMatch(/December 20, 2026|20 December 2026/);
  });

  it('is saved on the second press, because a deliberate copy is the reader’s to make', async () => {
    await db.createEntry({
      kind: 'sermon',
      title: 'The sower and the seed',
      notes: 'The seed is the word of God.',
      date: '2026-12-20',
    });

    mount();
    await write('The sower and the seed', 'The seed is the word of God.');
    fireEvent.click(save());
    await screen.findByText(/already have an entry with these words/i);

    fireEvent.click(save());
    await waitFor(async () => {
      expect(await db.listEntries()).toHaveLength(2);
    });
  });
});

describe('what the guard must never do', () => {
  it('leaves an entry with different words alone', async () => {
    await db.createEntry({
      kind: 'sermon',
      title: 'On patience',
      notes: 'Waiting is not wasted.',
      date: '2026-12-20',
    });

    mount();
    await write('On patience', 'Waiting is not wasted, and it is not idle.');
    fireEvent.click(save());

    await waitFor(async () => {
      expect(await db.listEntries()).toHaveLength(2);
    });
    expect(screen.queryByText(/already have an entry with these words/i)).not.toBeInTheDocument();
  });

  it('leaves an entry of a different kind alone', async () => {
    await db.createEntry({
      kind: 'sermon',
      title: 'For my family',
      notes: 'The same words, a different kind.',
      date: '2026-12-20',
    });

    mount('reflection');
    const titleBox = await screen.findByLabelText('Title', { exact: false });
    fireEvent.change(titleBox, { target: { value: 'For my family' } });
    const box = await screen.findByLabelText('Reflection', { exact: true });
    fireEvent.change(box, { target: { value: 'The same words, a different kind.' } });
    fireEvent.click(save());

    await waitFor(async () => {
      expect(await db.listEntries()).toHaveLength(2);
    });
    expect(screen.queryByText(/already have an entry with these words/i)).not.toBeInTheDocument();
  });

  it('does not warn when the journal is empty', async () => {
    mount();
    await write('The first one', 'Nothing to be a copy of.');
    fireEvent.click(save());

    await waitFor(async () => {
      expect(await db.listEntries()).toHaveLength(1);
    });
    expect(screen.queryByText(/already have an entry with these words/i)).not.toBeInTheDocument();
  });
});
