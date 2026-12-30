/**
 * The privacy policy must be reachable from inside the app.
 *
 * A constant holding a URL is the easiest thing in this repository to ship
 * unwired — `src/lib/attribution.ts` was written, exported, unit-tested and
 * called by nothing, and went to production that way. So this does not test
 * the constant. It renders the two screens a reader actually opens and asserts
 * the link is on them, pointing at the published policy.
 *
 * It also asserts the address is written out as the link text. The app has no
 * network of its own; somebody reading it offline cannot follow the link and
 * must still be able to see where to go.
 *
 * Verified by deleting the paragraph from each view in turn, which fails.
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { RouterProvider } from '../app/router';
import { StorageContextProvider } from '../app/storage';
import { ThemeProvider } from '../app/theme';
import { DexieStorageProvider } from '../storage/db';
import { PRIVACY_POLICY_LABEL, PRIVACY_POLICY_URL } from '../lib/privacy-policy';
import HelpView from './HelpView';
import SettingsView from './SettingsView';
import { examinedAtLeast } from '../testing/floor';

let dbCounter = 0;

function renderInApp(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <RouterProvider>
        <StorageContextProvider
          provider={new DexieStorageProvider(`journey-policy-link-${(dbCounter += 1)}`)}
        >
          {ui}
        </StorageContextProvider>
      </RouterProvider>
    </ThemeProvider>,
  );
}

const SCREENS: Array<[string, React.ReactNode]> = [
  ['Settings', <SettingsView key="settings" />],
  ['Help', <HelpView key="help" />],
];

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the privacy policy is linked from the app', () => {
  it.each(SCREENS)('%s carries the link, with the address as its text', (_name, ui) => {
    renderInApp(ui);
    const link = screen.getByRole('link', { name: PRIVACY_POLICY_LABEL });
    expect(link).toHaveAttribute('href', PRIVACY_POLICY_URL);
    // Opening a new tab from an app's own webview is how `window.opener`
    // reaches back; the saved-links renderer sets the same pair.
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('checks both screens, not one', () => {
    examinedAtLeast(SCREENS.length, 2, 'screens carrying the policy link');
  });

  it('points at the companion, over https, with no trailing slash to redirect', () => {
    const url = new URL(PRIVACY_POLICY_URL);
    expect(url.protocol).toBe('https:');
    expect(url.host).toBe('journal.prayersealed.org');
    expect(url.pathname).toBe('/privacy');
    expect(PRIVACY_POLICY_LABEL).toBe(`${url.host}${url.pathname}`);
  });
});
