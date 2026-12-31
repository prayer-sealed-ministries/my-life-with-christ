/**
 * What is in this backup, said plainly, without opening it into the journal.
 *
 * The export is the product: a reader is told to make backups and keep them
 * for a lifetime, and until now the only way to find out whether one was any
 * good was to restore it. That is the worst possible moment to discover a
 * truncated download — and it asks somebody to risk the journal they still
 * have in order to check the copy they are not sure about.
 *
 * So this is the read-only half. It is a pure function over what the importer
 * already produced: nothing here touches storage, and nothing it returns can
 * be written back. The view that shows it has no provider at all.
 *
 * WHAT IT WILL NOT DO
 *
 * It will not repair, and it will not guess. An archive that fails its own
 * manifest is reported as unverifiable and left alone; a file that is not a
 * journal at all is reported as not a journal. "Probably fine" is not a
 * finding a backup check may offer, because the reader would act on it.
 */

import type { Entry, EntryDraft, EntryKind } from '../types';
import type { ParsedImport } from './importer';

/** One line of worry, in the words a reader needs. */
export interface BackupConcern {
  /** Short machine name, for tests and for grouping. */
  readonly kind:
    | 'unverifiable'
    | 'not-a-journal'
    | 'empty'
    | 'partial'
    | 'migrated'
    | 'undated'
    | 'untitled'
    | 'unfinished'
    | 'recently-deleted'
    | 'warning';
  readonly message: string;
  /**
   * Whether this means the backup cannot be relied on, as opposed to something
   * merely worth knowing. A reader deciding whether to keep a file needs the
   * difference, and a list that shouted about everything would be ignored.
   */
  readonly serious: boolean;
}

export interface BackupSample {
  readonly kind: EntryKind;
  readonly title: string;
  readonly date: string;
}

export interface BackupReport {
  readonly readable: boolean;
  /** "a .zip archive", "a journey.json file", "a password-protected transfer". */
  readonly format: string;
  readonly exportedAt?: string;
  readonly entryCount: number;
  readonly draftCount: number;
  /** Entries the backup carries as deleted. Never part of `entryCount`. */
  readonly recentlyDeletedCount: number;
  /** Counts per kind, highest first, only kinds that appear. */
  readonly byKind: ReadonlyArray<{ kind: EntryKind; count: number }>;
  /** Earliest and latest dated entry, when any entry carries a date. */
  readonly earliest?: string;
  readonly latest?: string;
  readonly sample: ReadonlyArray<BackupSample>;
  readonly concerns: ReadonlyArray<BackupConcern>;
}

const FORMAT_NAMES: Record<ParsedImport['source'], string> = {
  archive: 'a .zip archive',
  json: 'a journey.json file',
  protected: 'a password-protected transfer',
};

/** How many entries to show. Enough to recognise the journal, not to read it. */
export const SAMPLE_SIZE = 5;

/**
 * A backup that could not be read at all.
 *
 * Separated from the success path so the view cannot accidentally render a
 * zero-count report for a file that was never understood — "0 entries" and
 * "this file could not be read" look alike on screen and mean opposite things.
 */
export function unreadableBackup(cause: unknown): BackupReport {
  const integrity =
    typeof cause === 'object' && cause !== null && (cause as { name?: string }).name === 'ArchiveIntegrityError';
  const detail =
    cause instanceof Error && cause.message ? cause.message : 'The file could not be read.';
  return {
    readable: false,
    format: 'not recognised',
    entryCount: 0,
    draftCount: 0,
    recentlyDeletedCount: 0,
    byKind: [],
    sample: [],
    concerns: [
      {
        kind: integrity ? 'unverifiable' : 'not-a-journal',
        message: integrity
          ? `${detail} Keep the file: a backup that fails this check is usually a copy that did not finish, and an earlier backup may be fine.`
          : `${detail} Nothing on this device was changed.`,
        serious: true,
      },
    ],
  };
}

