/**
 * The iOS PDF-import failure, reproduced by removing the feature WebKit lacks.
 *
 * WHAT THIS REPRODUCES, AND WHY IT IS NOT A MOCK
 *
 * Every PDF import inside the installed iOS app failed with "It appears to be
 * damaged", on documents that Apple's own Files app opened and displayed in
 * full. The cause was not the document: it was `page.getTextContent()`, which
 * pdfjs implements as `for await (const chunk of this.streamTextContent())`.
 * Async iteration of a `ReadableStream` is a feature **WebKit does not
 * implement** — `Symbol.asyncIterator` is simply absent from the prototype —
 * so the loop threw `TypeError: undefined is not a function` and the page loop
 * reported a damaged file.
 *
 * Node and Chromium both implement it, which is exactly why this shipped: the
 * unit suite, the Chromium end-to-end suite and the accessibility suite all
 * passed, and the only environment that disagreed was the one the product runs
 * in. Rather than mock pdfjs, these tests DELETE the iterator from
 * `ReadableStream.prototype` for their duration, which is the actual
 * difference between the two runtimes, and drive the real parser over real
 * bytes.
 *
 * Verified by reverting the fix: with `page.getTextContent()` restored in
 * `parsePdf`, every assertion below fails with the device's own TypeError.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { examinedAtLeast } from '../testing/floor';
import { pdf } from './fixtures';
import { parsePdf } from './pdf';

const PROTO = ReadableStream.prototype as unknown as Record<symbol, unknown>;
let saved: unknown;
let removed = false;

beforeEach(() => {
  saved = PROTO[Symbol.asyncIterator];
  removed = Symbol.asyncIterator in PROTO;
  delete PROTO[Symbol.asyncIterator];
});

afterEach(() => {
  if (removed) PROTO[Symbol.asyncIterator] = saved;
});

/** One line of real text, as PDF content-stream operators. */
function op(text: string): string {
  return `BT /F1 12 Tf 72 700 Td (${text}) Tj ET`;
}

function bytesOf(source: string): Uint8Array {
  const out = new Uint8Array(source.length);
  for (let i = 0; i < source.length; i += 1) out[i] = source.charCodeAt(i) & 0xff;
  return out;
}

describe('reading a PDF where ReadableStream cannot be async-iterated', () => {
  /*
    The floor. If Node ever stops providing the iterator, or a future runtime
    never had it, these tests would pass while proving nothing — the removal
    would be a no-op and the suite would be measuring an unchanged runtime.
  */
  it('is actually removing something, so the reproduction is real', () => {
    expect(removed).toBe(true);
    expect(Symbol.asyncIterator in PROTO).toBe(false);
    examinedAtLeast(saved === undefined ? 0 : 1, 1, 'ReadableStream async iterator');
  });

  it('reads a one-page typed PDF', async () => {
    const result = await parsePdf(bytesOf(pdf([[op('ZZWEBKIT page one typed')]])));
    expect(result.pages.map((p) => p.text).join('\n')).toContain('ZZWEBKIT page one typed');
  });

  it('reads every page of a multi-page typed PDF, in order', async () => {
    const result = await parsePdf(
      bytesOf(
        pdf([[op('ZZWEBKIT alpha first')], [op('ZZWEBKIT beta second')], [op('ZZWEBKIT gamma third')]]),
      ),
    );
    const text = result.pages.map((p) => p.text).join('\n');
    expect(text).toContain('ZZWEBKIT alpha first');
    expect(text).toContain('ZZWEBKIT beta second');
    expect(text).toContain('ZZWEBKIT gamma third');
    expect(text.indexOf('ZZWEBKIT alpha first')).toBeLessThan(
      text.indexOf('ZZWEBKIT gamma third'),
    );
    examinedAtLeast(result.pages.length, 3, 'pages read');
  });

  it('does not report an intact document as damaged', async () => {
    /*
      The symptom, named. This is the sentence the owner saw on a physical
      iPhone about a document Apple's Files app rendered in full, and it is the
      one thing this whole lane exists to stop happening.
    */
    let message = '';
    try {
      await parsePdf(bytesOf(pdf([[op('ZZWEBKIT intact document')]])));
    } catch (cause) {
      message = (cause as Error).message;
    }
    expect(message).toBe('');
    expect(message).not.toContain('damaged');
  });
});
