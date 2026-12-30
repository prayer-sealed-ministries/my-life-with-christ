/**
 * Support, as its own page, saying everything the About section says.
 *
 * The page exists because the owner asked for a line on the menu, and the
 * risk it introduces is drift: two solicitations, one disclosure kept up to
 * date. So this asserts the page carries the statutory text character for
 * character against the constant, exactly as the About test does — and the
 * two views render one component, which is what makes both true at once.
 *
 * The store rule is asserted as an absence, not assumed: a charitable
 * donation may be collected outside the app and not inside it, so there must
 * be no payment control here and no way to reach one.
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import SupportView from './SupportView';
import AboutView from './AboutView';
import { RouterProvider } from '../app/router';
import {
  FDACS_HREF,
  FL_DISCLOSURE,
  FL_HELPLINE_HREF,
  FL_REGISTRATION,
  GIVE_URL,
  MINISTRY_NAME,
} from '../lib/ministry';
import { examinedAtLeast } from '../testing/floor';

afterEach(cleanup);

const mount = (view: 'support' | 'about' = 'support') =>
  render(<RouterProvider>{view === 'support' ? <SupportView /> : <AboutView />}</RouterProvider>);

const text = () => document.body.textContent ?? '';

describe('the Support page', () => {
  it('is a page, with one h1 that names it', () => {
    mount();
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Support this ministry');
  });

  it('says who is being supported before it asks', () => {
    mount();
    expect(text()).toContain(MINISTRY_NAME);
    expect(text()).toContain('501(c)(3)');
  });

  it('gives, by sending the reader to the website', () => {
    mount();
    const give = screen.getByRole('link', { name: /Give at prayersealed\.org/ });
    expect(give).toHaveAttribute('href', GIVE_URL);
    // The support page, not the payment processor: the disclosure, the tax
    // status and the cancellation terms are on that page.
    expect(GIVE_URL).toContain('prayersealed.org/support.html');
  });

  it('carries the Florida notice, word for word', () => {
    mount();
    expect(text()).toContain(FL_DISCLOSURE);
    expect(text()).toContain(FL_REGISTRATION);
    expect(screen.getByRole('link', { name: /1-800-HELP-FLA/ })).toHaveAttribute(
      'href',
      FL_HELPLINE_HREF,
    );
    expect(screen.getByRole('link', { name: /FDACS/ })).toHaveAttribute('href', FDACS_HREF);
  });

  it('takes no payment and offers no way to make one', () => {
    mount();
    expect(document.querySelectorAll('form')).toHaveLength(0);
    expect(document.querySelectorAll('input')).toHaveLength(0);
    const forbidden = [/card number/i, /\bcvv\b/i, /expiry/i, /\$\d/, /apple pay/i, /google pay/i];
    for (const pattern of forbidden) {
      expect(text(), `the page offers ${pattern}`).not.toMatch(pattern);
    }
    examinedAtLeast(forbidden.length, 6, 'payment surfaces ruled out');
  });
});

describe('the Give button fits a narrow screen with the text doubled', () => {
  /*
   * It did not. At 320px with 200% text the row was 344px wide on CI's font
   * and the whole page scrolled sideways — 1.4.10, found the day About and
   * Support were first swept, on a page that had been shipping for weeks.
   *
   * The cause is the ordinary one: a flex item will not shrink below its own
   * content, and this one's content is a domain name. Measured locally at
   * 240% text, which is where a macOS font reproduces what CI's font does at
   * 200%: 374px before, 320px after.
   *
   * Asserted as a class contract rather than a width, because a width
   * measured in jsdom is a number about nothing — and the rendered-page
   * version of this assertion is `reflow.spec.ts`, which now sweeps both
   * pages.
   */
  it('may wrap and may not exceed its container', () => {
    mount();
    const give = screen.getByRole('link', { name: /Give at prayersealed\.org/ });
    const className = give.className;
    expect(className, 'the Give button cannot shrink below its own words').toContain('max-w-full');
    expect(className, 'the Give button cannot wrap its words').toContain('flex-wrap');
    expect(className, 'a wrapped label is not centred').toContain('text-center');
  });
});

describe('the page and the About section cannot drift apart', () => {
  it('renders the same disclosure, the same link and the same words', () => {
    const support = mount('support');
    const supportText = support.container.textContent ?? '';
    const supportGive = support.container.querySelector(`a[href="${GIVE_URL}"]`);
    cleanup();

    const about = mount('about');
    const aboutText = about.container.textContent ?? '';
    const aboutGive = about.container.querySelector(`a[href="${GIVE_URL}"]`);

    expect(supportGive, 'the Support page lost its Give link').not.toBeNull();
    expect(aboutGive, 'About lost its Give link').not.toBeNull();
    expect(supportGive!.textContent).toBe(aboutGive!.textContent);

    // The statutory text, in both, identical — which is the whole reason the
    // two render one component.
    expect(supportText).toContain(FL_DISCLOSURE);
    expect(aboutText).toContain(FL_DISCLOSURE);

    const shared = 'The app takes no payment and never sees your card.';
    expect(supportText).toContain(shared);
    expect(aboutText).toContain(shared);
  });
});
