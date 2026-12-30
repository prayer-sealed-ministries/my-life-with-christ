/**
 * The undo holder: one batch, claimed once.
 *
 * Small enough to read, and worth testing anyway — the two failure modes are
 * both silent. A batch that is not cleared when claimed leaves an Undo button
 * offering work that is already undone; a holder that queues batches restores
 * the wrong one.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import {
  deletedMessage,
  forgetDeleted,
  peekDeleted,
  rememberDeleted,
  takeDeleted,
} from './recently-deleted';
import type { Entry } from '../types';

const entry = (id: string) => ({ id, title: `Fictional ${id}` }) as Entry;

beforeEach(forgetDeleted);

describe('holding one batch', () => {
  it('holds nothing to begin with', () => {
    expect(peekDeleted()).toBeNull();
    expect(takeDeleted()).toBeNull();
  });

  it('holds what it was given, with when', () => {
    rememberDeleted([entry('a'), entry('b')], 1000);
    expect(peekDeleted()?.entries.map((e) => e.id)).toEqual(['a', 'b']);
    expect(peekDeleted()?.at).toBe(1000);
  });

  it('copies the array, so a caller mutating its own list cannot change it', () => {
    const list = [entry('a')];
    rememberDeleted(list);
    list.push(entry('b'));
    expect(peekDeleted()?.entries).toHaveLength(1);
  });

  it('replaces rather than queues', () => {
    // Two undos waiting is how the wrong one gets restored, and there is only
    // ever one banner to claim them with.
    rememberDeleted([entry('a')]);
    const displaced = rememberDeleted([entry('b')]);
    expect(displaced?.entries.map((e) => e.id)).toEqual(['a']);
    expect(peekDeleted()?.entries.map((e) => e.id)).toEqual(['b']);
  });

  it('holds nothing when nothing was deleted', () => {
    rememberDeleted([entry('a')]);
    rememberDeleted([]);
    expect(peekDeleted()).toBeNull();
  });
});

describe('claiming it', () => {
  it('returns the batch and forgets it in one step', () => {
    rememberDeleted([entry('a')]);
    expect(takeDeleted()?.entries.map((e) => e.id)).toEqual(['a']);
    // The step that matters: a second claim finds nothing, so the banner
    // cannot offer to undo work that is already undone.
    expect(takeDeleted()).toBeNull();
    expect(peekDeleted()).toBeNull();
  });

  it('peeking does not claim', () => {
    rememberDeleted([entry('a')]);
    peekDeleted();
    expect(takeDeleted()?.entries).toHaveLength(1);
  });
});

describe('how it reads', () => {
  it('counts in words a person would use', () => {
    expect(deletedMessage(1)).toBe('1 entry deleted.');
    expect(deletedMessage(2)).toBe('2 entries deleted.');
    expect(deletedMessage(12)).toBe('12 entries deleted.');
  });
});
