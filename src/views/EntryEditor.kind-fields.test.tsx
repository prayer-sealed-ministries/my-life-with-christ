/**
 * The chooser offers three, and a field holding somebody's words is never
 * hidden.
 *
 * Two halves, and the second is the one that matters. Shortening a form is
 * easy; shortening it without taking a reader's writing off the screen is the
 * part worth testing. Somebody writes a sermon note, names the speaker, then
 * decides it was really a reflection — and the name they typed must not vanish
 * while staying in the file, which is how a person comes to believe their
 * writing was lost.
 *
 * `src/lib/entry-kinds.test.ts` holds the model. This holds the screen.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENTRY_KIND_LABELS, OFFERED_ENTRY_KINDS } from '../lib/entry-kinds';
import { FocusProvider } from '../app/focus';
import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { DexieStorageProvider } from '../storage/db';
import { examinedAtLeast } from '../testing/floor';
import EntryEditor from './EntryEditor';

let db: DexieStorageProvider;
let counter = 0;

beforeEach(async () => {
  window.location.hash = '#/entry/new';
  db = new DexieStorageProvider(`kind-fields-${(counter += 1)}`);
  await db.open();
});
afterEach(cleanup);

function mount(props: { entryId?: string; kindParam?: 'prayer' | 'reflection' } = {}) {
  return render(
    <RouterProvider>
      <FocusProvider>
        <StorageContextProvider provider={db}>
          <EntryEditor {...props} />
        </StorageContextProvider>
      </FocusProvider>
    </RouterProvider>,
  );
}

/*
  The editor is ready when the box this kind leads with is there. A prayer has
  no Notes box at all now, and a reflection leads with its own.
*/
const ready = async () => {
  const kind = (await screen.findByLabelText('Kind', { exact: true })) as HTMLSelectElement;
  const label =
    kind.value === 'prayer' ? 'Prayer' : kind.value === 'reflection' ? 'Reflection' : 'Notes';
  await waitFor(() => expect(screen.getByLabelText(label, { exact: true })).toBeTruthy());
};
const kindField = () => screen.getByLabelText('Kind') as HTMLSelectElement;
const options = () => [...kindField().options].map((option) => option.value);
/**
 * Reveal the fields a simple kind folds away.
 *
 * On a sermon that is the Details disclosure. On a prayer or a reflection the
 * disclosure is not rendered at all until "Add more" is pressed, so the button
 * comes first and the disclosure after it.
 */
const openDetails = (container: HTMLElement) => {
  const more = screen.queryByRole('button', { name: 'Add more' });
  if (more) fireEvent.click(more);
  const details = container.querySelector('details');
  if (details && !details.open) fireEvent.click(details.querySelector('summary')!);
  return details;
};

describe('the chooser', () => {
  it('offers exactly the three, for a new entry', async () => {
    mount();
    await ready();
    expect(options()).toEqual([...OFFERED_ENTRY_KINDS]);
    examinedAtLeast(options().length, 3, 'kinds offered');
  });

  it('shows the words a reader knows them by', async () => {
    mount();
    await ready();
    const labels = [...kindField().options].map((option) => option.textContent);
    expect(labels).toEqual(OFFERED_ENTRY_KINDS.map((kind) => ENTRY_KIND_LABELS[kind]));
  });

  it('keeps an old Bible reading saying Bible reading', async () => {
    const existing = await db.createEntry({ kind: 'reading', notes: 'Read this morning.' });
    cleanup();
    window.location.hash = `#/entry/${existing.id}`;
    mount({ entryId: existing.id });
    await ready();

    // Not merely present in the list — SELECTED. A <select> whose value
    // matches no option shows the first one, so the screen would have said
    // "Sermon" about an entry that is not one.
    expect(kindField().value).toBe('reading');
    expect(options()).toContain('reading');
  });

  it('drops the retired kind again once the reader has moved off it', async () => {
    const existing = await db.createEntry({ kind: 'letter', notes: 'Dear friend,' });
    cleanup();
    window.location.hash = `#/entry/${existing.id}`;
    mount({ entryId: existing.id });
    await ready();
    expect(options()).toContain('letter');

    fireEvent.change(kindField(), { target: { value: 'reflection' } });
    await waitFor(() => expect(kindField().value).toBe('reflection'));
    // Nothing is now a letter, so nothing offers one. Going back is a
    // deliberate one-way door, and the entry is only changed if it is saved.
    expect(options()).toEqual([...OFFERED_ENTRY_KINDS]);
  });
});

