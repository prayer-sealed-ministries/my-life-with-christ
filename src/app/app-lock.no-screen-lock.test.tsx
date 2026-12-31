/**
 * A phone whose own screen lock was removed after App Lock was turned on.
 *
 * Resetting a forgotten PIN is done by the phone's screen lock, so without one
 * the reset is not on offer — and the lock screen used to say nothing at all,
 * which to somebody who had forgotten their PIN reads as "your journal is
 * gone". Seen on an Android emulator on 2026-12-31. It is not gone: adding a
 * screen lock brings the reset back, and this screen is the only place that
 * can say so.
 */

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AppLockGate, AppLockProvider } from './app-lock';
import { useAppLock } from './app-lock-context';
import LockScreen from '../views/LockScreen';
import { PlatformContext } from '../platform/context';
import type { AppLock } from '../platform/app-lock';
import { webPlatform } from '../platform/web';

afterEach(cleanup);

function phone(enabled: boolean) {
  const device = { screenLock: false };
  let resume: (active: boolean) => void = () => {};
  const now = { elapsedMs: 1_000, bootId: 'boot-1' };
  const refuse = async () => { throw new Error('not asked for here'); };
  const lock: AppLock = {
    supported: true,
    getState: async () => ({
      enabled, timeoutMs: 0, failures: 0, lastFailureAt: null, now,
      recoveryAvailable: device.screenLock,
      deviceOwnerName: device.screenLock ? 'your screen lock' : null,
    }),
    now: async () => now,
    verifyPin: refuse, setPin: refuse, disable: refuse, setTimeout: refuse,
    authenticateDeviceCredential: refuse, unlockWithDeviceOwner: refuse,
    setRecentsPrivacy: async () => {},
  };
  function Offered() {
    return <p>{useAppLock().recoveryAvailable ? 'can be turned on' : 'cannot be turned on'}</p>;
  }
  render(
    <PlatformContext.Provider value={{ ...webPlatform, appLock: lock }}>
      <AppLockProvider lock={lock} appState={{ subscribe: (hear) => { resume = hear; return () => {}; } }}>
        <AppLockGate lockScreen={<LockScreen />}><Offered /></AppLockGate>
      </AppLockProvider>
    </PlatformContext.Provider>,
  );
  return {
    /** Out to the phone's settings, a screen lock added, and back. */
    addScreenLockAndReturn: () => act(async () => {
      resume(false);
      device.screenLock = true;
      resume(true);
    }),
  };
}

describe('a phone with no screen lock', () => {
  it('says how a forgotten PIN is reset, and that nothing is lost', async () => {
    phone(true);
    expect(await screen.findByText(/Forgotten your PIN\?/)).toHaveTextContent(
      /Add one in your phone.s settings, then come back here/,
    );
    expect(screen.getByText(/Forgotten your PIN\?/)).toHaveTextContent(/still here/);
    expect(screen.queryByRole('button', { name: 'Forgot your PIN?' })).toBeNull();
  });

  it('offers the reset as soon as somebody comes back having added one', async () => {
    const { addScreenLockAndReturn } = phone(true);
    await screen.findByText(/Forgotten your PIN\?/);
    await addScreenLockAndReturn();
    expect(await screen.findByRole('button', { name: 'Forgot your PIN?' })).toBeEnabled();
    expect(screen.queryByText(/Forgotten your PIN\?/)).toBeNull();
  });

  it('lets App Lock be turned on after the same trip, without a restart', async () => {
    const { addScreenLockAndReturn } = phone(false);
    await screen.findByText('cannot be turned on');
    await addScreenLockAndReturn();
    expect(await screen.findByText('can be turned on')).toBeInTheDocument();
  });
});
