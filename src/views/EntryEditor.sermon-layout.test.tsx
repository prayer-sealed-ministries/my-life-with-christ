/**
 * The sermon note's arrangement: the two ways in, then the passage, then the
 * topic.
 *
 * Somebody writing in a pew is holding a handout or a page of their own, and
 * the preacher has just named a passage. Those three things happen before a
 * word is typed, so they come first on the screen — and in the DOM, which is
 * the part worth testing. A layout that is right only visually is a layout a
 * keyboard and a screen reader meet in a different order, and this view already
 * uses `order-last` elsewhere, so that is not a hypothetical risk here.
 *
 * It is a sermon-only arrangement. Every assertion about the sermon has a
 * matching one about another kind, because a test that only looked at the
 * sermon would pass just as happily if the change had been made everywhere —
 * which is the change nobody asked for.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import EntryEditor from './EntryEditor';
import { FocusProvider } from '../app/focus';
import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { PlatformProvider } from '../platform/provider';
import { webPlatform } from '../platform/web';
import type { PageScanner, Recognition, ScannedPage } from '../platform/ports';
import { DexieStorageProvider } from '../storage/db';
import { forgetPendingScan } from '../scan/pending';
import { examinedAtLeast } from '../testing/floor';
import { ACTION_ROW } from '../components/styles';

const page: ScannedPage = {
  handle: 'fictional-handle',
  preview: 'data:image/png;base64,iVBORw0KGgo=',
  width: 1200,
  height: 1600,
};
const recognition: Recognition = {
  text: 'FICTIONAL-SCAN',
  lines: [{ text: 'FICTIONAL-SCAN' }],
  imageWidth: 1200,
  imageHeight: 1600,
  engine: 'fictional-engine',
  elapsedMs: 9,
};
const scanner = (supported = true): PageScanner => ({
  supported,
  capture: async () => page,
  choose: async () => page,
  recognise: async () => recognition,
  recognisePrepared: async () => ({ reason: 'unsupported' } as const),
  async discard() {},
});

let db: DexieStorageProvider;
let counter = 0;
beforeEach(async () => {
  window.location.hash = '#/entry/new';
  // The held page is module state, so a scan started in one test would be
  // resumed by the next one's editor and reopen the review sheet.
  forgetPendingScan();
  localStorage.clear();
  db = new DexieStorageProvider(`fictional-sermon-layout-${(counter += 1)}`);
  await db.open();
});
afterEach(() => {
  cleanup();
  forgetPendingScan();
});

function mount(kindParam?: 'prayer' | 'reflection' | 'reading', platformScanner = scanner()) {
  return render(
    <PlatformProvider platform={{ ...webPlatform, scanner: platformScanner }}>
      <RouterProvider>
        {/* Focus mode is shell state, so the editor's own Focus button does
            nothing without the provider that holds it. */}
        <FocusProvider>
          <StorageContextProvider provider={db}>
            <EntryEditor kindParam={kindParam} />
          </StorageContextProvider>
        </FocusProvider>
      </RouterProvider>
    </PlatformProvider>,
  );
}

/* Ready when the box this kind leads with is there: a prayer has no Notes box. */
const ready = async () => {
  const kind = (await screen.findByLabelText('Kind', { exact: true })) as HTMLSelectElement;
  const label =
    kind.value === 'prayer' ? 'Prayer' : kind.value === 'reflection' ? 'Reflection' : 'Notes';
  await waitFor(() => expect(screen.getByLabelText(label, { exact: true })).toBeTruthy());
};

/**
 * The row is the grid the two actions share.
 *
 * Found through the design system's own class rather than a copy of it: a
 * selector holding its own duplicate of the rule fails when the STYLING
 * changes, which says nothing about the arrangement this file is about.
 */
const actionRow = (container: HTMLElement) =>
  container.querySelector(`.${CSS.escape(ACTION_ROW.split(' ').at(-1)!)}`);

