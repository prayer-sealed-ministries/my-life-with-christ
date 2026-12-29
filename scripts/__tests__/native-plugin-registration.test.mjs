/**
 * Every native plugin in this repository must be introduced to the bridge.
 *
 * Capacitor discovers plugins that ship as packages. Plugins written in the
 * app target itself are scanned by nothing: the class compiles, the app runs,
 * and the first call fails at runtime with
 * `"<name>" plugin is not implemented on ios`.
 *
 * This is not hypothetical twice over. `JourneyDocumentsPlugin` hit it, and
 * `ViewController.swift` carries a comment explaining the trap. `ScanNotesPlugin`
 * was then added and NOT registered, so the whole Scan Notes feature — capture,
 * choose, recognise, recogniseImage, discard, cleanupStale — never worked on
 * iOS at all. The symptom was indirect and easy to misread: a scanned page came
 * back as a page that could not be read, which looks like a recognition
 * limitation rather than a plugin that was never wired up.
 *
 * A unit test of the plugin would have passed throughout. This is a WIRING
 * test, in the sense `attribution-wiring.test.ts` means it: the question is not
 * "does the class work" but "does anything reach it".
 *
 * Both platforms are checked, because they register separately and either can
 * be forgotten on its own. Android was correct when this was written; that is
 * worth keeping true rather than assuming.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IOS_APP = join(root, 'ios', 'App', 'App');
const ANDROID_SRC = join(
  root,
  'android',
  'app',
  'src',
  'main',
  'java',
  'com',
  'myjourneywithchrist',
  'lifewithchrist',
);

const read = (path) => readFileSync(path, 'utf8');

/** Plugin classes written in the iOS app target. */
function iosPluginClasses() {
  return readdirSync(IOS_APP)
    .filter((name) => name.endsWith('.swift'))
    .map((name) => ({ name, text: read(join(IOS_APP, name)) }))
    .filter((file) => /:\s*CAPPlugin\b/.test(file.text))
    .map((file) => /class\s+(\w+)\s*:\s*CAPPlugin\b/.exec(file.text)?.[1])
    .filter(Boolean);
}

/** Plugin classes written in the Android app target. */
function androidPluginClasses() {
  return readdirSync(ANDROID_SRC)
    .filter((name) => name.endsWith('.java'))
    .map((name) => ({ name, text: read(join(ANDROID_SRC, name)) }))
    .filter((file) => /extends\s+Plugin\b/.test(file.text))
    .map((file) => /class\s+(\w+)\s+extends\s+Plugin\b/.exec(file.text)?.[1])
    .filter(Boolean);
}

describe('native plugins are registered, not merely written', () => {
  it('finds plugin classes on both platforms, so this is not measuring nothing', () => {
    const ios = iosPluginClasses();
    const android = androidPluginClasses();

    /*
      The floor. Every assertion below is "each found class is registered",
      which an empty list satisfies perfectly. If the detection regex ever
      stops matching — a rename, a Swift syntax change, a move to another
      directory — this check must fail loudly rather than pass silently.
    */
    expect(ios.length, 'no iOS plugin classes detected').toBeGreaterThanOrEqual(2);
    expect(android.length, 'no Android plugin classes detected').toBeGreaterThanOrEqual(2);

    // Named sentinels: a count can be satisfied by the wrong files.
    expect(ios).toContain('ScanNotesPlugin');
    expect(ios).toContain('JourneyDocumentsPlugin');
    expect(android).toContain('ScanNotesPlugin');
  });

  it('registers every iOS plugin in capacitorDidLoad', () => {
    const viewController = read(join(IOS_APP, 'ViewController.swift'));

    for (const plugin of iosPluginClasses()) {
      expect(
        viewController,
        `${plugin} is never registered: every call to it will fail at runtime ` +
          `with "plugin is not implemented on ios". Add ` +
          `bridge?.registerPluginInstance(${plugin}()) to capacitorDidLoad().`,
      ).toContain(`registerPluginInstance(${plugin}())`);
    }
  });

  it('registers every Android plugin in MainActivity', () => {
    const mainActivity = read(join(ANDROID_SRC, 'MainActivity.java'));

    for (const plugin of androidPluginClasses()) {
      expect(
        mainActivity,
        `${plugin} is never registered with the Android bridge. ` +
          `Add registerPlugin(${plugin}.class) to MainActivity.`,
      ).toContain(`registerPlugin(${plugin}.class)`);
    }
  });

  it('keeps the two platforms offering the same plugins', () => {
    /*
      Not a style rule. A plugin present on one platform and absent on the
      other is a feature that silently does nothing on half the installs, and
      that is precisely the shape of the defect this file exists for.
    */
    const ios = new Set(iosPluginClasses());
    const android = new Set(androidPluginClasses());
    const shared = [...ios].filter((name) => android.has(name));

    expect(shared, 'no plugin is implemented on both platforms').toContain('ScanNotesPlugin');
  });
});
