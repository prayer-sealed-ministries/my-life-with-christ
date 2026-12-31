/**
 * Assembling the archive.
 *
 * One action produces one file: journey-export-YYYY-MM-DD.zip. Everything the
 * reader could need is inside it, and nothing inside it requires this app — or
 * any app — to read.
 *
 * The layout, and why each part exists:
 *
 *   README.txt      what this is, for a human with no context
 *   MANIFEST.txt    every file, its size and SHA-256, so damage is detectable
 *   EXPORT-NOTE.txt only when something was filtered out (see below)
 *   data/           canonical JSON, its schema, and a flat CSV
 *   notes/          one Markdown file per entry — the real archive
 *   indexes/        cross-references into notes/
 *   book/           a single self-contained HTML file that prints to PDF
 *
 * A partial export must never look complete, so a filtered archive always
 * carries EXPORT-NOTE.txt stating plainly what was left out and how much.
 */

import type { Entry, EntryDraft, ExportFilter, JourneyExport, OutlineBook, ScriptureRef, Topic, DataProfile} from '../types';
import { BOOK_NAMES, BOOK_ORDER } from '../lib/canon';
import { loadPassage, type PassageVerse } from '../lib/bible';
import { buildNoteFilenames, refKey, type ExportContext } from './context';
import { parseScriptureRef, renderNote } from './notes';
import { renderIndexes } from './indexes';
import { renderBook } from './book';
import { renderCsv, renderExportNote, renderReadme, renderSchema } from './readme';
import { createZip, sha256, type ZipEntry } from './zip';
import { CURRENT_VERSION } from './migrate';
import { exportEnvelopeMetadata, type JournalEnvelopeMetadata } from '../storage/envelope-metadata';

export interface BuildArchiveOptions {
  entries: Entry[];
  /** Full backups only: opaque journal-wide fields may concern unselected writing. */
  envelopeMetadata?: JournalEnvelopeMetadata;
  /**
   * Unfinished writing to carry in the canonical JSON.
   *
   * "Export everything" that knowingly left out the reader's most recent words
   * would be a lie, so a full export includes them. They travel apart from
   * entries and never reach the book.
   */
  drafts?: EntryDraft[];
  /**
   * Every entry currently in Recently Deleted, whether or not it is carried.
   *
   * Always all of them: the archive has to be able to say how many were left
   * out, and a caller that passed only the ones it wanted carried could not
   * tell the difference between "none were deleted" and "some were, and are
   * not in here". `includeRecentlyDeleted` is the one decision.
   */
  recentlyDeleted?: Entry[];
  /** Off by default. Deleted writing leaves the device only when asked for. */
  includeRecentlyDeleted?: boolean;
  /** Every LIVE entry in the journal, so a filtered export can say what it omitted. */
  allEntries?: Entry[];
  filter?: ExportFilter;
  outlineBooks: OutlineBook[];
  topics: Topic[];
  profile: DataProfile;
  now?: Date;
}

export interface BuiltArchive {
  filename: string;
  bytes: Uint8Array;
  /** File paths in the archive, for the UI to report what was written. */
  paths: string[];
  entryCount: number;
  excludedCount: number;
  /** How many Recently Deleted entries this archive carries. */
  recentlyDeletedCount: number;
  /** How many were in Recently Deleted and deliberately left out. */
  recentlyDeletedOmitted: number;
}

/** Does an entry pass the filter? */
export function matchesFilter(entry: Entry, filter?: ExportFilter): boolean {
  if (!filter) return true;
  if (filter.from && entry.date < filter.from) return false;
  if (filter.to && entry.date > filter.to) return false;
  if (filter.forDescendantsOnly && !entry.forDescendants) return false;
  if (filter.kinds?.length && !filter.kinds.includes(entry.kind)) return false;

  if (filter.books?.length) {
    const books = new Set(
      entry.anchors.flatMap((anchor) => (anchor.kind === 'topic' ? [] : [anchor.book])),
    );
    if (!filter.books.some((book) => books.has(book))) return false;
  }
  if (filter.topics?.length) {
    const topics = new Set(
      entry.anchors.flatMap((anchor) => (anchor.kind === 'topic' ? [anchor.topicId] : [])),
    );
    if (!filter.topics.some((topic) => topics.has(topic))) return false;
  }
  return true;
}

/** Book display names, in the shape the note parser reads them. */
const bookNames = new Map(Object.entries(BOOK_NAMES));

