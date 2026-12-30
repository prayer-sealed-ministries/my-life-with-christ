/**
 * What a button says is what it opens.
 *
 * A route that carries no kind opens a SERMON — `blankForm` defaults to it —
 * so three invitations that say nothing about a sermon were opening sermon
 * notes: "Write about Marriage", "Add entry for this passage", and "Write the
 * first entry". Somebody writing what Marriage meant to them was shown a
 * speaker field and asked where the service was.
 *
 * The rule, stated once: only an invitation whose own words say *sermon* opens
 * Sermon Notes. Everything else opens the kind it names, or a Reflection when
 * it names none.
 *
 * Two things this file does deliberately. It sweeps **every** topic rather
 * than sampling one, because the reported symptom was one topic and the cause
 * was one shared component — a test on Marriage alone would have proved
 * nothing about the other 39. And it asserts the sermon invitations still open
 * sermons, because a fix that renamed the default everywhere would pass every
 * assertion about the broken buttons and break the working ones.
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { topics } from '../app/data';
import { parseHash, RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { DexieStorageProvider } from '../storage/db';
import { examinedAtLeast } from '../testing/floor';
import EntryEditor from './EntryEditor';
import LegacyView from './LegacyView';
import TopicView from './TopicView';

let dbCount = 0;
const freshStorage = () => new DexieStorageProvider(`invitation-kind-${(dbCount += 1)}`);

function mount(ui: React.ReactNode, storage = freshStorage()) {
  return render(
    <RouterProvider>
      <StorageContextProvider provider={storage}>{ui}</StorageContextProvider>
    </RouterProvider>,
  );
}

afterEach(cleanup);



describe('every topic invitation opens a reflection, not a sermon', () => {
  it('names the kind on all of them, and keeps the topic', async () => {
    const seen: string[] = [];
    for (const topic of topics) {
      const view = mount(<TopicView topicId={topic.id} />);
      const link = await screen.findByRole('link', { name: `Write about ${topic.name}` });
      const route = parseHash(link.getAttribute('href') ?? '');

      expect(route.name).toBe('newEntry');
      if (route.name !== 'newEntry') throw new Error('unreachable');
      expect(route.kind, `"Write about ${topic.name}" opens a ${route.kind ?? 'sermon'}`).toBe(
        'reflection',
      );
      // The kind is useless if the topic was lost getting there.
      expect(route.anchor).toBe(`topic:${topic.id}`);
      seen.push(topic.id);
      view.unmount();
      cleanup();
    }

    // The floor, and the point of the sweep: 40 topics, not the one that was
    // reported.
    examinedAtLeast(seen.length, 40, 'topic invitations checked');
    expect(new Set(seen).size, 'a topic was counted twice').toBe(seen.length);
  });

  it('opens the editor already set to Reflection, with the topic attached', async () => {
    const topic = topics[0];
    const storage = freshStorage();
    await storage.open();

    const view = mount(<TopicView topicId={topic.id} />, storage);
    const link = await screen.findByRole('link', { name: `Write about ${topic.name}` });
    const route = parseHash(link.getAttribute('href') ?? '');
    if (route.name !== 'newEntry') throw new Error('unreachable');
    view.unmount();
    cleanup();

    // Through the editor the way the router drives it, not by asserting on the
    // URL twice: the href could be perfect and the editor ignore it.
    window.location.hash = '#/entry/new';
    mount(<EntryEditor kindParam={route.kind} anchorParam={route.anchor} />, storage);

    // A reflection leads with its own box; Notes waits behind "Add more".
    await waitFor(() => expect(screen.getByLabelText('Reflection')).toBeTruthy());
    expect((screen.getByLabelText('Kind') as HTMLSelectElement).value).toBe('reflection');
    expect(screen.getByText(`Topic: ${topic.name}`)).toBeTruthy();
  });
});

describe('the other invitations say what they open', () => {
  it('the book page opens a reflection rather than a sermon', async () => {
    mount(<LegacyView />);
    const link = await screen.findByRole('link', { name: 'Write the first entry' });
    const route = parseHash(link.getAttribute('href') ?? '');
    expect(route.name).toBe('newEntry');
    if (route.name !== 'newEntry') throw new Error('unreachable');
    expect(route.kind).toBe('reflection');
  });

  /*
    The other direction, and the reason this test exists at all: a "fix" that
    changed the DEFAULT kind would satisfy every assertion above and quietly
    turn the sermon invitations into reflections. These say sermon, so they
    must still open one.
  */
  it('an invitation that says sermon still opens sermon notes', async () => {
    const { LAUNCH_ACTIONS } = await import('../app/launch-actions');
    const fast = LAUNCH_ACTIONS['sermon-fast-capture'];
    expect(fast.name).toBe('newEntry');
    if (fast.name !== 'newEntry') throw new Error('unreachable');
    expect(fast.kind).toBe('sermon');

    const { SHARE_REVIEW_ROUTE } = await import('../platform/native-share');
    expect(SHARE_REVIEW_ROUTE.name).toBe('newEntry');
    if (SHARE_REVIEW_ROUTE.name !== 'newEntry') throw new Error('unreachable');
    expect(SHARE_REVIEW_ROUTE.kind).toBe('sermon');
  });

  it('the bare route still opens a sermon, for links that predate the kind', async () => {
    // `#/entry/new` with nothing on it is the oldest link this app has, and
    // "New sermon note" still uses it. Changing what it means would rewrite
    // what those links do.
    const route = parseHash('/entry/new');
    expect(route.name).toBe('newEntry');
    if (route.name !== 'newEntry') throw new Error('unreachable');
    expect(route.kind).toBeUndefined();

    window.location.hash = '#/entry/new';
    mount(<EntryEditor />);
    // A reflection leads with its own box; Notes waits behind "Add more".
    await waitFor(() => expect(screen.getByLabelText('Reflection')).toBeTruthy());
    expect((screen.getByLabelText('Kind') as HTMLSelectElement).value).toBe('sermon');
  });
});
