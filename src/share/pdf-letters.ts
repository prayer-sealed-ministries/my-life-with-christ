/**
 * Can the shared PDF show this text?
 *
 * The PDF uses the typefaces every reader already has (`pdf.ts` says why), and
 * those hold Western European letters only. Given Greek, Hebrew, Polish or an
 * emoji, the writer does not fail: it puts other letters in their place. The
 * preview above the button shows the words as they were written, so somebody
 * would have sent nonsense believing they had read it first, and what is sent
 * cannot be taken back.
 *
 * So the page is asked before it is offered. Kept apart from `pdf.ts` because
 * the answer is needed on screen, before anybody has asked for a PDF.
 */

import type { SharedEntryDocument } from './entry-document';

/** Latin-1, and the punctuation and letters Windows-1252 adds to it. */
const DRAWABLE =
  /^[\t\n\r\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

/** Letters that arrive in two parts, as some pasted text does, count as the one they make. */
export const pdfText = (text: string): string => text.normalize('NFC');

export function pdfCanShow(document: SharedEntryDocument): boolean {
  return [
    document.title,
    document.date,
    ...document.scripture,
    ...document.details.flat(),
    ...document.sections.flatMap((section) => [section.heading, section.body]),
    ...document.links.flatMap((link) => [link.label, link.url]),
  ].every((text) => DRAWABLE.test(pdfText(text)));
}
