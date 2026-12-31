/**
 * Where a reference lands.
 *
 * One answer to "the reader named Luke 15:11 — which page is that?", shared by
 * everything that can be handed a reference: the search box, the Bible's own
 * find field, and a book's chapter list.
 *
 * It was written inside `SearchView` and used only there. The moment a second
 * caller needed it, the choice was to copy five lines or to move them — and
 * two copies of "which page is that" is how the same reference starts opening
 * two different pages depending on where it was typed.
 *
 * The segment holding the verse, when one exists: under `refs-only` that is
 * the whole chapter, under `public` it is whichever outline entry covers it.
 * Where the data knows of no such segment the book itself is the honest
 * answer — never a dead end, never a "not found" for a verse that exists.
 */

import type { Sections } from '../app/sections';

export interface PassagePoint {
  readonly book: string;
  readonly chapterStart: number;
  readonly verseStart: number;
}

export type PassageRoute =
  | { readonly name: 'passage'; readonly bookId: string; readonly segmentId: string }
  | { readonly name: 'book'; readonly bookId: string };

export function passageRouteFor(ref: PassagePoint, sections: Sections): PassageRoute {
  const segment = sections.segmentContaining(ref.book, ref.chapterStart, ref.verseStart);
  return segment
    ? { name: 'passage', bookId: ref.book, segmentId: segment.id }
    : { name: 'book', bookId: ref.book };
}
