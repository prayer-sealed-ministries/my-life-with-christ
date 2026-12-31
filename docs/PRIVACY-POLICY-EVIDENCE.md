# Evidence behind the privacy policy

**Not part of the published policy.** `PRIVACY-POLICY.md` is written for a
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
| App Lock is on both native editions, and on neither web one | `src/platform/native.ts` hands Android and iOS `nativeAppLock` and everything else `webAppLock`, which reports `supported: false`. Android: `AppLockPlugin.java`, `AppLockStore.java`. iPhone: `AppLockPlugin.swift`, `AppLockStore.swift` |
| The PIN is never stored, only a check value | `AppLockStore.swift` stores a random salt and HMAC-SHA256(key, salt ‖ pin) in the Keychain as `WhenUnlockedThisDeviceOnly`; `AppLockStore.java` does the same under a non-exportable Keystore key. Neither can produce a PIN |
| No number of wrong guesses erases anything | Nothing in either plugin deletes an entry. `verifyPin` records a failure and the wait is decided by `src/app/lock-policy.ts`; the only destructive method is `disable`, which clears the lock and not the journal |
| A forgotten PIN has a way back | `authenticateDeviceCredential` grants a single, 60-second right to set a new PIN, and only after the device's own owner check. On iPhone `setPin` refuses to switch App Lock on at all when the phone has no passcode, so the way back always exists |
| The journal is kept out of the app switcher | `setRecentsPrivacy` — on iPhone an opaque cover added on `willResignActive` (`RecentsPrivacy` in `AppLockPlugin.swift`), on Android `setRecentsScreenshotEnabled(false)` or `FLAG_SECURE` |
| App Lock needs a passcode or screen lock, on both phones | `setPin` refuses in `AppLockPlugin.swift` and, since 2026-12-31, in `AppLockPlugin.java`; the settings button is disabled too. Walked on an Android 15 emulator: refused with no screen lock, on with one, screen lock removed and added back, PIN reset through the phone's own prompt, entry intact |
| The Android check value is in private storage, not in the Keystore | `AppLockStore.java` keeps the salt and verifier in the `app_lock` preferences file and only the HMAC key in the Keystore. Corrected 2026-12-31: the policy had said the value itself was in the Keystore |
| The check value is in no backup | iPhone: `WhenUnlockedThisDeviceOnly`. Android: `app_lock.xml` is excluded in `backup_rules.xml` and in both halves of `data_extraction_rules.xml` |
| A deleted entry waits 30 days on the device | `RECENTLY_DELETED_DAYS`, `sweptByNow` and `withDeletedAt` in `src/storage/semantics.ts`; the website's `dist/deleted.js` keeps the same rules |
| It is removed when next opened, never while closed | `sweepRecentlyDeleted`, called a few seconds after the journal opens; `tests/e2e/journal-delete.spec.ts` |
| Exports leave deleted entries out unless asked | `includeRecentlyDeleted`, off by default; `src/export/recently-deleted-archive.test.ts` looks for a deleted entry's words in every file of an archive |
| What is sent cannot be taken back | Sharing hands a file or text to the system's share sheet. There is nothing to withdraw; see `docs/ADR-SHARING.md` |
| The iPhone app is not released | The owner's statement, 2026-12-31. Remove the line when it is |
| Camera only for scanning | `NSCameraUsageDescription` is the only usage description in `Info.plist` |
| Recognition happens on the device | Apple Vision `VNRecognizeTextRequest`; ML Kit's bundled Latin model. No cloud recognition anywhere |
| Reflections, prayers and provided notes are never shared implicitly | `ShareScope` defaults all three to `false`, and the website's `tests/share.test.mjs` runs that file beside its own; `tests/e2e/share-entry.spec.ts` — "notes and reflection go, the prayer stays behind" |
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

Approved by the owner on 2026-12-29 and published. What happened:

1. `docs/PRIVACY-POLICY-DRAFT.md` was deleted and its approved text became
   `docs/PRIVACY-POLICY.md`, so only one document exists in the repository.
2. It is served at `journal.prayersealed.org/privacy`, from the companion
   repository's `dist/`, and linked from the companion's storage page and from
   the app's own Privacy screen.

`docs/` is still deployed by nothing. The companion repository holds a copy of
this text as its own build input and generates the page from it, so the page
and that copy cannot drift — a test fails if they do. Keeping the two
repositories' copies identical is a manual step, so the companion records the
SHA-256 of the file it was copied from.

### What the approved text says that the draft did not

Nine corrections the owner asked for, each because the draft claimed more than
the code does:

| Correction | Why it was needed |
| --- | --- |
| "unless you export it, share it, or your phone's own backup includes it" | The short version promised more than the backup section admits |
| "**None of your writing.**" rather than "**Nothing.**" | An email to support is something we hold |
| "If you email us, we receive your address and message" | Said plainly rather than left out |
| "deletes that writing from the phone. A copy may remain in a phone backup or in files you exported" | Deleting the app reaches neither |
| "If your iPhone has a passcode" | `NSFileProtectionCompleteUntilFirstUserAuthentication` protects nothing without one |
| Apple's text recognition named on iPhone, the bundled Google tool on Android | "the software already built into your phone" is not true of Android |
| The backup moved into the numbered list, as the third way writing can leave | It was a paragraph under a list that said "Two things can" |
| "The app cannot put a password on that file. The website can" | The app has no `subtle.encrypt` at all; the website's `core.js` has one, and the app can only decrypt |
| "hosted by GitHub, on GitHub Pages" | `curl -sI https://journal.prayersealed.org/` returns `server: GitHub.com` |

The last two were the ones that needed checking rather than reading. Both were
checked before the text was changed.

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
