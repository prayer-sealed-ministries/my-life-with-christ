/**
 * Thirty days to change your mind.
 *
 * Deleting an entry has always been two taps and an Undo that lasted as long
 * as the screen. That is the right shape for the mistake you notice at once,
 * and no shape at all for the one you notice on Thursday. This is the second
 * chance: every word still here, every id and timestamp unchanged, and a date
 * when it stops being true.
 *
 * WHAT THIS SCREEN SAYS OUT LOUD
 *
 * How long is left, and that the sweep happens when the app is next opened —
 * because it does. Nothing runs while the app is closed, so an entry whose
 * thirty days passed in March is still here in June until somebody opens the
 * app, and a screen that said "deleted on 3 March" without that would be
 * describing a schedule the product does not keep.
 *
 * "Delete forever" asks first. It is the only control in the product that
 * destroys writing on purpose and at once.
 */

import { useState } from 'react';

import { Button, Card, EmptyState, LiveRegion, Spinner, Tag } from '../components/ui';
import { Link } from '../app/router';
import { useStorage, useStorageQuery } from '../app/storage';
import { ENTRY_KIND_LABELS } from '../lib/entry-kinds';
import { formatDay } from '../lib/dates';
import { settleDeleted } from '../lib/recently-deleted';
import { destroyDeleted } from '../lib/sweep-deleted';
import { RECENTLY_DELETED_DAYS, daysLeftBeforeSweep } from '../storage/semantics';
import type { Entry } from '../types';

const NONE: Entry[] = [];

export default function RecentlyDeletedView() {
  const { storage, touch } = useStorage();
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState('');
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');

  const { data: deleted, loading } = useStorageQuery(
    (provider) => provider.listEntries({ deleted: 'only' }),
    [],
    NONE,
  );

  // Taken once per render rather than per row: fifty rows asking the clock
  // fifty times can disagree with each other across midnight.
  const now = new Date();

  async function restore(entry: Entry) {
    setBusy(entry.id);
    setFailure('');
    try {
      // Clears the one field that put it here, on the entry as it is stored
      // now. This list may be minutes old, and writing back the copy it holds
      // would undo anything saved to the entry since.
      const [found] = await storage.setDeletedAt([entry.id], null);
      settleDeleted(entry.id);
      setMessage(found
        ? `${entry.title.trim() || 'Untitled'} is back in your journal.`
        : `${entry.title.trim() || 'Untitled'} had already been deleted for good.`);
      touch();
    } catch {
      setFailure('That could not be put back. Nothing was changed.');
    } finally {
      setBusy('');
    }
  }

  async function deleteForever(entry: Entry) {
    setBusy(entry.id);
    setFailure('');
    try {
      const gone = await destroyDeleted(storage, entry.id);
      settleDeleted(entry.id);
      setMessage(gone
        ? `${entry.title.trim() || 'Untitled'} was deleted for good.`
        : `${entry.title.trim() || 'Untitled'} was not deleted: it is no longer in Recently deleted.`);
      setConfirming('');
      touch();
    } catch {
      setFailure('That could not be deleted. Nothing was changed.');
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Recently deleted</h1>
      <p className="measure mt-2 text-ink-soft">
        A deleted entry waits here for {RECENTLY_DELETED_DAYS} days, with every word still in it.
        Put it back at any time before that.
      </p>
      <p className="measure mt-2 text-sm text-ink-soft">
        Nothing is removed while the app is closed: an entry whose time is up goes the next time
        you open My Life With Christ. Until then it is still here, and still yours to restore.
      </p>

      {loading ? <Spinner label="Reading" /> : null}

      {failure ? (
        <p role="alert" className="mt-4 text-sm text-red-800 dark:text-red-300">
          {failure}
        </p>
      ) : null}
      <LiveRegion message={message} />

      {!loading && deleted.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Nothing here">
            <p>
              Entries you delete will wait here for {RECENTLY_DELETED_DAYS} days.{' '}
              <Link to={{ name: 'timeline' }} className="underline">
                My Journal
              </Link>{' '}
              is where they are now.
            </p>
          </EmptyState>
        </div>
      ) : null}

      {deleted.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {deleted.map((entry) => {
            const left = daysLeftBeforeSweep(entry, now);
            return (
              <li key={entry.id}>
                <Card className="space-y-2">
                  <div>
                    <p className="font-medium text-ink">{entry.title.trim() || 'Untitled'}</p>
                    <p className="text-sm text-ink-soft">
                      {ENTRY_KIND_LABELS[entry.kind] ?? entry.kind} · {formatDay(entry.date)}
                    </p>
                  </div>

                  <p>
                    {/* The number, in words that are true at zero as well. */}
                    <Tag>
                      {left === 0
                        ? 'Goes when the app is next opened'
                        : `${left} ${left === 1 ? 'day' : 'days'} left`}
                    </Tag>
                  </p>

                  {confirming === entry.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm text-ink">
                        Delete this for good? It cannot be undone.
                      </p>
                      <Button
                        variant="danger"
                        disabled={busy === entry.id}
                        onClick={() => void deleteForever(entry)}
                      >
                        {busy === entry.id ? 'Deleting…' : 'Yes, delete forever'}
                      </Button>
                      <Button onClick={() => setConfirming('')}>Keep it</Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        disabled={busy === entry.id}
                        onClick={() => void restore(entry)}
                      >
                        Put it back
                      </Button>
                      <Button variant="danger" onClick={() => setConfirming(entry.id)}>
                        Delete forever
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  );
}
