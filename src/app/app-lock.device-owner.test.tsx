/**
 * Unlocking by the device's own owner check: Face ID, Touch ID, a passcode.
 *
 * What matters here is not that a button exists. It is that the proof is the
 * native side's to give — this layer only acts on the answer — and that a
 * refused or cancelled check leaves the journal exactly as shut as it was,
 * with the PIN still on offer. A face that is not recognised must never be a
 * journal that cannot be opened.
 */

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';

import { AppLockGate, AppLockProvider } from './app-lock';
// The real screen, not a stand-in: the button, its wording and its error
// handling are the thing being checked.
import LockScreen from '../views/LockScreen';
import { PlatformContext } from '../platform/context';
import type { AppStateSource } from '../platform/app-state';
import type { AppLock, AppLockState } from '../platform/app-lock';
import { webPlatform } from '../platform/web';
import type { Platform } from '../platform/ports';

const PRIVATE_TEXT = 'PRIVATE-JOURNAL-CONTENT';

let MOUNTS = 0;

function PrivateJournal() {
  useEffect(() => {
    MOUNTS += 1;
  }, []);
  return <p>{PRIVATE_TEXT}</p>;
}


function inertAppState(): AppStateSource {
  return { subscribe: () => () => {} };
}

function fakeLock(options: { deviceOwnerName?: string | null; owner?: () => Promise<boolean> }) {
  const calls = { unlockWithDeviceOwner: 0, authenticateDeviceCredential: 0 };
  const state = (): AppLockState => ({
    enabled: true,
    timeoutMs: 0,
    failures: 2,
    lastFailureAt: null,
    recoveryAvailable: true,
    // `??` would turn an explicit null back into a name, which is the
    // case this file most needs to be able to express.
    deviceOwnerName: 'deviceOwnerName' in options ? options.deviceOwnerName ?? null : 'Face ID',
    now: { elapsedMs: 1_000, bootId: 'boot-1' },
  });
  const lock: AppLock = {
    supported: true,
    getState: async () => state(),
    now: async () => ({ elapsedMs: 1_000, bootId: 'boot-1' }),
    verifyPin: async () => ({
      ok: false,
      failures: 2,
      lastFailureAt: null,
      now: { elapsedMs: 1_000, bootId: 'boot-1' },
    }),
    setPin: async () => {},
    disable: async () => {},
    setTimeout: async () => {},
    authenticateDeviceCredential: async () => {
      calls.authenticateDeviceCredential += 1;
      return true;
    },
    unlockWithDeviceOwner: async () => {
      calls.unlockWithDeviceOwner += 1;
      return options.owner ? options.owner() : true;
    },
    setRecentsPrivacy: async () => {},
  };
  return { lock, calls };
}

function mount(lock: AppLock) {
  const platform: Platform = { ...webPlatform, appLock: lock };
  return render(
    <PlatformContext.Provider value={platform}>
      <AppLockProvider lock={lock} appState={inertAppState()}>
        <AppLockGate lockScreen={<LockScreen />}>
          <PrivateJournal />
        </AppLockGate>
      </AppLockProvider>
    </PlatformContext.Provider>,
  );
}

afterEach(() => {
  cleanup();
  MOUNTS = 0;
  vi.restoreAllMocks();
});

describe('the device owner, as a way in', () => {
  it('is offered by the name the device itself uses', async () => {
    const { lock } = fakeLock({ deviceOwnerName: 'Touch ID' });
    mount(lock);
    expect(await screen.findByRole('button', { name: 'Use Touch ID' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Face ID/ })).not.toBeInTheDocument();
  });

  it('is not offered at all where the device has none', async () => {
    const { lock } = fakeLock({ deviceOwnerName: null });
    mount(lock);
    await screen.findByText('App locked');
    expect(screen.queryByRole('button', { name: /^Use / })).not.toBeInTheDocument();
  });

  it('opens the journal when the device says it is them', async () => {
    const { lock, calls } = fakeLock({ owner: async () => true });
    mount(lock);
    const button = await screen.findByRole('button', { name: 'Use Face ID' });
    expect(await settledMounts()).toBe(0);

    await act(async () => {
      button.click();
    });

    await waitFor(() => expect(screen.getByText(PRIVATE_TEXT)).toBeInTheDocument());
    expect(calls.unlockWithDeviceOwner).toBe(1);
    // And it never used the recovery route, which grants the right to CHANGE
    // the PIN. Opening the journal and replacing the lock are different acts.
    expect(calls.authenticateDeviceCredential).toBe(0);
  });

  it('leaves the journal shut when the device says it is not', async () => {
    const { lock } = fakeLock({ owner: async () => false });
    mount(lock);
    const button = await screen.findByRole('button', { name: 'Use Face ID' });

    await act(async () => {
      button.click();
    });

    expect(await settledMounts()).toBe(0);
    expect(screen.queryByText(PRIVATE_TEXT)).not.toBeInTheDocument();
    // Still offered: a cancelled check is not a lockout.
    expect(screen.getByRole('button', { name: 'Use Face ID' })).toBeInTheDocument();
  });

  it('leaves the journal shut when the check itself fails', async () => {
    const { lock } = fakeLock({
      owner: async () => {
        throw new Error('no biometry hardware');
      },
    });
    mount(lock);
    const button = await screen.findByRole('button', { name: 'Use Face ID' });

    await act(async () => {
      button.click();
    });

    expect(await settledMounts()).toBe(0);
    expect(screen.queryByText(PRIVATE_TEXT)).not.toBeInTheDocument();
  });
});

/** Flush React's work before reading the counter; see app-lock.gate.test.tsx. */
async function settledMounts(): Promise<number> {
  await act(async () => {});
  return MOUNTS;
}
