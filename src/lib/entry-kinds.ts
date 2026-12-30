/**
 * The kinds an entry can be, in one place.
 *
 * The type has always lived in `src/types`, and the *list* had started to live
 * in three: the importer's validator, the editor's dropdown, and — once the
 * router learned to carry a requested kind — a fourth would have been the
 * route parser. Four copies of five strings is four chances for a kind to exist
 * in the model and be unreachable from a link, or to be accepted from a URL and
 * rejected on import.
 *
 * So the tuple is here and the others read it. The two assertions below are
 * what make that safe in both directions: `satisfies` stops a value being
 * listed that the type does not allow, and `AllKindsListed` fails to compile if
 * the type gains a kind this list does not carry. Adding a sixth kind is then
 * a type error until it is listed, which is the only kind of reminder worth
 * relying on.
 *
 * The labels are the words a reader sees for each kind in the editor. They are
 * a `Record<EntryKind, string>`, so the compiler already refuses an incomplete
 * one; no assertion is needed for those.
 */

import type { EntryKind } from '../types';

export const ENTRY_KINDS = [
  'sermon',
  'reading',
  'prayer',
  'reflection',
  'letter',
] as const satisfies readonly EntryKind[];

/** Compile-time proof that the list above covers the type. */
type Unlisted = Exclude<EntryKind, (typeof ENTRY_KINDS)[number]>;
export type AllKindsListed = Unlisted extends never ? true : Unlisted;

/**
 * The kinds a reader can CHOOSE, which is a shorter list than the kinds that
 * exist.
 *
 * Three, by the owner's decision: a sermon note, a prayer, a reflection. Bible
 * reading and Letter are no longer offered — in practice a Bible reading is a
 * reflection on a passage, and a letter is a reflection addressed to somebody.
 * Five choices in a dropdown on a phone, during a service, is four decisions
 * too many before the first word.
 *
 * Retired as CHOICES, and nothing more than that. This is deliberately not the
 * treatment `RETIRED_ENTRY_KINDS` gives `service`, which no longer exists at
 * all and is mapped onto `sermon` on the way in. `reading` and `letter` remain
 * real kinds:
 *
 * - `ENTRY_KINDS` still lists them, so `isEntryKind` still accepts them from a
 *   hash somebody bookmarked and from an archive written any time since this
 *   app shipped. A journal that round-trips must come back as what it was.
 * - An entry that IS one keeps saying so, in the timeline, in search, in the
 *   export and in the editor's own dropdown — see `kindChoices` below. Nobody's
 *   Bible reading silently becomes a reflection because the menu got shorter.
 *
 * The inheritance promise is the reason for the distinction. A kind is part of
 * what somebody wrote down; taking one away from entries that already carry it
 * would be editing their record to tidy a menu.
 */
export const OFFERED_ENTRY_KINDS = [
  'sermon',
  'prayer',
  'reflection',
] as const satisfies readonly EntryKind[];

/**
 * The kinds to show in a chooser, given what the entry already is.
 *
 * Always the offered three — plus the entry's own kind when that is no longer
 * offered, in its original place in the canonical order. Without that, opening
 * an old Bible reading would show a dropdown whose value matched no option: a
 * `<select>` with no matching option displays the first one, so the screen
 * would say "Sermon" about an entry that is not one, and the next save would
 * make it true.
 *
 * `undefined` is for a new entry, which can only be one of the three.
 */
export function kindChoices(current?: EntryKind | null): readonly EntryKind[] {
  if (!current || (OFFERED_ENTRY_KINDS as readonly EntryKind[]).includes(current)) {
    return OFFERED_ENTRY_KINDS;
  }
  return ENTRY_KINDS.filter(
    (kind) => kind === current || (OFFERED_ENTRY_KINDS as readonly EntryKind[]).includes(kind),
  );
}

/**
 * The same kinds, as the name of a collection.
 *
 * A tab gathers things, so it is plural: "Prayers", not "Prayer". The label
 * above is the name of one entry's type and reads wrong over a list, and the
 * counting words below are for sentences — three jobs that looked like one
 * until a tab strip needed all three.
 */
