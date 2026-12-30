# Privacy Policy — My Life With Christ

> **DRAFT. NOT PUBLISHED, NOT APPROVED.**
> One policy for both the App Store and Google Play. Every statement is drawn
> from the code; the evidence is listed at the end. Replace the date on the day
> it is published.

- **Publisher:** Prayer Sealed Ministries, Inc.
- **Contact:** support@prayersealed.org
- **Applies to:** My Life With Christ for iPhone and for Android
- **Last updated:** [DATE ON PUBLICATION]

---

## The short version

My Life With Christ has no server, no account and no network connection. What
you write stays on your device until you choose to export or share it. We
cannot read your journal, because it never reaches us.

## What we collect

**Nothing.** Prayer Sealed Ministries receives no data from this app — not your
entries, not your reflections or prayers, not your Scripture choices, not usage
statistics, and not crash reports.

There is no analytics, no advertising, no tracking of any kind, and no
third-party service that reports anywhere.

## What the app stores, and where

Everything the app keeps is stored on your own device:

| What | Where |
| --- | --- |
| Your entries: notes, reflections, prayers, Scripture references | The app's own database, inside its private storage |
| Church handouts you import, and pages you scan | The same private storage |
| Your theme choice and whether you have seen the first-visit notice | Ordinary device preference storage |

This storage is inside the app's sandbox, which the operating system keeps
separate from other apps. **It is not a backup.** If you delete the app, your
journal is deleted with it. The app reminds you to export.

## Encryption, said plainly

**The app does not add its own encryption to your journal database.** It is
stored unencrypted inside the app's private storage and relies on the
protection your phone already provides.

What that protection covers, stated only as far as we have verified it:

- Your device's own disk encryption applies to everything on it, including this
  app's storage, and is tied to your passcode.
- The operating system keeps each app's storage private from other apps.
- **Scanned pages** awaiting recognition are written with iOS's strongest file
  protection, so they cannot be read while the device is locked. They are
  deleted when the scan is discarded, and any left behind by an interrupted
  scan are swept at the next launch.
- For the journal database itself the app sets **no additional protection
  class**, so the operating system's default applies. We have not characterised
  that default here, because we have not verified its behaviour on every
  supported version.

Someone who can unlock your phone can read your journal. If that matters to
you, your device passcode is what stands in the way.

**App Lock is available on Android only.** There is no App Lock on iPhone. We
would rather say so than let the absence be discovered.

Where the app opens a password-protected transfer file, it uses standard
cryptography provided by your operating system (PBKDF2-SHA256 and AES-256-GCM).
There is no password recovery, and this has not had an independent security
review.

## The camera

The app asks for the camera **only** when you choose to scan notes. A scanned
page is read on your device by the operating system's own text recognition —
Apple Vision on iPhone, Google ML Kit on Android — and the recognised text goes
into your draft. No image and no recognised text is uploaded anywhere.

## Sharing, and what leaves your device

Nothing leaves your device unless you make it leave. Two things can:

1. **Export.** You choose to write an archive — your journal as plain text and
   readable files — to wherever you send it. It is yours; we never see it.
2. **Sharing one entry.** You can share a single entry through your device's
   own share sheet. Reflections and prayers are **never** included unless you
   explicitly choose them for that share, each time.

Once you hand a file or a share to another app or person, this policy no longer
governs it — theirs does.

## Children

This app is intended for adults, 18 and over.

## Your rights and your control

Because we hold nothing about you, there is nothing for us to show you, correct
or delete. You hold it all:

- **See it:** it is on your device, in the app.
- **Take it:** export at any time, in a format readable without this app.
- **Delete it:** delete an entry in the app, or delete the app to remove
  everything it stored.

If you ask us to delete your data, we will tell you honestly that we have none.

## Changes

If this policy changes, the date above changes with it. Material changes will
be described in the release notes.

## Contact

support@prayersealed.org — Prayer Sealed Ministries, Inc.

---

## Evidence for each claim

Not for publication. Every row was checked in the code before the sentence
above was written.

| Claim | Where it is enforced or verified |
| --- | --- |
| No network | No `server` block in `capacitor.config`, enforced by `scripts/__tests__/native-policy.test.mjs`; the packaged Android artefact declares three permissions and `INTERNET` is not among them (`npm run verify:apk`); `tests/e2e/scan-notes.spec.ts` asserts nothing in the served bundle reaches a recognition service |
| No analytics, ads or third-party SDK | `docs/RELEASE-STATUS.md` records no GMS, Firebase, analytics or ads SDK in the tree |
| Storage on device only | `src/storage/` — Dexie/IndexedDB on web, SQLite on native; `src/platform/storage.ts` fails closed rather than falling back |
| Preferences in ordinary storage | `journey:theme`, `journey:welcomed` in `localStorage`, documented as disposable |
| **Database not encrypted by the app** | `src/storage/sqlite.ts` opens `mode: 'no-encryption'`, `encrypted: false`, with the reasoning recorded there. SQLCipher is linked but unused. |
| **No protection class on the database** | No `.entitlements` file exists in `ios/`, and `@capacitor-community/sqlite` sets no `FileProtection` — so the OS default applies, uncharacterised here on purpose |
| **Scans use complete file protection** | `ios/App/App/ScanNotesPlugin.swift:295` writes with `.completeFileProtection` |
| Stale scans swept | `ScanNotesPlugin.cleanupStale`, called once at launch |
| **App Lock is Android only** | `src/platform/native.ts` hands iOS `webAppLock`, which reports `supported: false`; the Android plugin is `AppLockPlugin.java` + `AppLockStore.java` |
| Camera only for scanning | `NSCameraUsageDescription` is the only usage description in `Info.plist` |
| Recognition on device | Apple Vision `VNRecognizeTextRequest`; ML Kit bundled Latin model. No cloud OCR anywhere |
| Reflections/prayers never shared implicitly | `ShareScope` defaults them to `false`; `tests/e2e/share-entry.spec.ts` — "notes and reflection go, the prayer stays behind" |
| Export readable without the app | `src/export/archive.ts` — `notes/*.md`, `README.txt`, `MANIFEST.txt`, `data/schema.json` |
| Protected transfer crypto | `src/export/protected-transfer.ts` — PBKDF2-SHA256, 600,000 iterations, AES-256-GCM, via WebCrypto; **decrypt only** |
| 18+ | `docs/RELEASE-STATUS.md` and the app's existing policy copy |

### Deliberately not claimed

- Any specific behaviour of the operating system's **default** file-protection
  class for the journal database. It was not verified across supported
  versions, so it is not described.
- Anything about iCloud or Google backups. Whether the app's storage is
  included depends on the reader's own backup settings, which this app does not
  control and cannot report.
