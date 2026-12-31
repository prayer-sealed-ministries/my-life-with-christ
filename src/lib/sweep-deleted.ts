/**
 * The one thing in this product that destroys writing without being asked at
 * that moment.
 *
 * So it is small, pure where it can be, and loud about its limits. It runs
 * once, a few seconds after the app opens, deletes only entries whose thirty
 * days are up, and does nothing at all if the journal cannot be read. A sweep
 * that guessed would be a sweep that lost somebody's words.
 *
 * It cannot run while the app is closed — nothing in this app can — so the
 * thirty days are "thirty days, and then the next time you open it". The
 * Recently deleted screen says exactly that rather than implying a schedule
 * nobody keeps.
 */

import type { StorageProvider } from '../storage/StorageProvider';
import { isDeleted, sweptByNow } from '../storage/semantics';

/** How long after opening the journal the sweep waits, so startup never pays for it. */
export const SWEEP_DELAY_MS = 5_000;

export interface SweepResult {
  /** How many entries were destroyed. Zero is the ordinary answer. */
  readonly swept: number;
  /** True when the journal could not be read, so nothing was attempted. */
  readonly skipped: boolean;
}

/**
 * Destroy one entry that is in Recently Deleted. Shared by the sweep and by
 * "Delete forever", so there is one set of precautions rather than two.
 *
 * It looks again before it acts. Both callers are working from a list, and an
 * entry restored in another tab since that list was read is no longer
 * something anybody asked to destroy. Answers false when it left it alone.
 *
 * And it lets go of drafts written after the deletion. `deleteEntry` takes an
 * entry's drafts with it, which is right for unsaved changes somebody deleted
 * along with the entry and wrong for words typed since. `listDrafts` already
 * knows the difference, so what it still offers for this entry is exactly what
 * has to survive it.
 */
export async function destroyDeleted(storage: StorageProvider, id: string): Promise<boolean> {
  const current = await storage.getEntry(id);
  if (!current || !isDeleted(current)) return false;
  for (const draft of await storage.listDrafts()) {
    if (draft.entryId !== id) continue;
    const { entryId: _gone, ...loose } = draft;
    await storage.putDraft(loose, draft);
  }
  await storage.deleteEntry(id);
  return true;
}

export async function sweepRecentlyDeleted(
  storage: StorageProvider,
  now: Date = new Date(),
): Promise<SweepResult> {
  let candidates;
  try {
    candidates = await storage.listEntries({ deleted: 'only' });
  } catch {
    // An unreadable journal is a reason to do nothing, never a reason to
    // delete. The next launch will try again.
    return { swept: 0, skipped: true };
  }

  const due = sweptByNow(candidates, now);
  let swept = 0;
  for (const entry of due) {
    try {
      if (await destroyDeleted(storage, entry.id)) swept += 1;
    } catch {
      // One that will not delete is left for the next launch rather than
      // abandoning the rest of the sweep.
    }
  }
  return { swept, skipped: false };
}