export const KIND_TAB_LABELS: Record<EntryKind, string> = {
  sermon: 'Sermon Notes',
  reading: 'Bible readings',
  prayer: 'Prayers',
  reflection: 'Reflections',
  letter: 'Letters',
};

/**
 * The words shown for each kind where there is room for the full name.
 *
 * "Sermon Notes" rather than "Sermon", by the owner's decision on 2026-12-30:
 * what somebody writes on a Sunday is a set of notes about a sermon, not the
 * sermon itself, and the shorter word invited the reading that the app wanted
 * the preaching rather than the listening.
 *
 * DISPLAY ONLY. The stored value is still `sermon`, in every entry, in every
 * archive ever exported, and in `?kind=` on a link somebody bookmarked. A
 * label is what a reader sees; a kind is what the record says.
 *
 * These are type NAMES, not counting words — "Sermon Notes" is what a chip
 * says, and `KIND_COUNT_WORDS` in `src/export/context.ts` is what "7 sermon
 * notes" is built from. One map doing both produced "7 sermon notess".
 */
/**
 * The same kinds, as words to count with.
 *
 * Separate from the labels above because a type NAME and a counting word are
 * different things: a chip says "Sermon Notes", and a summary says "7 sermon
 * notes" or "1 sermon note". The README builds its sentence by appending an
 * "s" to a lower-cased label, which turned "Sermon Notes" into "sermon notess"
 * the moment the label grew a plural of its own.
 */
export const KIND_COUNT_WORDS: Record<EntryKind, { one: string; many: string }> = {
  sermon: { one: 'sermon note', many: 'sermon notes' },
  reading: { one: 'reading', many: 'readings' },
  prayer: { one: 'prayer', many: 'prayers' },
  reflection: { one: 'reflection', many: 'reflections' },
  letter: { one: 'letter', many: 'letters' },
};

export const ENTRY_KIND_LABELS: Record<EntryKind, string> = {
  sermon: 'Sermon Notes',
  reading: 'Bible reading',
  prayer: 'Prayer',
  reflection: 'Reflection',
  letter: 'Letter',
};

/**
 * Is this string a kind this build understands?
 *
 * The guard exists because kinds arrive from places that are not the app: a
 * hash somebody bookmarked, edited, or mistyped, and an archive written by an
 * older or newer version. Both answer the same question, so both ask it here.
 */
export function isEntryKind(value: unknown): value is EntryKind {
  return typeof value === 'string' && (ENTRY_KINDS as readonly string[]).includes(value);
}

/**
 * Kinds this app used to offer, and the kind that now carries their meaning.
 *
 * `service` — "a whole service or gathering" — was removed on 2026-09-30. See the
 * note on `EntryKind` in src/types for why. What matters here is that journals
 * written while it existed still say `service`, in a local database and in every
 * archive exported since the app was first installed.
 *
 * It maps to `sermon` rather than to the generic unknown-kind fallback, which is
 * `reflection`. That is not a coin toss: a service entry carries a speaker, a
 * place, and notes on what was taught, and a reflection is thinking on paper.
 * Defaulting it would file somebody's Easter morning under the wrong heading in
 * their own book.
 */
export const RETIRED_ENTRY_KINDS: Readonly<Record<string, EntryKind>> = {
  service: 'sermon',
};

/**
 * The kind to use for a value that may not have been written by this build.
 *
 * `null` means genuinely unrecognised — not a kind, and not a kind this app ever
 * had — so each caller can apply its own fallback and say what it did. The two
 * callers that need this are the archive importer and the editor, because those
 * are the two places a kind arrives from outside the running build: a file
 * somebody restores, and a row saved by an older version.
 */
export function resolveEntryKind(value: unknown): EntryKind | null {
  if (isEntryKind(value)) return value;
  if (typeof value === 'string' && Object.hasOwn(RETIRED_ENTRY_KINDS, value)) {
    return RETIRED_ENTRY_KINDS[value];
  }
  return null;
}