describe('speaker and series belong to a sermon', () => {
  it('offers them on a sermon', async () => {
    const { container } = mount();
    await ready();
    openDetails(container);
    expect(screen.getByLabelText('Speaker')).toBeTruthy();
    expect(screen.getByLabelText('Series')).toBeTruthy();
  });

  it.each(['prayer', 'reflection'] as const)('does not ask a %s who preached it', async (kind) => {
    const { container } = mount({ kindParam: kind });
    await ready();
    openDetails(container);
    expect(screen.queryByLabelText('Speaker')).toBeNull();
    expect(screen.queryByLabelText('Series')).toBeNull();
    // Still a real Details panel, not an empty one.
    expect(screen.getByLabelText('Date')).toBeTruthy();
    expect(screen.getByLabelText('Tags')).toBeTruthy();
  });

  it('says in the summary what the panel actually holds', async () => {
    const sermon = mount();
    await ready();
    expect(sermon.container.querySelector('summary')!.textContent).toContain('speaker');
    cleanup();

    /*
      A prayer has no panel to describe until it is asked for.

      The disclosure is not rendered at all on a prayer or a reflection — the
      date, the passage, the topics and "set this aside" are on the sheet, and
      everything else waits behind "Add more". A summary listing fields that
      are not there was the thing this test was written to prevent; the
      strongest form of that now is that there is nothing to list.
    */
    const prayer = mount({ kindParam: 'prayer' });
    await ready();
    expect(prayer.container.querySelector('details'), 'a prayer opens with a panel').toBeNull();
    expect(screen.getByRole('button', { name: 'Add more' })).toBeTruthy();

    // And once asked for, it describes what it holds — without the date,
    // which is on the sheet above it.
    fireEvent.click(screen.getByRole('button', { name: 'Add more' }));
    /*
      There is no panel on a prayer any more, which is the strongest form of
      "the summary lists what is inside": the owner's rule of 2026-12-31 is
      that "Add more" reveals the fields on the page, as the companion does,
      rather than opening a second disclosure inside the first.
    */
    expect(prayer.container.querySelector('details'), 'a prayer opens a panel inside Add more')
      .toBeNull();
    expect(screen.getByLabelText('Place')).toBeTruthy();
    expect(screen.getByLabelText('Tags')).toBeTruthy();
  });
});

describe('a field holding somebody’s words is never hidden', () => {
  it('keeps the speaker on screen when a sermon becomes a reflection', async () => {
    const { container } = mount();
    await ready();
    openDetails(container);

    fireEvent.change(screen.getByLabelText('Speaker'), { target: { value: 'Pastor Fictional' } });
    fireEvent.change(kindField(), { target: { value: 'reflection' } });
    await waitFor(() => expect(kindField().value).toBe('reflection'));

    // The whole point. Hiding it would leave the name in the saved entry and
    // off the screen — present in the file, absent from the app, and therefore
    // uneditable and apparently lost.
    expect(screen.getByLabelText('Speaker')).toHaveValue('Pastor Fictional');
  });

  it('keeps the series too, on its own', async () => {
    const { container } = mount();
    await ready();
    openDetails(container);

    fireEvent.change(screen.getByLabelText('Series'), { target: { value: 'A Fictional Series' } });
    fireEvent.change(kindField(), { target: { value: 'prayer' } });
    await waitFor(() => expect(kindField().value).toBe('prayer'));

    expect(screen.getByLabelText('Series')).toHaveValue('A Fictional Series');
    // And the empty one beside it goes, because nothing is lost by its going.
    expect(screen.queryByLabelText('Speaker')).toBeNull();
  });

  it('shows them on an old prayer that already carries a speaker', async () => {
    const existing = await db.createEntry({
      kind: 'prayer',
      notes: 'Written before the fields were sorted out.',
      speaker: 'Pastor Fictional',
    });
    cleanup();
    window.location.hash = `#/entry/${existing.id}`;
    const { container } = mount({ entryId: existing.id });
    await ready();
    openDetails(container);

    expect(screen.getByLabelText('Speaker')).toHaveValue('Pastor Fictional');
  });

  it('hides them again only once the field is emptied', async () => {
    const { container } = mount();
    await ready();
    openDetails(container);

    fireEvent.change(screen.getByLabelText('Speaker'), { target: { value: 'Pastor Fictional' } });
    fireEvent.change(kindField(), { target: { value: 'reflection' } });
    await waitFor(() => expect(kindField().value).toBe('reflection'));
    fireEvent.change(screen.getByLabelText('Speaker'), { target: { value: '  ' } });

    // Whitespace is not words. Nothing is lost, so the box goes.
    await waitFor(() => expect(screen.queryByLabelText('Speaker')).toBeNull());
  });
});
