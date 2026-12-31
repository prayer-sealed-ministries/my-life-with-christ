/**
 * The persistence seam.
 *
 * Every persistence call in the app goes through this interface. v1 has exactly
 * one implementation, backed by IndexedDB on the user's device, and makes no
 * network calls at all. v2 adds sharing — small private groups posting notes on
 * the same sermon — and that must arrive as a new implementation behind this
 * same interface, not as a rewrite of every caller.
 *
 * Hence the shapes here: everything is async, ids are caller-visible strings
 * rather than autoincrement numbers, and nothing returns a live query handle
 * that only Dexie could satisfy.
 */

import type { Entry, EntryDraft, EntryKind, NewEntry, Settings } from '../types';
import type { JournalSnapshot } from './journal';
import type { JournalEnvelopeMetadata } from './envelope-metadata';

/** A narrow draft-retirement operation, composed against current durable metadata. */
export interface UpdateEntryOptions {
  preserveDraft?: EntryDraft;
  /** Refuse to replace fields changed since this editor loaded the entry. */
  expectedEntry?: Entry;
}

/** Narrowing applied to a list or search. */
export interface EntryQuery {
  /** Matches title, notes, reflection, speaker, place, series, and tags. */
  text?: string;
  /** Entries anchored to any of these book ids. */
  books?: string[];
  /** Entries anchored to any of these topic ids. */
  topics?: string[];
  kinds?: EntryKind[];
  tags?: string[];
  /** Inclusive ISO date bounds on the event date. */
  from?: string;
  to?: string;
  forDescendantsOnly?: boolean;
  /**
   * Whether Recently Deleted entries are wanted.
   *
   * Absent means `exclude`, so every caller written before Recently Deleted
   * existed keeps its meaning exactly. `only` is the Recently Deleted screen;
   * `include` is for whatever has to see every id on the device.
   */
  deleted?: 'exclude' | 'only' | 'include';
}

export interface StorageProvider {
  /** Open and migrate. Safe to call more than once. */
  open(): Promise<void>;

  getEntry(id: string): Promise<Entry | undefined>;
  /** All entries, newest event first. */
  listEntries(query?: EntryQuery): Promise<Entry[]>;
  /** Chronological, for the timeline and the legacy view. */
  listEntriesChronological(query?: EntryQuery): Promise<Entry[]>;

  createEntry(entry: NewEntry): Promise<Entry>;
  updateEntry(id: string, patch: Partial<Entry>, options?: UpdateEntryOptions): Promise<Entry>;
  /**
   * Destroy an entry and its drafts. "Delete forever" and the sweep, only.
   *
   * What a reader calls deleting is `setDeletedAt`, which destroys nothing.
   */
  deleteEntry(id: string): Promise<void>;
  /**
   * Put entries in Recently Deleted, or with `null` take them out again.
   *
   * One transaction that changes that field and nothing else, against the rows
   * as they are NOW. Every caller that instead wrote back a copy it was
   * holding — an Undo, a restore from a list drawn ten minutes ago — could
   * replace words saved in between with older ones, and say it had worked.
   *
   * An id that is not there is skipped: something deleted for good must not
   * come back because an old Undo was still on screen. Returns the entries it
   * found, as they were before.
   */
  setDeletedAt(ids: string[], deletedAt: string | null): Promise<Entry[]>;

  /**
   * Entries carrying EXACTLY this anchor. Not a passage search.
   *
   * The name says `Exact` because the previous one did not, and that cost a
   * real defect: the passage view asked this for `{kind:'scripture', ...ref}`
   * and rendered the answer under "Your entries on this passage". An entry
   * anchored to John 15:5 was then missing from John 15:1-17, because the two
   * ranges are different keys — a reader's own note simply did not appear on
   * the passage they wrote it about.
   *
   * It is exact because it is a key lookup: `anchorKeys` on Dexie and the
   * `entry_anchor_keys` table on SQLite both index one string per anchor, and
   * range overlap is not something an equality index can answer. Making this
   * overlap would mean a scan, which is a different operation and belongs
   * where the caller can see it.
   *
   * For "what have I written about this passage", use
   * `entriesAnchoredTo(entries, ref)` in src/lib/journal-search.ts, which is
   * the one overlap implementation and is tested against the cross-chapter and
   * cross-book cases.
   *
   * Exact lookup stays because three of its four anchor kinds have no range at
   * all — a topic, a book and an outline id are identities, not spans — and
   * because the shared conformance contract holds providers to it.
   */
  findEntriesForExactAnchor(anchor: AnchorLookup): Promise<Entry[]>;

