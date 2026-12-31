/**
 * The sheet fits the kind: one box, a few facts, and "Add more".
 *
 * The owner's rule of 2026-12-30, held here because it is the kind of thing a
 * later tidy-up undoes by accident — putting the prose boxes back in a fixed
 * order looks like consistency and costs somebody the box they sat down to
 * write.
 *
 * Two guarantees are asserted harder than the arrangement itself, because they
 * are the ones that lose writing rather than merely annoy: a field holding
 * words always shows, and switching kind never clears any of them.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  db = new DexieStorageProvider(`sheet-${(counter += 1)}`);
  await db.open();
});
afterEach(cleanup);

function mount(kindParam?: 'prayer' | 'reflection', entryId?: string) {
  return render(
    <RouterProvider>
      <FocusProvider>
        <StorageContextProvider provider={db}>
          <EntryEditor kindParam={kindParam} entryId={entryId} />
        </StorageContextProvider>
      </FocusProvider>
    </RouterProvider>,
  );
}

const boxLabels = () =>
  ['Notes', 'Reflection', 'Prayer'].filter((label) =>
    screen.queryByLabelText(label, { exact: true }),
  );
const ready = (label: string) => screen.findByLabelText(label, { exact: true });
const addMore = () => screen.queryByRole('button', { name: 'Add more' });

describe('a prayer is one box and a few facts', () => {
  it('leads with the prayer box and nothing else', async () => {
    mount('prayer');
    await ready('Prayer');
    expect(boxLabels()).toEqual(['Prayer']);
  });

  it('keeps the facts a prayer has, on the sheet', async () => {
    const { container } = mount('prayer');
    await ready('Prayer');

    for (const label of ['Kind', 'Title', 'Date']) {
      expect(screen.getByLabelText(label), `a prayer lost ${label}`).toBeTruthy();
    }
    // The passage and the topic are a button each now, opening a picker when
    // asked: the owner's rule of 2026-12-31, so that the box a reader came to
    // type in is on the first screen.
    for (const name of ['Add passage', 'Add topic']) {
      expect(screen.getByRole('button', { name }), `a prayer lost ${name}`).toBeTruthy();
    }
    expect(screen.getByLabelText(/Set this entry aside/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();

    // None of it behind a disclosure, and no disclosure to open.
    expect(container.querySelector('details'), 'a prayer opens with a panel').toBeNull();
    expect(screen.getByRole('button', { name: 'Add topic' }).closest('details')).toBeNull();
  });

  it('asks nothing about a sermon', async () => {
    mount('prayer');
    await ready('Prayer');
    // Helper text that fits the kind — all of it, not only the box's own
    // hint. The page's invitation said "Write the notes now" and the reason
    // Save was disabled said "write a note, a reflection, or a title first",
    // both above a sheet with no notes box on it.
    expect(document.body.textContent).not.toContain('What was taught');
    expect(document.body.textContent).not.toContain('Write the notes now');
    expect(document.body.textContent).toContain('Write the prayer now');
    expect(document.body.textContent).toContain('write your prayer, or a title first');
    expect(screen.queryByLabelText('Speaker')).toBeNull();
    expect(screen.queryByLabelText('Series')).toBeNull();
  });
});

describe('a reflection is the same, with its own box', () => {
  it('leads with the reflection box', async () => {
    mount('reflection');
    await ready('Reflection');
    expect(boxLabels()).toEqual(['Reflection']);
  });

  it('is invited to write a reflection, not notes', async () => {
    mount('reflection');
    await ready('Reflection');
    expect(document.body.textContent).toContain('Write the reflection now');
    expect(document.body.textContent).not.toContain('Write the notes now');
    expect(document.body.textContent).toContain('write your reflection, or a title first');
  });
});

describe('sermon notes keep every field', () => {
  it('offers all three boxes and no Add more', async () => {
    const { container } = mount();
    await ready('Notes');

    // All three, and the prayer in the panel where it has always been — a
    // closed <details> still renders its contents, which is why this counts
    // boxes rather than opening anything.
    expect(boxLabels()).toEqual(['Notes', 'Reflection', 'Prayer']);
    expect(container.querySelector('details'), 'a sermon lost its panel').not.toBeNull();
    expect(addMore(), 'a sermon was given an Add more button').toBeNull();
  });
});

describe('"Add more" reveals everything, at once', () => {
  it('brings back the fields a prayer folds away', async () => {
    mount('prayer');
    await ready('Prayer');
    expect(screen.queryByLabelText('Notes', { exact: true })).toBeNull();

    fireEvent.click(addMore()!);
    await waitFor(() => expect(screen.getByLabelText('Notes', { exact: true })).toBeTruthy());

    // One button, not a field at a time.
    const revealed = ['Notes', 'Reflection', 'Place', 'Tags'];
    for (const label of revealed) {
      expect(screen.getByLabelText(label, { exact: true }), `Add more left ${label} behind`).toBeTruthy();
    }
    examinedAtLeast(revealed.length, 4, 'fields revealed by Add more');
    expect(screen.getByRole('button', { name: 'Fewer fields' })).toBeTruthy();
  });
});

describe('setting an entry aside says what it does', () => {
  /*
   * The words alone read as "and the rest are not kept". They are kept: the
   * archive carries every entry either way, and the mark decides what comes
   * FIRST in the book. Each clause below was checked against the exporter —
   * `renderBook` puts the marked entries in the opening section, and
   * `renderForDescendants` lists them — rather than written from memory.
   */
  it('names it the way the website does, and explains it', async () => {
    mount('prayer');
    await ready('Prayer');

    const box = screen.getByLabelText('Set this entry aside for those who come after me.');
    expect(box).toBeTruthy();

    // The explanation is attached to the control, not merely near it.
    const describedBy = box.getAttribute('aria-describedby');
    expect(describedBy, 'the checkbox explains nothing to a screen reader').toBeTruthy();
    const hint = document.getElementById(describedBy!);
    expect(hint?.textContent).toContain('exported either way');
    expect(hint?.textContent).toContain('For those who come after');
  });

  it('does not claim that unmarked entries are left out', async () => {
    mount('prayer');
    await ready('Prayer');
    // The failure this guards against is a reassuring rewrite that quietly
    // says the opposite of what the exporter does.
    expect(document.body.textContent).not.toMatch(/only (these|marked)/i);
    expect(document.body.textContent).toContain('Everything is exported either way');
  });

  it('still stores a plain boolean, unchanged', async () => {
    mount('prayer');
    fireEvent.change(await ready('Prayer'), { target: { value: 'Keep this one.' } });
    fireEvent.click(screen.getByLabelText('Set this entry aside for those who come after me.'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(async () => {
      const [saved] = await db.listEntries();
      expect(saved?.forDescendants).toBe(true);
    });
  });
});

