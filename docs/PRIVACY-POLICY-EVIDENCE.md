# Evidence behind the privacy policy

**Not part of the published policy.** `PRIVACY-POLICY-DRAFT.md` is written for a
church member and carries no file names. This file is the working record: what
each sentence rests on, and what was deliberately left out.

## Measured on the device

The iPhone claim about protection is not read from Apple's documentation. It
was read from the phone, on 2026-12-30, with a temporary read-only probe that
opened nothing and wrote nothing into the journal's own folder:

| File | Protection class |
| --- | --- |
| `Documents/journeySQLite.db` | `NSFileProtectionCompleteUntilFirstUserAuthentication` |
| `Documents/journeySQLite.db-wal` | does not exist |
| `Documents/journeySQLite.db-shm` | does not exist |

iPhone 12, iOS 18.6.2. The two sidecar files are absent because the database is
not in WAL mode, so there is no second file holding recent writing at a
different protection class — which is the thing worth checking, and the reason
they were asked for by name.

`NSFileProtectionCompleteUntilFirstUserAuthentication` is iOS's default for app
files. In plain terms: encrypted at rest, unreadable until the first unlock
after a boot, readable to the app thereafter even while the screen is locked.
That is exactly what the policy says, in those words.

The probe was removed and the clean build reinstalled and confirmed running.

## Claim by claim

| Claim in the policy | Where it is enforced or verified |
| --- | --- |
| No network | No `server` block in `capacitor.config`, enforced by `scripts/__tests__/native-policy.test.mjs`; the Android manifest strips `INTERNET`, `ACCESS_NETWORK_STATE`, `BIND_JOB_SERVICE` and `DUMP` with `tools:node="remove"`, so libraries cannot reinstate them, and `npm run verify:apk` asserts the packaged permission set; `tests/e2e/scan-notes.spec.ts` asserts nothing in the served bundle reaches a recognition service |
| No analytics, ads or third-party SDK | `docs/RELEASE-STATUS.md`: no GMS, Firebase, analytics or ads SDK in the tree |
| Website makes no third-party requests | `dist/index.html` content policy is `connect-src 'none'` with `default-src 'self'`; no external origin appears in its HTML, JavaScript or CSS (`tests/wording.test.mjs`) |
| App storage is private to the app | `src/storage/` — SQLite on native, Dexie/IndexedDB on web; `src/platform/storage.ts` fails closed rather than falling back |
| Website storage is per-browser | The companion stores in that browser's IndexedDB; its own storage page says a different browser, profile, device or domain has separate storage |
| The app adds no encryption of its own | `src/storage/sqlite.ts` opens the database `no-encryption`, `encrypted: false`. SQLCipher is linked and unused, by the owner's decision |
| Scans use the stricter protection | `ios/App/App/ScanNotesPlugin.swift:295` writes with `.completeFileProtection` |
| Stale scans are swept | `ScanNotesPlugin.cleanupStale`, called once at launch |
| App Lock is Android only | `src/platform/native.ts` hands iOS `webAppLock`, which reports `supported: false`; the Android side is `AppLockPlugin.java` and `AppLockStore.java` |
| Camera only for scanning | `NSCameraUsageDescription` is the only usage description in `Info.plist` |
| Recognition happens on the device | Apple Vision `VNRecognizeTextRequest`; ML Kit's bundled Latin model. No cloud recognition anywhere |
| Reflections and prayers are never shared implicitly | `ShareScope` defaults both to `false`; `tests/e2e/share-entry.spec.ts` — "notes and reflection go, the prayer stays behind" |
| Export is readable without the app | `src/export/archive.ts` — `notes/*.md`, `README.txt`, `MANIFEST.txt`, `data/schema.json` |
| Password-protected files | `src/export/protected-transfer.ts` — PBKDF2-SHA256, 600,000 iterations, AES-256-GCM, through the platform's own cryptography; decrypt only |
| General audience, not directed at under-13s | The owner's decision, 2026-12-30. `docs/PRIVACY-POLICY.md` already said "intended for a general audience"; the app's own screens make no age claim; the web companion makes none |

## Deliberately not claimed

- **Anything about iCloud or Google backups.** Whether the app's storage is
  included depends on the reader's own backup settings, which this app does not
  control and cannot report.
- **Any protection guarantee on Android beyond device encryption and the
  screen lock.** No protection class was read on an Android device.
- **Any guarantee about the website's storage surviving.** Browsers evict
  storage under their own rules.

## On-device recognition and Google

Android recognition uses ML Kit's **bundled** Latin model
(`com.google.mlkit:text-recognition:16.0.1`), which runs on the device. It
cannot report to Google regardless, because the app has no `INTERNET`
permission: the manifest removes it during the merge, so a library that wants
the network does not get it and the operating system refuses the socket.

`docs/RELEASE-STATUS.md` records the removal and its evidence, and carries one
open caveat worth repeating: the removal was verified on an API 35 emulator and
**not** on the physical Android phone, which still ran an older build that
declared `INTERNET`. That re-verification is still owed.

## One policy, not two

`docs/PRIVACY-POLICY.md` is **not published anywhere**. No workflow deploys
`docs/`, the app links to no policy URL, and the Pages workflow publishes
`dist/`. Calling it "the live policy" earlier was wrong: it is a repository
document, like this one.

The plan is one policy, and these two steps when the draft is approved:

1. Replace `docs/PRIVACY-POLICY.md` with the approved text, so only one
   document exists in the repository.
2. Publish it at `journal.prayersealed.org/privacy`, matching
   `app.prayersealed.org/privacy`, and link it from the app's own
   Privacy screen and from the companion's storage page.

Until then the two differ in places — the older file describes App Lock at
length and predates the general-audience decision — which is a second reason
not to leave both standing.

## Android recognition, named exactly

`com.google.mlkit:text-recognition:16.0.1` — the **bundled** Latin model,
about 12.55 MB on arm64. Bundled is the point: the unbundled alternative is
`com.google.android.gms:play-services-mlkit-text-recognition`, which is 78 KB
because it downloads its model on first use **through Google Play services**.

That distinction answers the question properly. A Play-services-backed
recogniser runs in Google's own process, which has its own network access, and
removing `INTERNET` from this app would not constrain it. The bundled model
runs inside this app's process, where no network permission exists. No
`play-services` or Firebase dependency appears anywhere in the Android build.

## Still the owner's to answer

Export-compliance questions, and `ITSAppUsesNonExemptEncryption`, which remains
unset in `Info.plist`.
