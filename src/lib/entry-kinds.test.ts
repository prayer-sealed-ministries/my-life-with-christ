/**
 * Which kinds exist, and which are offered — two different questions.
 *
 * Shortening the menu is easy. Shortening it without rewriting anybody's
 * journal is the part that needs holding down, so these assertions are mostly
 * about what did NOT change: Bible reading and Letter are still real kinds,
 * still accepted from a hash and from an archive, and still shown as
 * themselves by an entry that is one.
 */

import { describe, expect, it } from 'vitest';

import {
  ENTRY_KINDS,
  ENTRY_KIND_LABELS,
  OFFERED_ENTRY_KINDS,
  isEntryKind,
  kindChoices,
  resolveEntryKind,
} from './entry-kinds';
import type { EntryKind } from '../types';

const RETIRED_CHOICES: EntryKind[] = ['reading', 'letter'];

describe('the three kinds a reader is offered', () => {
  it('offers a sermon note, a prayer and a reflection', () => {
    expect([...OFFERED_ENTRY_KINDS]).toEqual(['sermon', 'prayer', 'reflection']);
  });

  it('offers a subset of the kinds that exist, in the canonical order', () => {
    const canonical = ENTRY_KINDS.filter((kind) =>
      (OFFERED_ENTRY_KINDS as readonly EntryKind[]).includes(kind),
    );
    expect([...OFFERED_ENTRY_KINDS]).toEqual(canonical);
  });

  it.each(RETIRED_CHOICES)('no longer offers %s', (kind) => {
    expect(OFFERED_ENTRY_KINDS as readonly EntryKind[]).not.toContain(kind);
  });
});

describe('a retired choice is still a real kind', () => {
  it.each(RETIRED_CHOICES)('%s still exists, so a journal round-trips as itself', (kind) => {
    // The archive importer and the route parser both ask `isEntryKind`. If
    // this ever answered false, every Bible reading in an exported journal
    // would come back as something else.
    expect(ENTRY_KINDS).toContain(kind);
    expect(isEntryKind(kind)).toBe(true);
    expect(resolveEntryKind(kind)).toBe(kind);
    expect(ENTRY_KIND_LABELS[kind]).toBeTruthy();
  });

  it('is not treated like a kind that was removed outright', () => {
    // `service` was removed and is mapped onto `sermon` on the way in. These
    // two are not: they map to themselves, which is the whole distinction.
    expect(resolveEntryKind('service')).toBe('sermon');
    expect(resolveEntryKind('reading')).toBe('reading');
    expect(resolveEntryKind('letter')).toBe('letter');
  });
});

describe('what a chooser shows', () => {
  it('shows the three, for a new entry', () => {
    expect([...kindChoices()]).toEqual([...OFFERED_ENTRY_KINDS]);
    expect([...kindChoices(null)]).toEqual([...OFFERED_ENTRY_KINDS]);
  });

  it.each(['sermon', 'prayer', 'reflection'] as const)(
    'shows the three for an entry that is a %s',
    (kind) => {
      expect([...kindChoices(kind)]).toEqual([...OFFERED_ENTRY_KINDS]);
    },
  );

  it.each(RETIRED_CHOICES)('keeps %s on the list for an entry that already is one', (kind) => {
    const choices = kindChoices(kind);
    expect(choices).toContain(kind);
    // A <select> whose value matches no option displays the FIRST one. Without
    // this the screen would say "Sermon" about an entry that is not one, and
    // the next save would make it true.
    expect(choices[0], 'the retired kind was appended rather than kept in order').toBe(
      ENTRY_KINDS.filter((k) => choices.includes(k))[0],
    );
    for (const offered of OFFERED_ENTRY_KINDS) expect(choices).toContain(offered);
    expect(choices).toHaveLength(OFFERED_ENTRY_KINDS.length + 1);
  });

  it('never shows a kind twice, whatever it is asked', () => {
    for (const kind of ENTRY_KINDS) {
      const choices = kindChoices(kind);
      expect(new Set(choices).size, `${kind} appears twice`).toBe(choices.length);
    }
  });
});