describe('the cursor waits in the box this kind is about', () => {
  /*
   * The owner's rule names it: "My prayer (main box, cursor here)". It was the
   * one part of the sheet that was not done — fast capture looked inside the
   * NOTES box for a textarea to claim, and a prayer does not render one, so
   * the cursor stayed on the shell's heading wrapper. Measured on the built
   * app before this test existed: `document.activeElement` was BODY on a new
   * prayer, the heading wrapper on a new reflection, and the notes box only on
   * a sermon.
   */
  for (const [kind, box] of [
    [undefined, 'Notes'],
    ['prayer', 'Prayer'],
    ['reflection', 'Reflection'],
  ] as const) {
    it(`puts it in ${box} on a new ${kind ?? 'sermon'}`, async () => {
      mount(kind);
      const target = await ready(box);
      await waitFor(() => expect(document.activeElement).toBe(target));
    });
  }
});

describe('a prayer does not offer an import above the prayer', () => {
  const importButton = () => screen.queryByRole('button', { name: /Import notes/ });

  it('waits behind Add more, and comes back with everything else', async () => {
    mount('prayer');
    await ready('Prayer');
    expect(importButton(), 'a prayer leads with an import button').toBeNull();

    fireEvent.click(addMore()!);
    await waitFor(() => expect(screen.getByLabelText('Notes', { exact: true })).toBeTruthy());
    expect(importButton(), 'Add more left the import behind').not.toBeNull();
  });

  it('is still on the sheet for a sermon, where it is the way in', async () => {
    mount();
    await ready('Notes');
    expect(importButton()).not.toBeNull();
  });
});

