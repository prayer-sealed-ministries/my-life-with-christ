/**
 * One set of words for one kind, wherever a reader meets it.
 *
 * The owner's decision of 2026-12-30: show "Sermon Notes" wherever people see
 * that type, in the app and on the website. Display only — the stored value is
 * still `sermon`, and nothing about the archive changed.
 *
 * It was applied to the editor, the journal tabs and the counts, and missed in
 * four views that each carried their own table or borrowed the export's. Home
 * said "Sermon" on a card sitting directly above a journal row that said
 * "Sermon Notes". No test failed, because every one of those tables was
 * internally consistent; what was missing was anything asking whether they
 * agreed with each other.
 *
 * So this asks the question of the source, not of a rendered page: there is
 * one table for what a reader sees, and no view is allowed a second opinion.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ENTRY_KINDS, ENTRY_KIND_LABELS } from '../lib/entry-kinds';
import { examinedAtLeast } from '../testing/floor';

// From the working directory, not from `import.meta.url`: under jsdom that
// URL is an http one and `fileURLToPath` refuses it.
const VIEWS_DIR = `${process.cwd()}/src/views/`;

const viewFiles = readdirSync(VIEWS_DIR)
  .filter((name) => name.endsWith('.tsx') && !name.includes('.test.'))
  .map((name) => ({ name, source: readFileSync(`${VIEWS_DIR}${name}`, 'utf8') }));

/**
 * The one view allowed to speak the export's language.
 *
 * `LegacyView` renders the book the archive produces, as the archive produces
 * it. Its labels must match the exported document rather than the app's
 * screens, because a preview that disagreed with the file it previews would be
 * the more confusing of the two.
 */
const SPEAKS_FOR_THE_ARCHIVE = new Set(['LegacyView.tsx']);

describe('every view says the same word for a kind', () => {
  it('looked at the views', () => {
    examinedAtLeast(viewFiles.length, 10, 'view files scanned');
  });

  it('none of them carries a kind-label table of its own', () => {
    const offenders = viewFiles
      .filter(({ source }) => /sermon:\s*['"]/.test(source))
      .map(({ name }) => name);

    expect(
      offenders.join(', '),
      'a view is spelling the kinds for itself instead of using ENTRY_KIND_LABELS',
    ).toBe('');
  });

  it('none of them borrows the export’s table for the screen', () => {
    const offenders = viewFiles
      .filter(({ name }) => !SPEAKS_FOR_THE_ARCHIVE.has(name))
      .filter(({ source }) => /import \{[^}]*\bKIND_LABELS\b[^}]*\} from '\.\.\/export\/context'/.test(source))
      .map(({ name }) => name);

    expect(
      offenders.join(', '),
      'a view is labelling kinds from the export, which answers a different question',
    ).toBe('');
  });

  it('the table itself still says Sermon Notes', () => {
    // A guard that only forbade the alternatives would be satisfied by an
    // empty table, which is the failure every floor in this repo exists for.
    expect(ENTRY_KIND_LABELS.sermon).toBe('Sermon Notes');
    expect(Object.keys(ENTRY_KIND_LABELS).sort()).toEqual([...ENTRY_KINDS].sort());
    for (const kind of ENTRY_KINDS) {
      expect(ENTRY_KIND_LABELS[kind].trim().length, `${kind} has no label`).toBeGreaterThan(0);
    }
  });
});