/**
 * Where each landmark sits in the document, by reading order.
 *
 * `compareDocumentPosition` is the question actually being asked: not "is it on
 * the page" but "does a reader reach it before the next one" — which is the
 * same order a keyboard and a screen reader use.
 */
function readingOrder(container: HTMLElement, elements: Array<Element | null>): number[] {
  const all = [...container.querySelectorAll('*')];
  return elements.map((element) => (element ? all.indexOf(element) : -1));
}

describe('a sermon note puts the two ways in first, side by side', () => {
  it('offers Import and Scan in one row', async () => {
    const { container } = mount();
    await ready();

    const row = actionRow(container);
    expect(row, 'the two actions are not in a shared row').not.toBeNull();
    const buttons = [...row!.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['Import notes', 'Scan notes']);
  });

  it('gives Import the whole row when the device cannot scan', async () => {
    const { container } = mount(undefined, scanner(false));
    await ready();

    const row = actionRow(container)!;
    expect(row.children).toHaveLength(1);
    expect(row.querySelector('button')!.textContent?.trim()).toBe('Import notes');
    // Absent, not disabled: the row has one column and the button fills it.
    expect(screen.queryByRole('button', { name: 'Scan notes' })).toBeNull();
  });

  it('offers Scan alone, full width, once notes have been imported', async () => {
    const { container } = mount();
    await ready();

    fireEvent.click(screen.getByRole('button', { name: 'Scan notes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Take photo' }));
    await waitFor(() => expect(screen.getByLabelText('Transcription')).toBeTruthy());
    fireEvent.click(screen.getByRole('radio', { name: 'Provided notes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use text' }));

    await waitFor(() => expect(actionRow(container)).not.toBeNull());
    const row = actionRow(container)!;
    expect(row.children).toHaveLength(1);
    expect(row.querySelector('button')!.textContent?.trim()).toBe('Scan notes');
  });

  it('hands the whole width to the review, with no row beside it', async () => {
    const { container } = mount();
    await ready();

    fireEvent.click(screen.getByRole('button', { name: 'Scan notes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Take photo' }));
    await waitFor(() => expect(screen.getByLabelText('Transcription')).toBeTruthy());

    // While a page is being reviewed the row is gone, so the review is not
    // sharing a line with a button that would start a second one.
    expect(actionRow(container)).toBeNull();
  });
});

describe('then the passage, then the topic — in the DOM, not only on screen', () => {
  it('reaches Import, Scan, passage and topic in that order', async () => {
    const { container } = mount();
    await ready();

    const [importIn, scanIn, passage, topic, notes] = readingOrder(container, [
      screen.getByRole('button', { name: 'Import notes' }),
      screen.getByRole('button', { name: 'Scan notes' }),
      screen.getByRole('button', { name: 'Add passage' }),
      screen.getByRole('button', { name: 'Add topic' }),
      screen.getByLabelText('Notes'),
    ]);

    examinedAtLeast([importIn, scanIn, passage, topic, notes].filter((n) => n >= 0).length, 5,
      'landmarks found on the sermon screen');
    expect(importIn).toBeLessThan(scanIn);
    expect(scanIn).toBeLessThan(passage);
    expect(passage).toBeLessThan(topic);
    expect(topic).toBeLessThan(notes);
  });

  it('does not reorder anything with CSS, so reading order is what is seen', async () => {
    const { container } = mount();
    await ready();

    // `order-*`, `flex-row-reverse` and `flex-col-reverse` all move a control
    // on screen while leaving it where it was for a keyboard. The view uses
    // `order-last` in focus mode by design, which is why this looks at the
    // sermon arrangement rather than at the whole document.
    const row = actionRow(container)!;
    const suspects = [row, ...row.querySelectorAll('*')].filter((element) =>
      /\border-\w|flex-(row|col)-reverse/.test(element.className.toString()),
    );
    expect(suspects.map((s) => s.className.toString())).toEqual([]);
  });
});