/** Everything worth saying about a backup that WAS read. */
export function describeBackup(parsed: ParsedImport): BackupReport {
  const entries: Entry[] = parsed.entries ?? [];
  const drafts: EntryDraft[] = parsed.drafts ?? [];
  const deleted: Entry[] = parsed.recentlyDeleted ?? [];

  const counts = new Map<EntryKind, number>();
  for (const entry of entries) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  const byKind = [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));

  const dated = entries.map((entry) => entry.date).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort();

  const sample = [...entries]
    // Newest first, as the journal itself shows them, so what is sampled is
    // what the reader last wrote and is most likely to recognise.
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, SAMPLE_SIZE)
    .map((entry) => ({ kind: entry.kind, title: entry.title.trim(), date: entry.date }));

  const concerns: BackupConcern[] = [];

  // Counted apart from the journal and named as what they are: folded into
  // `entryCount` they would promise a restore larger than the one that happens.
  if (deleted.length > 0) {
    concerns.push({
      kind: 'recently-deleted',
      message: `${deleted.length} recently deleted ${deleted.length === 1 ? 'entry is' : 'entries are'} in here too, kept apart from the journal. Restoring this backup would put ${deleted.length === 1 ? 'it' : 'them'} in Recently deleted, not back among your entries.`,
      serious: false,
    });
  }

  if (entries.length === 0 && drafts.length === 0 && deleted.length === 0) {
    concerns.push({
      kind: 'empty',
      message:
        'This backup holds no entries at all. It is a valid file — it was simply made from an empty journal, or from a filter that matched nothing.',
      serious: true,
    });
  }

  if (parsed.filter) {
    concerns.push({
      kind: 'partial',
      message:
        'This is a partial export: it was made with a filter, so it holds some of a journal rather than all of it. Keep whichever backup holds everything as well.',
      serious: true,
    });
  }

  if (typeof parsed.migratedFrom === 'number') {
    concerns.push({
      kind: 'migrated',
      message: `Written by an older version of the app (format ${parsed.migratedFrom}). It was read and brought up to date for this report; the file itself is untouched.`,
      serious: false,
    });
  }

  const undated = entries.length - dated.length;
  if (undated > 0) {
    concerns.push({
      kind: 'undated',
      message: `${undated} ${undated === 1 ? 'entry has' : 'entries have'} no date recorded. They are still here and still readable; they will simply be filed under "Undated".`,
      serious: false,
    });
  }

  const untitled = entries.filter((entry) => entry.title.trim() === '').length;
  if (untitled > 0) {
    concerns.push({
      kind: 'untitled',
      message: `${untitled} ${untitled === 1 ? 'entry has' : 'entries have'} no title. Nothing is missing from what was written; they are filed by their date.`,
      serious: false,
    });
  }

  if (drafts.length > 0) {
    concerns.push({
      kind: 'unfinished',
      message: `${drafts.length} unfinished ${drafts.length === 1 ? 'draft was' : 'drafts were'} carried along too.`,
      serious: false,
    });
  }

  for (const warning of parsed.warnings ?? []) {
    concerns.push({ kind: 'warning', message: warning, serious: false });
  }

  return {
    readable: true,
    format: FORMAT_NAMES[parsed.source] ?? 'an unknown format',
    exportedAt: parsed.exportedAt,
    entryCount: entries.length,
    draftCount: drafts.length,
    recentlyDeletedCount: deleted.length,
    byKind,
    earliest: dated[0],
    latest: dated[dated.length - 1],
    sample,
    concerns,
  };
}

/** The one sentence a reader wants first. */
export function backupVerdict(report: BackupReport): string {
  if (!report.readable) return 'This file could not be read as a backup.';
  const serious = report.concerns.filter((concern) => concern.serious);
  if (serious.length > 0) return 'This backup was read, but there is something to know about it.';
  return 'This backup was read, and nothing is missing or damaged.';
}
