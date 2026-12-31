/**
 * What the PDF says it can show is what comes back out of a real PDF.
 *
 * The list in `pdf-letters.ts` is a claim about somebody else's typefaces, so
 * every character on it is written to a file and read back by the app's own
 * extractor.
 */

import { describe, expect, it } from 'vitest';

import { parsePdf } from '../import/pdf';
import { examinedAtLeast } from '../testing/floor';
import type { SharedEntryDocument } from './entry-document';
import { renderSharedEntryPdf } from './pdf';
import { pdfCanShow } from './pdf-letters';

const page = (body: string, extra: Partial<SharedEntryDocument> = {}): SharedEntryDocument => ({
  title: 'ZZ Page', date: '6 December 2026', kind: 'Sermon Notes', scripture: [], details: [], links: [],
  sections: [{ heading: 'My notes', body, provided: false }], ...extra,
});
const readBack = async (body: string) => {
  const { pages } = await parsePdf(await renderSharedEntryPdf(page(body)));
  return pages.map((p) => p.text).join('\n');
};

describe('letters the shared PDF can show', () => {
  it('every character it accepts comes back out of the file', async () => {
    const accepted: string[] = [];
    for (let code = 0x21; code <= 0x2122; code += 1) {
      const letter = String.fromCharCode(code);
      // A soft hyphen is an invitation to break a line, not a letter.
      if (code !== 0xa0 && code !== 0xad && pdfCanShow(page(letter))) accepted.push(letter);
    }
    examinedAtLeast(accepted.length, 210, 'characters the PDF claims to show');
    // A few have a twin that looks the same: the extractor answers "μ" for "µ".
    const seen = (value: string) => value.normalize('NFKC');
    const text = seen(await readBack(accepted.map((letter) => `x${letter}x`).join(' ')));
    expect(accepted.filter((letter) => !text.includes(seen(`x${letter}x`)))).toEqual([]);
  });

  it.each([
    ['Greek', 'λόγος'], ['Hebrew', 'דָּבָר'], ['Polish', 'łaska'], ['Cyrillic', 'вера'], ['Korean', '은혜'], ['an emoji', '🙏'], ['an arrow', '→'],
  ])('it does not offer %s', (_name, word) => {
    expect(pdfCanShow(page(word))).toBe(false);
    expect(pdfCanShow(page('plain', { title: word }))).toBe(false);
    expect(pdfCanShow(page('plain', { details: [['Speaker', word]] }))).toBe(false);
    expect(pdfCanShow(page('plain', { links: [{ url: 'https://example.org', label: word }] }))).toBe(false);
    expect(pdfCanShow(page('plain', { scripture: [word] }))).toBe(false);
  });

  it('takes an accent that arrived as a separate mark', async () => {
    const parted = 'oracio\u0301n';
    expect(pdfCanShow(page(parted))).toBe(true);
    expect(await readBack(parted)).toContain('oración');
  });
});
