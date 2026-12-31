# App Store Connect — the app record, field by field

**Nothing has been submitted.** This is the sheet to fill the *New App* form
from, written on 2026-12-31 against the build archived that day
(`1.0 (1)`, commit `762e6da`). Every URL in it was requested and answered on
that date; the status is recorded beside it.

---

## The seven fields the form asks for first

| Field | Exact value | Checked |
| --- | --- | --- |
| **Platforms** | iOS | — |
| **Name** | `My Life With Christ` | 19 of the 30 characters allowed |
| **Primary Language** | `English (U.S.)` | matches `CFBundleDevelopmentRegion = en` in the shipped `Info.plist` |
| **Bundle ID** | `com.myjourneywithchrist.lifewithchrist` | registered as an explicit App ID on 2026-12-31 — `GUDTGY6M29.com.myjourneywithchrist.lifewithchrist`, read out of the exported build's own provisioning profile |
| **SKU** | `MLWC-IOS-001` | free text, never shown to anyone, and **cannot be changed after the record is created** |
| **User Access** | `Full Access` | the default; only matters for teams with several people |

## App Information

| Field | Exact value | Checked |
| --- | --- | --- |
| **Subtitle** (optional) | `Your walk, remembered.` | 22 of 30 characters; the app's own line, already on the website footer |
| **Primary Category** | `Lifestyle` | **the owner's decision, 2026-12-31** |
| **Secondary Category** | `Reference` | the owner's decision, 2026-12-31 |
| **Privacy Policy URL** | `https://journal.prayersealed.org/privacy` | **HTTP 200** on 2026-12-31. `…/privacy.html` also answers 200; either works, the short one is the one the app itself links to (`src/lib/privacy-policy.ts`) |
| **Support URL** | `https://www.prayersealed.org/about.html#contact` | **HTTP 200** on 2026-12-31; the `id="contact"` anchor is present and the page gives `support@prayersealed.org` in plain text |
| **Marketing URL** (optional) | `https://journal.prayersealed.org/` | HTTP 200 |
| **Copyright** | `2026 Prayer Sealed Ministries, Inc.` | the form wants year then holder, no `©` |
| **Content Rights** | **Yes**, the app contains third-party content | the King James Version text and the Berean Standard Bible section headings, both public domain, both attributed in the app and written into every export (`src/lib/attribution.ts`) |
| **Price** | `Free` | no in-app purchase of any kind; giving happens on the ministry's own site, in the reader's own browser |

### The category, settled

**Lifestyle primary, Reference second** — decided by the owner on 2026-12-31.
The product is a personal journal first and the Scripture is what it is
written against. Reference-primary was the alternative, and was not taken.
Apple has no religion category.

### Support URL — settled, with one thing in flight

`https://www.prayersealed.org/about.html#contact` is the Support URL, decided
by the owner on 2026-12-31. It answers 200 and gives `support@prayersealed.org`
in plain text, so a reviewer following it finds a way to get help.

`apps.html` already carries a My Life With Christ section — an earlier note
here said it did not, which was wrong: the search that produced that claim was
case-sensitive and the page spells the name "My Life with Christ". A separate
draft pull request on the `prayersealed.org` repository corrects the spelling
and says plainly that the iPhone app is coming soon. Either page would serve
as the Support URL; the decision above stands until the owner changes it.

---

## App Privacy — draft answers

The whole section rests on one fact, and it is checked in CI rather than
remembered: **the app makes no network calls at all.** Rule 6 of
`CLAUDE.md`, enforced on the built artefact; the Android build ships without
even the `INTERNET` permission, proved on an emulator.

| Question | Draft answer |
| --- | --- |
| Do you or your third-party partners collect data from this app? | **No** |

That single answer closes the questionnaire. For the record, the reasons it is
true:

| What a reader writes | Where it goes |
| --- | --- |
| Entries, drafts, reflections, prayers | SQLite inside the app's own sandbox (`Documents/journeySQLite.db`) |
| The theme and the first-visit flag | `localStorage` on the device |
| Exports and shares | A file the reader chooses to create and hand on. A user-initiated export is not collection: nothing leaves the device unless the reader sends it |
| Analytics, crash reporting, advertising identifiers | **None present.** No SDK of any kind: the only frameworks in the build are Capacitor, Cordova and SQLCipher |

- **Advertising Identifier (IDFA): No.**
- **Tracking: No.** The shipped `PrivacyInfo.xcprivacy` declares
  `NSPrivacyTracking = false`, no tracking domains, no collected data types.

---

## Age Rating — draft answers

Drafted in full, descriptor by descriptor, in
[`STORE-AGE-ANSWERS-DRAFT.md`](STORE-AGE-ANSWERS-DRAFT.md). The short form:

| Section | Answer |
| --- | --- |
| In-App Controls — Parental Controls, Age Assurance | No |
| Capabilities — web access, user-generated content, social, messaging, shared location, advertising | **All No** |
| Alcohol, Tobacco, or Drug Use or References | **Infrequent** — the addiction topic, and Scripture's references to drunkenness |
| Mature or Suggestive Themes | **Infrequent** — Scripture addresses adultery and desire |
| Sexual Content or Nudity | **Infrequent** — the Song of Solomon and similar passages. No images anywhere in the app |
| Realistic Violence | **Infrequent** — the Bible text describes violence. Nothing is depicted |
| Health or Wellness Topics | **Yes** — depression, grief and addiction are topics to write about |
| Everything else — profanity, horror, dating, medical advice, weapons, gambling, contests, loot boxes | No |
| Kids Category | **No.** Do not enrol |

**Expected tier: 13+**, which is what those answers add up to rather than a
number chosen to be safe. The current scheme is 4+ / 9+ / 13+ / 16+ / 18+;
12+ and 17+ no longer exist.

> Apple does not publish the questionnaire as a list of sentences. The
> descriptors above are published and are what the form is built from, but the
> literal questions and option labels exist only inside App Store Connect.
> **Check each answer against the live form before submitting.**

---

## Also required before a build can be reviewed

| Item | State on 2026-12-31 |
| --- | --- |
| Export compliance | Questions unanswered, and `ITSAppUsesNonExemptEncryption` is **not** in the `Info.plist`. The facts are gathered in [`EXPORT-COMPLIANCE-FACTS.md`](EXPORT-COMPLIANCE-FACTS.md); the answers are the owner's |
| App Store availability | **United States only** — the owner's decision, 2026-12-31. It settles the United Kingdom question the KJV raises (perpetual Crown copyright there; see `src/data/kjv/SOURCE.md`) by not distributing there at all, and it is also the answer Apple's export-compliance questions turn on: distribution outside the U.S. and Canada is what brings U.S. export law in. Set it on the App Store Availability page before the first submission |
| Screenshots | Not made. 6.9" and 6.5" iPhone sets are required |
| Description, keywords, promotional text | Not written |
| App Review contact and notes | Not written. Worth saying plainly that the app works with no network and no account, so a reviewer does not look for a login |