  /** Bulk write, used by import. Replaces on id collision. */
  putEntries(entries: Entry[]): Promise<void>;
  /** Used by `replace`-mode import and by the round-trip test. */
  clearEntries(): Promise<void>;
  /**
   * Swap the whole journal for another one, atomically.
   *
   * Exists because `clearEntries()` followed by `putEntries()` is two
   * transactions, and a failure between them leaves the reader with neither
   * journal — the old one deleted, the new one not written. For a replace-mode
   * restore that is the worst outcome the product can produce, and it is
   * reachable from an ordinary "restore from my archive" tap.
   *
   * Either every entry given here is the journal afterwards, or nothing changed.
   * Settings are untouched, exactly as `clearEntries` leaves them.
   */
  replaceEntries(entries: Entry[]): Promise<void>;

  /** Entries, recovery drafts and opaque envelope metadata from one atomic database revision. */
  readJournalSnapshot(): Promise<JournalSnapshot>;
  /** Does the journal still contain exactly the snapshot identified by token? */
  journalMatches(token: string): Promise<boolean>;
  /**
   * Atomically replace entries and drafts, refusing if `expectedToken` is stale.
   * Used by both merge and replace import after their non-destructive preview.
   * Metadata is exact replacement too: merge callers pass the computed union;
   * omission means empty, never "keep whatever appeared since the preview".
   */
  replaceJournal(entries: Entry[], drafts: EntryDraft[], expectedToken?: string, envelopeMetadata?: JournalEnvelopeMetadata): Promise<void>;

  /**
   * Work in progress, kept apart from the journal itself.
   *
   * Drafts are their own collection rather than flagged entries, so nothing
   * that reads entries — the timeline, search, the book — can show an
   * unfinished sentence by forgetting to filter. See
   * docs/ADR-CRASH-SAFE-DRAFTS.md.
   *
   * `putDraft` writes the whole snapshot in one transaction. A snapshot that
   * could be half-applied would give back a title from one keystroke and notes
   * from another, which is a worse outcome than losing the draft outright.
   */
  /** null requires a new id; a snapshot requires that exact prior revision. */
  putDraft(draft: EntryDraft, expected?: EntryDraft | null): Promise<void>;
  getDraft(id: string): Promise<EntryDraft | undefined>;
  /** The draft holding unsaved edits to a saved entry, if there is one. */
  getDraftForEntry(entryId: string): Promise<EntryDraft | undefined>;
  /**
   * Drafts a reader can be offered, newest first.
   *
   * Leaves out unsaved changes to an entry in Recently Deleted; see
   * `visibleDrafts`. `readJournalSnapshot` returns every draft there is.
   */
  listDrafts(): Promise<EntryDraft[]>;
  /** Idempotent if absent; an expected snapshot refuses deletion of a newer revision. */
  deleteDraft(id: string, expected?: EntryDraft): Promise<void>;

  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;

  /** Distinct values, for search filters and export indexes. */
  listTags(): Promise<string[]>;
  listSpeakers(): Promise<string[]>;
  listPlaces(): Promise<string[]>;
}

/** How a caller asks "what has been written about this?" */
export type AnchorLookup =
  | { kind: 'scripture'; book: string; chapterStart: number; verseStart: number; chapterEnd: number; verseEnd: number }
  | { kind: 'outline'; outlineEntryId: string }
  | { kind: 'topic'; topicId: string }
  | { kind: 'book'; book: string };
