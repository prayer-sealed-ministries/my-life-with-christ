/**
 * "Damaged" is a claim about somebody's file, so it must be earned.
 *
 * Every PDF failure used to produce the same sentence, and for one release
 * that sentence was wrong: a feature WebKit does not implement made the parser
 * report intact handouts as damaged. The owner saw "the file is damaged" about
 * a document Apple's Files app opened and displayed in full, and reasonably
 * believed the file was broken.
 *
 * Telling somebody their record is corrupt when it is not is the kind of wrong
 * answer that makes a person delete the original. So damage is now a finding
 * — pdfjs's own `InvalidPDFException` — and everything else says that the
 * failure was here.
 *
 * Both directions are checked, because only asserting the damaged case would
 * pass just as well if EVERYTHING were still called damaged.
 */
import { describe, expect, it } from 'vitest';

import { parsePdf } from './pdf';

/** Bytes shaped like a PDF that pdfjs will not parse. */
function malformedPdf(): Uint8Array {
  const text = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n';
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

/**
 * A failure that is not the document's fault, staged the way it really happens.
 *
 * pdfjs takes ownership of the buffer it is handed and detaches it, which this
 * repository already documents as a live hazard — a second read of the same
 * array finds zero bytes. Detaching it up front produces a genuine runtime
 * failure on intact-looking bytes, which is the shape of the iOS defect
 * without pretending to be it.
 */
function detachedPdf(): Uint8Array {
  const bytes = new Uint8Array(1024);
  bytes.set([0x25, 0x50, 0x44, 0x46], 0);
  structuredClone(bytes.buffer, { transfer: [bytes.buffer] });
  return bytes;
}

async function failure(bytes: Uint8Array) {
  try {
    await parsePdf(bytes);
    return null;
  } catch (cause) {
    return cause as Error & { cause?: unknown };
  }
}

describe('what a PDF failure is allowed to say', () => {
  it('calls a genuinely invalid document damaged', async () => {
    const error = await failure(malformedPdf());
    expect(error?.message).toBe('That PDF could not be opened. The file appears to be damaged.');
  });

  it('does not call a runtime failure damaged', async () => {
    const error = await failure(detachedPdf());
    expect(error).not.toBeNull();
    expect(error?.message).not.toMatch(/damaged/i);
    expect(error?.message).toBe('That PDF could not be opened on this device. Nothing was imported.');
  });

  it('never blames the reader with a password they were not asked for', async () => {
    // The old sentence offered "damaged or password-protected" for everything,
    // so a person with neither problem was given two wrong explanations.
    const both = [await failure(malformedPdf()), await failure(detachedPdf())];
    for (const error of both) {
      expect(error?.message).not.toMatch(/password/i);
    }
    expect(both.filter(Boolean)).toHaveLength(2);
  });

  it('keeps the original error as the cause, without putting it on screen', async () => {
    const damaged = await failure(malformedPdf());
    const runtime = await failure(detachedPdf());

    // The chain survives...
    expect(damaged?.cause).toBeDefined();
    expect(runtime?.cause).toBeDefined();
    expect((runtime?.cause as Error).name).toBe('DataCloneError');

    // ...and none of the library's own wording reaches the message.
    const internals = (runtime?.cause as Error).message;
    expect(internals.length).toBeGreaterThan(0);
    expect(runtime?.message).not.toContain(internals);
  });
});
