/**
 * What this entry is about, in one row.
 *
 * The sheet used to carry six controls for choosing a passage and two more for
 * a topic, all of them open, above the box somebody came to type in. Measured
 * on an iPhone 12 at normal text: a prayer's box started 1284px down an 844px
 * screen.
 *
 * The owner's rule of 2026-12-31 is one "Add passage" button beside one "Add
 * topic", each opening its picker on request, and what is chosen shown as a
 * small tag that can be removed. Nothing was taken away — both ways of finding
 * a passage are inside the panel — and this holds that, because "we made it
 * smaller" is the kind of change that quietly loses a capability.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import EntryEditor from './EntryEditor';
import { FocusProvider } from '../app/focus';
import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { DexieStorageProvider } from '../storage/db';
import { examinedAtLeast } from '../testing/floor';

let db: DexieStorageProvider;
let counter = 0;

beforeEach(async () => {
  window.location.hash = '#/entry/new';
  db = new DexieStorageProvider(`about-row-${(counter += 1)}`);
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

const ready = (label: string) => screen.findByLabelText(label, { exact: true });
const addPassage = () => screen.getByRole('button', { name: 'Add passage' });
const addTopic = () => screen.getByRole('button', { name: 'Add topic' });

describe('the row a reader meets first', () => {
  it('is two buttons, with no picker open', async () => {
    mount('prayer');
    await ready('Prayer');

    expect(addPassage()).toHaveAttribute('aria-expanded', 'false');
    expect(addTopic()).toHaveAttribute('aria-expanded', 'false');
    // The controls behind them are not merely hidden — they are not rendered,
    // so a screen reader does not walk through eight of them to reach the box.
    expect(screen.queryByLabelText('Add a passage')).toBeNull();
    expect(screen.queryByLabelText('Book')).toBeNull();
    expect(screen.queryByLabelText('Add a topic')).toBeNull();
  });

  it('opens the passage picker, with both ways in', async () => {
    mount('prayer');
    await ready('Prayer');

    fireEvent.click(addPassage());
    await waitFor(() => expect(screen.getByLabelText('Add a passage')).toBeTruthy());

    const inside = ['Add a passage', 'Book', 'Passage'];
    for (const label of inside) {
      expect(screen.getByLabelText(label), `${label} is not in the picker`).toBeTruthy();
    }
    examinedAtLeast(inside.length, 3, 'controls inside the passage picker');
    expect(screen.getByRole('radio', { name: 'A verse' })).toBeTruthy();
    expect(addPassage()).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens the topic list, and closes the passage picker with it', async () => {
    mount('prayer');
    await ready('Prayer');

    fireEvent.click(addPassage());
    await waitFor(() => expect(screen.getByLabelText('Add a passage')).toBeTruthy());

    fireEvent.click(addTopic());
    await waitFor(() => expect(screen.getByLabelText('Add a topic')).toBeTruthy());
    // Both open at once puts the writing box off the screen again, which is
    // the whole thing this arrangement exists to prevent.
    expect(screen.queryByLabelText('Add a passage')).toBeNull();
  });

  it('closes on Escape and gives the keyboard back', async () => {
    mount('prayer');
    await ready('Prayer');

    fireEvent.click(addPassage());
    await waitFor(() => expect(screen.getByLabelText('Add a passage')).toBeTruthy());

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByLabelText('Add a passage')).toBeNull());
    expect(addPassage()).toHaveFocus();
  });

  it('shows what was chosen as a tag, and lets it go', async () => {
    mount('prayer');
    await ready('Prayer');

    fireEvent.click(addTopic());
    const picker = await screen.findByLabelText('Add a topic');
    fireEvent.change(picker, { target: { value: 'marriage' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add the chosen topic' }));

    const remove = await screen.findByRole('button', { name: /^Remove Topic: Marriage/ });
    expect(remove).toBeTruthy();
    // The section names itself once something is in it.
    expect(screen.getByRole('heading', { name: 'What this entry is about' })).toBeTruthy();

    fireEvent.click(remove);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Remove Topic: Marriage/ })).toBeNull(),
    );
    // Focus does not fall to <body> when the tag it was on disappears.
    expect(addPassage()).toHaveFocus();
  });

  it('is the same row on a reflection', async () => {
    mount('reflection');
    await ready('Reflection');
    expect(addPassage()).toBeTruthy();
    expect(addTopic()).toBeTruthy();
  });
});