/**
 * Every scripture range an entry refers to, for preloading KJV text.
 *
 * Its anchors, and the references it cites in free text. Both have to be here:
 * the note generator quotes both, and it reads scripture only out of
 * `ctx.passages`, so a passage missing from this list is a passage a note
 * silently cannot print. Citations are parsed by the note generator's own
 * parser, against the same book names, so what is loaded here and what is looked
 * up there cannot drift apart. A citation it will not read returns null and is
 * simply not loaded; the note names it in full either way.
 */
function entryRefs(entry: Entry): ScriptureRef[] {
  const refs: ScriptureRef[] = entry.anchors.flatMap((anchor) =>
    anchor.kind === 'scripture' ? [anchor] : [],
  );
  for (const cited of entry.scriptureRefs) {
    const parsed = parseScriptureRef(cited, bookNames);
    if (parsed) refs.push(parsed);
  }
  return refs;
}

/** Load the KJV text for every passage any entry refers to, once. */
async function loadPassages(entries: Entry[]): Promise<Map<string, PassageVerse[]>> {
  const wanted = new Map<string, ScriptureRef>();
  for (const entry of entries) {
    for (const ref of entryRefs(entry)) wanted.set(refKey(ref), ref);
  }

  const passages = new Map<string, PassageVerse[]>();
  for (const [key, ref] of wanted) {
    try {
      passages.set(key, await loadPassage(ref));
    } catch {
      // A passage that will not load must not fail the whole export. The note
      // renders without it, and the reference itself is still recorded.
      passages.set(key, []);
    }
  }
  return passages;
}

/** Build the context every generator reads from. */
export async function buildContext(options: BuildArchiveOptions): Promise<ExportContext> {
  const entries = [...options.entries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
  );
  const now = options.now ?? new Date();

  const outlineEntries = new Map(
    options.outlineBooks.flatMap((book) => book.entries.map((entry) => [entry.id, entry] as const)),
  );

  /*
   * A filtered export carries no deleted entries at all, and still counts them.
   *
   * A filter describes live writing — dates, kinds, books — and there is no
   * honest way to narrow a list of deleted entries by it. The same reasoning
   * that keeps drafts out of a partial export keeps these out. The number is
   * a fact about the journal rather than about the filter, so it is still said.
   */
  const deleted = options.recentlyDeleted ?? [];
  const carried = options.includeRecentlyDeleted && !options.filter ? deleted : [];

  /*
   * No draft may name an entry this file does not hold.
   *
   * It happens when an entry is deleted in one tab and still being written in
   * another: the later words are kept, and the entry they were changes to is
   * left out. Every build before this one refuses a whole journal over a
   * single draft like that, so the backup would be written, saved, and found
   * to be useless on the day it was needed. The words travel as writing of
   * their own instead, which is what they have become.
   */
  const inFile = new Set([...entries, ...carried].map((entry) => entry.id));
  const drafts = (options.drafts ?? []).map((draft) => {
    if (draft.entryId === undefined || inFile.has(draft.entryId)) return draft;
    const { entryId: _notInThisFile, ...loose } = draft;
    return loose;
  });

  return {
    entries,
    recentlyDeleted: carried,
    recentlyDeletedOmitted: deleted.length - carried.length,
    // Absent for callers that do not have them — a context built for a preview
    // or a test is still a valid one.
    drafts,
    envelopeMetadata: options.filter ? [] : options.envelopeMetadata ?? [],
    filter: options.filter,
    excludedCount: Math.max(0, (options.allEntries?.length ?? entries.length) - entries.length),
    exportedAt: now.toISOString(),
    profile: options.profile,
    // A fresh map per context: generators only read it, but a shared instance
    // would make one that did not a bug in every other export at once.
    bookNames: new Map(Object.entries(BOOK_NAMES)),
    bookOrder: new Map(Object.entries(BOOK_ORDER)),
    outlineBooks: new Map(options.outlineBooks.map((book) => [book.id, book])),
    outlineEntries,
    topics: new Map(options.topics.map((topic) => [topic.id, topic])),
    passages: await loadPassages(entries),
    noteFilenames: buildNoteFilenames(entries),
  };
}

