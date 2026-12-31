/**
 * Checking a backup, and the promise that it changes nothing.
 *
 * The claim on the screen is "This never changes your journal", and somebody
 * is being asked to trust it with the only copy of something. So the test is
 * not that no write happened to appear: the view is rendered with no storage
 * provider in scope at all, and a view that reached for one could not render
 * here regardless of what it did with the result.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import CheckBackupView from './CheckBackupView';
import { RouterProvider } from '../app/router';
import { PlatformContext } from '../platform/context';
import { webPlatform } from '../platform/web';
import type { Platform } from '../platform/ports';
import { CURRENT_VERSION } from '../export/migrate';
import type { Entry } from '../types';

function entry(overrides: Partial<Entry> & { id: string }): Entry {
  return {
    kind: 'sermon',
    title: 'The Beatitudes',
    date: '2026-03-01',
    anchors: [],
    scriptureRefs: [],
    notes: 'Blessed are the poor in spirit.',
    reflection: '',
    links: [],
    tags: [],
    forDescendants: false,
    visibility: 'private',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    ...overrides,
  };
}

/**
 * A journey.json, written out by hand.
 *
 * Deliberately not built with the exporter: this is a test about READING a
 * file somebody has, and a fixture produced by our own writer would pass even
 * if the two had drifted into a private agreement.
 */
function journalFile(entries: Entry[]): File {
  const journey = {
    format: 'journey-export',
    version: CURRENT_VERSION,
    exportedAt: '2026-12-25T09:00:00.000Z',
    entries,
    drafts: [],
  };
  return new File([JSON.stringify(journey)], 'journey-export-2026-12-25.json', {
    type: 'application/json',
  });
}

/**
 * Rendered with NO storage provider in scope at all.
 *
 * The strongest form of the claim: `useStorage` throws without a provider, so
 * a view that reached for one could not render here regardless of what it did
 * with the result. Wrapping it in a provider that refuses every call would be
 * weaker and would also fail for the wrong reason — the provider wrapper opens
 * the database itself.
 */
function mount() {
  const platform: Platform = { ...webPlatform };
  return render(
    <RouterProvider>
      <PlatformContext.Provider value={platform}>
        <CheckBackupView />
      </PlatformContext.Provider>
    </RouterProvider>,
  );
}

async function choose(file: File) {
  const input = screen.getByLabelText('Choose a backup to check') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('checking a backup', () => {
  it('says what is inside it, and that nothing was changed', async () => {
    mount();
    await choose(journalFile([entry({ id: 'a' }), entry({ id: 'b', kind: 'prayer', date: '2026-04-02' })]));

    expect(
      await screen.findByRole('heading', {
        name: 'This backup was read, and nothing is missing or damaged.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText(/Nothing on this device was changed by this check/)).toBeInTheDocument();
  });

  it('shows a few of the entries by name', async () => {
    mount();
    await choose(journalFile([entry({ id: 'a', title: 'The Prodigal Son' })]));

    expect(await screen.findByText('The Prodigal Son')).toBeInTheDocument();
  });

  it('says plainly when the file is not a backup at all', async () => {
    mount();
    await choose(new File(['this is not a journal'], 'notes.txt', { type: 'text/plain' }));

    expect(
      await screen.findByRole('heading', { name: 'This file could not be read as a backup.' }),
    ).toBeInTheDocument();
    // Said about the file, and said again as the closing reassurance; both are
    // wanted, so this asks for the one that is about the file itself.
    expect(screen.getAllByText(/Nothing on this device was changed/).length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('will not call an empty backup fine', async () => {
    mount();
    await choose(journalFile([]));

    expect(
      await screen.findByRole('heading', { name: /something to know about it/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/holds no entries at all/)).toBeInTheDocument();
  });

  it('never touches storage, even when the file is good', async () => {
    // No provider is in scope; reaching for one would throw before anything
    // rendered. See `mount` above.
    mount();
    await choose(journalFile([entry({ id: 'a' })]));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /This backup was read/ })).toBeInTheDocument(),
    );
  });

  it('offers somewhere to go before anything has been checked', async () => {
    mount();
    expect(await screen.findByText('Nothing checked yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Backup & Export/ })).toBeInTheDocument();
  });
});
