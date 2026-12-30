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