/** The canonical, re-importable copy of the journal. */
export function buildJourneyJson(ctx: ExportContext): JourneyExport {
  return {
    format: 'journey-export',
    version: CURRENT_VERSION,
    exportedAt: ctx.exportedAt,
    ...(ctx.filter ? { filter: ctx.filter } : {}),
    entries: ctx.entries,
    // Omitted entirely when there are none, so an archive from a journal with
    // no unfinished work is byte-identical to one this feature never touched.
    // That is what keeps the format at version 1: the key is additive, and its
    // absence is the v1 reading.
    ...(ctx.drafts.length > 0 ? { drafts: ctx.drafts } : {}),
    // Same additive rule, same reason, and a list of its own: nothing that
    // reads `entries` can show one of these as live by forgetting to look.
    ...(ctx.recentlyDeleted.length > 0 ? { recentlyDeleted: ctx.recentlyDeleted } : {}),
    ...exportEnvelopeMetadata(ctx.filter ? [] : ctx.envelopeMetadata),
  };
}

/** YYYY-MM-DD in local time, for the archive filename. */
function localDate(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

/**
 * Build the whole archive.
 *
 * MANIFEST.txt is written last, since it hashes everything else. It does not
 * list itself — a file cannot contain its own hash.
 */
export async function buildArchive(options: BuildArchiveOptions): Promise<BuiltArchive> {
  const now = options.now ?? new Date();
  const ctx = await buildContext({ ...options, now });

  const files: ZipEntry[] = [];

  files.push({ path: 'README.txt', content: renderReadme(ctx) });

  const exportNote = renderExportNote(ctx);
  if (exportNote) files.push({ path: 'EXPORT-NOTE.txt', content: exportNote });

  files.push({
    path: 'data/journey.json',
    content: `${JSON.stringify(buildJourneyJson(ctx), null, 2)}\n`,
  });
  files.push({ path: 'data/schema.json', content: renderSchema() });
  files.push({ path: 'data/entries.csv', content: renderCsv(ctx) });

  for (const entry of ctx.entries) {
    const path = ctx.noteFilenames.get(entry.id);
    if (path) files.push({ path, content: renderNote(entry, ctx) });
  }

  for (const [path, content] of Object.entries(renderIndexes(ctx))) {
    files.push({ path, content });
  }

  files.push({ path: 'book/my-journey-with-christ.html', content: renderBook(ctx) });

  const manifest = await renderManifest(files, ctx);
  // Second position, right after the README: a reader looking for the inventory
  // should find it without hunting.
  files.splice(1, 0, { path: 'MANIFEST.txt', content: manifest });

  return {
    filename: `journey-export-${localDate(now)}.zip`,
    bytes: await createZip(files, now),
    paths: files.map((file) => file.path),
    entryCount: ctx.entries.length,
    excludedCount: ctx.excludedCount,
    recentlyDeletedCount: ctx.recentlyDeleted.length,
    recentlyDeletedOmitted: ctx.recentlyDeletedOmitted,
  };
}

const encoder = new TextEncoder();

/** Every file, its size, and its SHA-256, so damage is detectable in 2060. */
async function renderManifest(files: ZipEntry[], ctx: ExportContext): Promise<string> {
  const books = new Set<string>();
  const topics = new Set<string>();
  for (const entry of ctx.entries) {
    for (const anchor of entry.anchors) {
      if (anchor.kind === 'topic') topics.add(anchor.topicId);
      else books.add(anchor.book);
    }
  }

  const dates = ctx.entries.map((entry) => entry.date).filter(Boolean).sort();
  const lines: string[] = [];

  lines.push('MANIFEST');
  lines.push('========');
  lines.push('');
  lines.push(`Created:        ${ctx.exportedAt}`);
  lines.push(`Entries:        ${ctx.entries.length}`);
  lines.push(`Date range:     ${dates.length > 0 ? `${dates[0]} to ${dates[dates.length - 1]}` : 'none'}`);
  lines.push(`Books touched:  ${books.size}`);
  lines.push(`Topics touched: ${topics.size}`);
  if (ctx.excludedCount > 0) {
    lines.push(`Excluded:       ${ctx.excludedCount} (see EXPORT-NOTE.txt)`);
  }
  lines.push('');
  lines.push('Each line below is: SHA-256, size in bytes, then the file path.');
  lines.push('To check a file has not been damaged, compare its SHA-256 against');
  lines.push('this list. On Mac or Linux:  shasum -a 256 <file>');
  lines.push('');
  lines.push('This manifest does not list itself — a file cannot contain its own hash.');
  lines.push('');

  for (const file of files) {
    const bytes = typeof file.content === 'string' ? encoder.encode(file.content) : file.content;
    const hash = await sha256(bytes);
    lines.push(`${hash}  ${String(bytes.length).padStart(9)}  ${file.path}`);
  }

  lines.push('');
  return lines.join('\n');
}
