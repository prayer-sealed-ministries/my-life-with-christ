/**
 * The ministry, the giving link, and the Florida notice.
 *
 * Most of this file guards against *helpfulness*. The disclosure is statutory
 * text: shortening it for a narrow screen, sentence-casing the capitals, or
 * moving the helpline inside the sentence would each leave the app soliciting
 * with a notice that no longer says what the statute requires. So it is
 * asserted character for character against the constant, and the constant
 * carries the words copied from prayersealed.org.
 *
 * The other half is the line both app stores draw: a charitable donation may
 * be collected outside the app and not inside it. There is no payment sheet
 * here and there is no way to reach one, and that is asserted as an absence
 * rather than assumed from the fact that nobody wrote one.
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import AboutView from './AboutView';
import { RouterProvider } from '../app/router';
import {
  EIN,
  FDACS_HREF,
  FL_DISCLOSURE,
  FL_DOCUMENT_NO,
  FL_HELPLINE_HREF,
  FL_HELPLINE_LABEL,
  FL_REGISTRATION,
  GIVE_URL,
  MINISTRY_NAME,
  MINISTRY_PLACE,
} from '../lib/ministry';
import { examinedAtLeast } from '../testing/floor';

afterEach(cleanup);

const mount = () =>
  render(
    <RouterProvider>
      <AboutView />
    </RouterProvider>,
  );

const text = () => (document.querySelector('main, div')?.textContent ?? document.body.textContent) ?? '';

describe('who makes it', () => {
  it('names the ministry, where it is, and its federal status', () => {
    mount();
    expect(text()).toContain(MINISTRY_NAME);
    expect(text()).toContain(MINISTRY_PLACE);
    expect(text()).toContain('501(c)(3) public charity');
    expect(text()).toContain(EIN);
    expect(text()).toContain(FL_DOCUMENT_NO);
  });

  it('still says the version, so a bug report can name a build', () => {
    mount();
    expect(text()).toMatch(/Version \d/);
  });
});

describe('support this ministry', () => {
  it('gives on the website, in the reader’s own browser', () => {
    mount();
    const give = screen.getByRole('link', { name: /^Give at/ });
    expect(give).toHaveAttribute('href', GIVE_URL);
    // The support page, not the payment processor: the disclosure and the
    // cancellation terms are on that page, and a button that jumped past them
    // would be soliciting without them.
    expect(GIVE_URL).toContain('prayersealed.org/support.html');
    expect(GIVE_URL).not.toContain('stripe.com');
  });

  it('takes no payment, and offers no way to make one', () => {
    mount();
    // The line both stores draw, asserted as an absence. Apple 3.2.1(vi) lets
    // a non-profit collect donations only outside the app; Google Play's
    // Payments policy exempts a donation only where it is not an in-app
    // purchase. A form here would breach both.
    expect(document.querySelectorAll('form')).toHaveLength(0);
    expect(document.querySelectorAll('input')).toHaveLength(0);
    expect(text()).toMatch(/takes no payment/i);
    expect(text()).not.toMatch(/card number|expiry|CVC|checkout/i);
  });

  it('says the gift is tax deductible, in the ministry’s own words', () => {
    mount();
    expect(text()).toContain('Contributions are tax deductible to the extent allowed by law.');
  });
});

describe('the Florida notice', () => {
  it('appears word for word, capitals included', () => {
    mount();
    // Character for character. Sentence-casing it, wrapping it differently, or
    // trimming it for a phone would each make it something other than the
    // notice.
    expect(text()).toContain(FL_DISCLOSURE);
    expect(FL_DISCLOSURE).toBe(FL_DISCLOSURE.toUpperCase());
    expect(FL_DISCLOSURE).toContain('REGISTRATION DOES NOT IMPLY ENDORSEMENT');
  });

  it('carries the registration number, the helpline and FDACS', () => {
    mount();
    expect(text()).toContain(FL_REGISTRATION);

    const helpline = screen.getByRole('link', { name: FL_HELPLINE_LABEL });
    expect(helpline).toHaveAttribute('href', FL_HELPLINE_HREF);
    expect(screen.getByRole('link', { name: 'FDACS.gov' })).toHaveAttribute('href', FDACS_HREF);
  });

  it('keeps the helpline outside the sentence, as the website does', () => {
    // On prayersealed.org the notice ends at "WITHIN THE STATE." and the
    // number is a separate line. Folding it in would be a rewrite.
    expect(FL_DISCLOSURE).not.toContain('1-800');
    expect(FL_DISCLOSURE).not.toContain('435-7352');
    expect(FL_DISCLOSURE).toContain('BY CALLING TOLL-FREE WITHIN THE STATE.');
  });

  it('is reachable without opening anything', () => {
    mount();
    // Not behind a disclosure, not in a drawer. Somebody who reads the Give
    // button must be able to read this without a second decision.
    const disclosure = screen.getByText(FL_DISCLOSURE);
    expect(disclosure.closest('details'), 'the notice is inside a disclosure').toBeNull();
    expect(disclosure.closest('dialog'), 'the notice is inside a dialog').toBeNull();
  });
});

describe('every outward link is deliberate', () => {
  it('leaves this origin only where it means to, and never unsafely', () => {
    mount();
    const outward = [...document.querySelectorAll('a[href]')].filter((a) =>
      /^https?:/.test(a.getAttribute('href') ?? ''),
    );
    examinedAtLeast(outward.length, 2, 'outward links on About');
    for (const link of outward) {
      // `noopener` on anything that could be opened in a new tab: a page we do
      // not control must not reach back through `window.opener`.
      expect(link.getAttribute('rel') ?? '', link.getAttribute('href') ?? '').toContain('noopener');
    }
    const hrefs = outward.map((a) => a.getAttribute('href'));
    expect(hrefs).toContain(GIVE_URL);
    expect(hrefs).toContain(FDACS_HREF);
  });
});
