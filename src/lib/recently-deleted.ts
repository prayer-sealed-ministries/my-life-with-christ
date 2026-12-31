/**
 * What was just deleted, so it can be put back.
 *
 * Module state, deliberately, and deliberately NOT storage. It remembers which
 * entries went, so the banner can say how many and Undo can name them. The
 * entries themselves are still in the journal's own database, set aside by
 * `deletedAt`, and Undo clears that field rather than writing these copies
 * back — so it cannot replace something saved since with something older.
 *
 * Two ways back, and the distinction matters because they look alike from the
 * outside:
 *
 *   This is the UNDO. It lasts as long as the tab, it survives moving between
 *   screens, and it is gone on reload.
 *
 *   Recently Deleted is the one that lasts: thirty days, across restarts, on a
 *   screen of its own. `Entry.deletedAt` is what it is made of.
 *
 * One batch, not a queue. Two undos waiting to be claimed is how the wrong one
 * gets restored, and there is only ever one banner on screen to claim them.
 */

import type { Entry } from '../types';

export interface DeletedBatch {
  entries: Entry[];
  /** When they went, so a caller can decide the offer has gone stale. */
  at: number;
}

let batch: DeletedBatch | null = null;

/**
 * Hold what was just deleted. Returns what it displaced, which is nothing a
 * caller needs to act on — the previous batch is simply no longer offered.
 */
export function rememberDeleted(entries: Entry[], now = Date.now()): DeletedBatch | null {
  const displaced = batch;
  batch = entries.length > 0 ? { entries: [...entries], at: now } : null;
  return displaced;
}

/** What is waiting to be put back, without claiming it. */
export function peekDeleted(): DeletedBatch | null {
  return batch;
}

/**
 * Claim the batch. Returns it and forgets it in the same step.
 *
 * One step on purpose: a caller that read it, wrote it back, and then cleared
 * it could be interrupted between the write and the clear, leaving an Undo
 * button that would restore the same entries a second time. Harmless, since
 * restoring a live entry changes nothing — but it would show "Undo" over work
 * that was already undone, which is a lie about state.
 */
export function takeDeleted(): DeletedBatch | null {
  const held = batch;
  batch = null;
  return held;
}

/**
 * Stop offering one entry, because something else has already decided about it.
 *
 * Restored or deleted for good from the Recently Deleted screen, it is no
 * longer this banner's to put back, and a banner still counting it would be
 * offering work already done.
 */
export function settleDeleted(id: string): void {
  if (!batch) return;
  const entries = batch.entries.filter((entry) => entry.id !== id);
  batch = entries.length > 0 ? { ...batch, entries } : null;
}

/** Drop whatever is held. For a caller that has decided the offer is over. */
export function forgetDeleted(): void {
  batch = null;
}

/** How the offer reads, for one entry or for many. */
export function deletedMessage(count: number): string {
  return count === 1 ? '1 entry deleted.' : `${count} entries deleted.`;
}