describe('"Add more" reveals each field once', () => {
  /*
   * Found by opening the built app and counting, not by reading the code.
   *
   * The topic section is one JSX value placed in two positions — on the sheet
   * for a prayer and inside the panel for every other kind — and the panel's
   * placement was not excluding the kinds that already had it. Pressing "Add
   * more" on a prayer rendered it twice: two Topics headings, two "Add a
   * topic" selects, and two controls carrying the same id, so the label
   * pointed at whichever the browser found first and a screen reader was
   * offered the same control twice.
   */
  for (const kind of ['prayer', 'reflection'] as const) {
    it(`shows one Topics section on a ${kind}, open or closed`, async () => {
      mount(kind);
      await ready(kind === 'prayer' ? 'Prayer' : 'Reflection');

      expect(screen.getAllByRole('button', { name: 'Add topic' })).toHaveLength(1);

      fireEvent.click(addMore()!);
      await waitFor(() => expect(screen.getByLabelText('Place')).toBeTruthy());

      expect(
        screen.getAllByRole('button', { name: 'Add topic' }),
        'Add more rendered the topic control a second time',
      ).toHaveLength(1);
      expect(
        screen.getAllByRole('heading', { name: 'What this entry is about' }),
        'Add more rendered a second About section',
      ).toHaveLength(1);
    });

    it(`gives every control on a ${kind} an id of its own`, async () => {
      const { container } = mount(kind);
      await ready(kind === 'prayer' ? 'Prayer' : 'Reflection');
      fireEvent.click(addMore()!);
      await waitFor(() => expect(screen.getByLabelText('Place')).toBeTruthy());

      const ids = [...container.querySelectorAll('[id]')].map((el) => el.id);
      examinedAtLeast(ids.length, 8, `elements with ids on a ${kind}`);
      const duplicated = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
      expect(duplicated.join(', '), 'two controls are sharing one id').toBe('');
    });
  }

  it('reveals the fields on the page, with no second disclosure', async () => {
    const { container } = mount('prayer');
    await ready('Prayer');
    fireEvent.click(addMore()!);
    await waitFor(() => expect(screen.getByLabelText('Place')).toBeTruthy());

    /*
      The owner's rule of 2026-12-31: "Add more" reveals the extra fields right
      there on the page, as the companion website does. A `<details>` inside it
      was a box in a box — and a summary that then had to list what was in the
      second box, which is where the last round of this went wrong.
    */
    expect(container.querySelector('details'), 'Add more opened a panel inside itself').toBeNull();
    for (const label of ['Place', 'Tags']) {
      expect(screen.getByLabelText(label), `${label} was not revealed`).toBeTruthy();
    }
  });
});

describe('a field holding words always shows, whatever the kind says', () => {
  it('keeps notes on screen when a sermon becomes a prayer', async () => {
    mount();
    await ready('Notes');
    fireEvent.change(screen.getByLabelText('Notes', { exact: true }), {
      target: { value: 'Written as a sermon note.' },
    });

    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'prayer' } });
    await waitFor(() =>
      expect((screen.getByLabelText('Kind') as HTMLSelectElement).value).toBe('prayer'),
    );

    // The whole point: hiding it would leave the words in the entry and off
    // the screen, which is how a person concludes their writing was lost.
    expect(screen.getByLabelText('Notes', { exact: true })).toHaveValue(
      'Written as a sermon note.',
    );
    expect(screen.getByLabelText('Prayer', { exact: true })).toBeTruthy();
  });

  it('keeps the panel open when it is holding something', async () => {
    const { container } = mount();
    await ready('Notes');
    fireEvent.click(within(container.querySelector('details')!).getByText(/^Details/));
    fireEvent.change(screen.getByLabelText('Speaker'), { target: { value: 'Pastor Fictional' } });

    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'prayer' } });
    await waitFor(() =>
      expect((screen.getByLabelText('Kind') as HTMLSelectElement).value).toBe('prayer'),
    );

    expect(screen.getByLabelText('Speaker')).toHaveValue('Pastor Fictional');
  });

  it('switching kind never clears a word', async () => {
    mount();
    await ready('Notes');
    fireEvent.change(screen.getByLabelText('Notes', { exact: true }), { target: { value: 'N' } });
    fireEvent.change(screen.getByLabelText('Reflection', { exact: true }), {
      target: { value: 'R' },
    });

    for (const kind of ['prayer', 'reflection', 'sermon']) {
      fireEvent.change(screen.getByLabelText('Kind'), { target: { value: kind } });
      await waitFor(() =>
        expect((screen.getByLabelText('Kind') as HTMLSelectElement).value).toBe(kind),
      );
      expect(screen.getByLabelText('Notes', { exact: true }), `notes vanished on ${kind}`).toHaveValue('N');
      expect(
        screen.getByLabelText('Reflection', { exact: true }),
        `reflection vanished on ${kind}`,
      ).toHaveValue('R');
    }
  });

  it('a prayer that already holds a prayer saves it unchanged', async () => {
    const existing = await db.createEntry({
      kind: 'prayer',
      prayer: 'For a quiet heart.',
      tagsText: undefined,
      tags: ['grace'],
      speaker: 'Someone',
    } as never);
    cleanup();
    window.location.hash = `#/entry/${existing.id}`;
    mount(undefined, existing.id);
    await ready('Prayer');

    // Both are on screen because both hold something — and neither is written
    // back as blank by a sheet that happens not to lead with them.
    expect(screen.getByLabelText('Prayer', { exact: true })).toHaveValue('For a quiet heart.');
    expect(screen.getByLabelText('Speaker')).toHaveValue('Someone');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => {
      const saved = await db.getEntry(existing.id);
      expect(saved!.prayer).toBe('For a quiet heart.');
      expect(saved!.speaker).toBe('Someone');
      expect(saved!.tags).toEqual(['grace']);
    });
  });
});
