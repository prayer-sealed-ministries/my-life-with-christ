/**
 * Where an entry's story came from, and where it went.
 *
 * Both ends are read from the one link the later entry holds (`lib/story.ts`).
 * An earlier entry that is not in the journal is said to be missing rather than
 * passed over: it may be waiting in Recently deleted, and somebody reading a
 * follow-up deserves to know there was something before it. Its title is not
 * shown while it is deleted, because deleted writing is shown in one place.
 */

import { Link } from '../app/router';
import { useStorageQuery } from '../app/storage';
import { Button } from '../components/ui';
import { formatDay } from '../lib/dates';
import { followUps } from '../lib/story';
import { isDeleted } from '../storage/semantics';
import type { Entry } from '../types';

interface Story {
  /** The link this answer is about, so an old answer is never shown for a new one. */
  link?: string;
  earlier?: Entry;
  later: Entry[];
}

const UNREAD: Story = { later: [] };

function StoryLink({ entry }: { entry: Entry }) {
  return (
    <>
      <Link to={{ name: 'entry', id: entry.id }} className="font-medium text-ink underline focus-visible:outline-2">
        {entry.title.trim() || 'Untitled'}
      </Link>
      {`, ${formatDay(entry.date)}`}
    </>
  );
}

export function StoryLinks({
  entryId,
  link,
  removed,
  onToggle,
}: {
  /** The saved entry on screen. Absent while a new one is being written. */
  entryId?: string;
  /** The earlier entry this one continues, or did until a moment ago. */
  link?: string;
  /** The link has been taken off and that has not been saved yet. */
  removed: boolean;
  onToggle: () => void;
}) {
  const { data, complete } = useStorageQuery<Story>(
    async (storage) => {
      const [earlier, entries] = await Promise.all([
        link === undefined ? undefined : storage.getEntry(link),
        entryId === undefined ? [] : storage.listEntries(),
      ]);
      const later = entryId === undefined ? [] : followUps(entries).get(entryId) ?? [];
      return { link, earlier, later: [...later].reverse() };
    },
    [entryId, link],
    UNREAD,
  );

  // "Not here" is a claim, and it waits for an answer about this very link.
  const answered = complete && data.link === link;
  const { earlier, later } = data;
  if (!answered || (link === undefined && later.length === 0)) return null;

  return (
    <div className="mt-4 space-y-2 rounded-card border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
      {link !== undefined ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="min-w-0">
            {earlier && !isDeleted(earlier) ? (
              <>
                {removed ? 'Once you save, this no longer continues ' : 'Continues '}
                <StoryLink entry={earlier} />
              </>
            ) : earlier ? (
              <>
                {removed ? 'Once you save, this no longer continues an entry in ' : 'Continues an entry that was deleted. It is in '}
                <Link to={{ name: 'recentlyDeleted' }} className="underline focus-visible:outline-2">
                  Recently deleted
                </Link>
                {removed ? '.' : ', and this link works again if you put it back.'}
              </>
            ) : removed ? (
              'Once you save, the link to the missing entry is gone.'
            ) : (
              'Continues an earlier entry that is no longer in this journal.'
            )}
          </p>
          {/* One button that changes its words, so focus stays where it is. */}
          <Button variant="ghost" className="-mx-4 -my-1" onClick={onToggle}>
            {removed ? 'Keep the link' : 'Remove link'}
          </Button>
        </div>
      ) : null}

      {later.length === 1 ? (
        <p>
          Continued in <StoryLink entry={later[0]} />
        </p>
      ) : null}
      {later.length > 1 ? (
        <div>
          <p>Continued in</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {later.map((entry) => (
              <li key={entry.id}>
                <StoryLink entry={entry} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
