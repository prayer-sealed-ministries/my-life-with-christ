/**
 * What the native side is allowed to leave out.
 *
 * This file exists because of a bug that shipped as far as a simulator and
 * would have reached every iPhone: the plugin put Swift optionals into the
 * dictionary it resolved, the bridge could not serialise them, `getState`
 * rejected — and the gate, which fails closed on purpose, hid the journal on a
 * phone where App Lock had never been switched on at all. The app opened on a
 * screen saying "App Lock could not verify its state" and there was no way
 * past it.
 *
 * The native fix is to send `null` rather than a wrapped optional. The check
 * here is the other half: that a payload whose optional fields are null — or
 * missing altogether, which is what an older build would send — is read as
 * "nothing recorded" rather than refused. A lock that cannot read its own
 * state is a journal nobody can open, so this errs towards accepting and
 * leaves refusing for a payload that is genuinely unusable.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const getState = vi.fn();
const verifyPin = vi.fn();

vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    getState: (...args: unknown[]) => getState(...args),
    verifyPin: (...args: unknown[]) => verifyPin(...args),
    now: async () => ({ elapsedMs: 1, bootId: 'boot' }),
    setPin: async () => ({ ok: true }),
    disable: async () => ({ ok: true }),
    setTimeout: async () => {},
    authenticateDeviceCredential: async () => ({ ok: true }),
    unlockWithDeviceOwner: async () => ({ ok: true }),
    setRecentsPrivacy: async () => {},
  }),
}));

const { nativeAppLock } = await import('./app-lock');

/** What a phone with App Lock switched off actually sends. */
const quiet = {
  enabled: false,
  timeoutMs: 0,
  failures: 0,
  lastFailureElapsedMs: -1,
  lastFailureBootId: null,
  recoveryAvailable: true,
  deviceOwnerName: 'Face ID',
  elapsedMs: 12_345,
  bootId: 'boot-1',
};

beforeEach(() => {
  getState.mockReset();
  verifyPin.mockReset();
});

describe('a state with nothing recorded in it', () => {
  it('is read, not refused', async () => {
    getState.mockResolvedValue(quiet);
    const state = await nativeAppLock.getState();
    expect(state.enabled).toBe(false);
    expect(state.lastFailureAt).toBeNull();
    expect(state.deviceOwnerName).toBe('Face ID');
    expect(state.now).toEqual({ elapsedMs: 12_345, bootId: 'boot-1' });
  });

  it('is read when the optional fields are missing entirely', async () => {
    const { lastFailureBootId: _b, deviceOwnerName: _d, ...older } = quiet;
    getState.mockResolvedValue({ ...older, lastFailureElapsedMs: -1 });
    const state = await nativeAppLock.getState();
    expect(state.lastFailureAt).toBeNull();
    // An edition that does not know the name offers no button rather than a
    // button with nothing written on it.
    expect(state.deviceOwnerName).toBeNull();
  });

  it('treats a name that is not a string as no name at all', async () => {
    getState.mockResolvedValue({ ...quiet, deviceOwnerName: 7 });
    expect((await nativeAppLock.getState()).deviceOwnerName).toBeNull();
  });

  it('carries a recorded failure through with the boot it belongs to', async () => {
    getState.mockResolvedValue({
      ...quiet,
      failures: 3,
      lastFailureElapsedMs: 900,
      lastFailureBootId: 'boot-1',
    });
    const state = await nativeAppLock.getState();
    expect(state.failures).toBe(3);
    expect(state.lastFailureAt).toEqual({ elapsedMs: 900, bootId: 'boot-1' });
  });
});

describe('a state that is genuinely unusable', () => {
  it('is refused, because guessing at it would be guessing at the lock', async () => {
    getState.mockResolvedValue({ ...quiet, bootId: '' });
    await expect(nativeAppLock.getState()).rejects.toThrow(/invalid state/i);

    getState.mockResolvedValue({ ...quiet, enabled: 'yes' });
    await expect(nativeAppLock.getState()).rejects.toThrow(/invalid state/i);
  });
});

describe('a verify result with nothing recorded in it', () => {
  it('is read, not refused', async () => {
    verifyPin.mockResolvedValue({
      ok: false,
      failures: 1,
      lastFailureElapsedMs: 50,
      lastFailureBootId: null,
      elapsedMs: 60,
      bootId: 'boot-1',
    });
    const result = await nativeAppLock.verifyPin('000000');
    expect(result.ok).toBe(false);
    expect(result.failures).toBe(1);
    // No boot to anchor the reading to, so there is no reading.
    expect(result.lastFailureAt).toBeNull();
  });
});
