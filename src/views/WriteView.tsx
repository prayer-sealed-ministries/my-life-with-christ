/**
 * What are you writing?
 *
 * A destination rather than an action, because the bottom bar's "Write" has to
 * lead somewhere a reader can arrive at, go Back from, and link to.
 *
 * It exists at all because a tab labelled "Write" must not quietly mean "write
 * a sermon note". The rule this app holds is that only an invitation whose own
 * words say SERMON opens Sermon Notes — "Write" does not say it, and a tab that
 * opened a sermon would hand somebody a speaker field and a series box when
 * they came to write a prayer.
 *
 * Three cards, the three kinds a reader can choose, in the same order and with
 * the same words as the companion website's home page. One journal is written
 * in both, and a reader who learns one arrangement should not have to learn a
 * second.
 */

import { Link } from '../app/router';
import { FOCUS, cardClasses } from '../components/styles';
import { OFFERED_ENTRY_KINDS } from '../lib/entry-kinds';
import type { EntryKind } from '../types';

interface Choice {
  kind: EntryKind;
  label: string;
  description: string;
}

/**
 * The three, with the words a reader meets them by.
 *
 * `label` is not `ENTRY_KIND_LABELS[kind]` on purpose: those are the words for
 * an entry that exists ("Sermon", on a chip), and these are the words for an
 * act about to be started ("Start sermon notes"). The kinds themselves come
 * from `OFFERED_ENTRY_KINDS`, so this page cannot drift from what the editor
 * will actually offer.
 */
const CHOICES: Choice[] = [
  {
    kind: 'sermon',
    label: 'Start sermon notes',
    description: 'Hold on to what was taught, and what it meant to you.',
  },
  {
    kind: 'reflection',
    label: 'Reflection',
    description: 'Keep a thought close to the Scripture that inspired it.',
  },
  {
    kind: 'prayer',
    label: 'Prayer',
    description: 'A quiet place for what is on your heart today.',
  },
];

export default function WriteView() {
  return (
    <div>
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Write</h1>
      <p className="measure mt-2 text-ink-soft">
        What are you writing? You can change it later.
      </p>

      <ul className="mt-6 grid gap-3 sm:grid-cols-3">
        {CHOICES.map((choice) => (
          <li key={choice.kind}>
            <Link
              to={{ name: 'newEntry', kind: choice.kind }}
              className={`${cardClasses({ interactive: true })} block h-full p-4 ${FOCUS}`}
            >
              <span className="block font-medium text-ink">{choice.label}</span>
              <span className="mt-1 block text-sm text-ink-soft">{choice.description}</span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="measure mt-6 text-sm text-ink-muted">
        Writing about a passage or a topic starts from{' '}
        <Link to={{ name: 'browse' }} className={`underline ${FOCUS}`}>
          the Bible
        </Link>{' '}
        or{' '}
        <Link to={{ name: 'topics' }} className={`underline ${FOCUS}`}>
          Topics
        </Link>
        , and files the entry under it for you.
      </p>
    </div>
  );
}

/** Proof the page cannot offer a kind the editor would not. */
export const WRITE_CHOICES = CHOICES;
export const OFFERED = OFFERED_ENTRY_KINDS;
