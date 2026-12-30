/**
 * What was just deleted, so it can be put back.
 *
 * Module state, deliberately, and deliberately NOT storage. The entries are
 * held exactly as they were read, and `putEntries` writes them back verbatim —
 * same id, same timestamps, same anchors — so an undo restores the entry
 * rather than a copy of it.
 *
 * What this is not, and the distinction matters because the two look alike
 * from the outside:
 *
 *   This is an UNDO. It lasts as long as the tab, it survives moving between
 *   screens, and it is gone on reload. It needs no schema, no new field on an
 *   entry, and nothing changes in the archive format.
 *
 *   A "Recently deleted" folder is a different product: a deleted flag that
 *   lives in the database, survives a restart, and is swept after some number
 *   of days. That is a change to what an entry IS, which reaches the export,
 *   the importer, both storage providers and the schema version — and it is
 *   the owner's call, not this module's.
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
 * button that would restore the same entries a second time. Harmless with
 * `putEntries`, which replaces on id — but it would show "Undo" over work that
 * was already undone, which is a lie about state.
 */
export function takeDeleted(): DeletedBatch | null {
  const held = batch;
  batch = null;
  return held;
}

/** Drop whatever is held. For a caller that has decided the offer is over. */
export function forgetDeleted(): void {
  batch = null;
}

/** How the offer reads, for one entry or for many. */
export function deletedMessage(count: number): string {
  return count === 1 ? '1 entry deleted.' : `${count} entries deleted.`;
}