describe('focus mode keeps the writing surface, which is what it is for', () => {
  /*
    The regression this exists to stop, as a number: promoting the passage and
    the topic put the notes box 284px below the fold of a 390px phone in focus
    mode. `tests/e2e/focus.spec.ts` measured it; jsdom cannot measure anything,
    so what is held here is the arrangement that caused it.
  */
  it('puts the writing above the filing once Focus is pressed', async () => {
    const { container } = mount();
    await ready();

    const before = readingOrder(container, [
      screen.getByRole('button', { name: 'Add passage' }),
      screen.getByLabelText('Notes'),
    ]);
    expect(before[0], 'the sermon screen did not promote the passage').toBeLessThan(before[1]);

    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Leave focus mode' })).toBeTruthy(),
    );

    const after = readingOrder(container, [
      screen.getByRole('button', { name: 'Add passage' }),
      screen.getByLabelText('Notes'),
    ]);
    expect(after[1], 'focus mode still has the filing above the writing').toBeLessThan(after[0]);
  });

  it('still offers the two ways in as a row, unchanged by focus', async () => {
    const { container } = mount();
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Leave focus mode' })).toBeTruthy(),
    );

    // A reader must not meet a different Import button because they pressed
    // Focus. The row is one line, the same height the single button was.
    const row = actionRow(container);
    expect(row, 'focus mode lost the sermon row').not.toBeNull();
    expect([...row!.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual([
      'Import notes',
      'Scan notes',
    ]);
  });
});

describe('the arrangement is the sermon’s alone', () => {
  /*
    Only the kinds that keep the old sheet.

    A prayer and a reflection have their own arrangement now — the passage and
    the topics above their one box, everything else behind "Add more" — so
    they are no longer "where they were". The retired kinds are, and they are
    what this block is about.
  */
  const others = ['reading'] as const;

  it.each(others)('leaves a %s where it was', async (kind) => {
    const { container } = mount(kind);
    await ready();

    expect(actionRow(container), `a ${kind} was given the sermon row`).toBeNull();
    // The quiet way in stays, neutrally worded.
    expect(screen.getByRole('button', { name: /Import notes/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Import notes' })).toBeNull();

    // And Scan stays where it always was: beside the writing, below Notes.
    const [scanIn, notes] = readingOrder(container, [
      screen.getByRole('button', { name: 'Scan notes' }),
      screen.getByLabelText('Notes'),
    ]);
    expect(scanIn).toBeLessThan(notes);

    // The passage is still below the writing, and the topic still folded away.
    const [passage, reflection] = readingOrder(container, [
      screen.getByRole('button', { name: 'Add passage' }),
      screen.getByLabelText('Reflection'),
    ]);
    expect(passage).toBeGreaterThan(reflection);
  });

  it('checks a kind that keeps the old sheet', () => {
    examinedAtLeast(others.length, 1, 'kinds on the old sheet checked');
  });

  /*
    The disclosure must list what is in it.

    Trivial-looking and worth a test: the summary is the only description a
    reader gets of a shut panel, and one that still advertises "topics" after
    the topic moved sends somebody in to hunt for a control that is not there.
  */
  it('stops advertising topics once the topic has moved out', async () => {
    const sermon = mount();
    await ready();
    const summary = () => sermon.container.querySelector('summary')!.textContent ?? '';
    expect(summary()).toContain('prayer');
    expect(summary(), 'the sermon panel still lists a topic it no longer holds').not.toContain(
      'topics',
    );
    cleanup();

    // A reflection has no panel at all until "Add more" is pressed, so there
    // is nothing left to advertise wrongly.
    const reflection = mount('reflection');
    await ready();
    expect(reflection.container.querySelector('details')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add topic' }), 'a reflection hid its topics').toBeTruthy();
  });
});
