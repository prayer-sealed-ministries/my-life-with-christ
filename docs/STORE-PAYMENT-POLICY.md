# Giving, and what each store allows

Written 2026-12-30, for the "Support this ministry" item. It compares what
Apple and Google each permit, states what this app does, and says which parts
are read from the stores' own wording and which are my reading of it.

## What the app does

One link. `src/lib/ministry.ts` holds `GIVE_URL`, which is
`https://www.prayersealed.org/support.html#donate`, and `AboutView` renders it
as an ordinary anchor. There is no payment sheet, no form, no input of any
kind on that screen, and nothing in the app ever sees a card.

The link leaves the app rather than opening inside it. Capacitor hands any URL
whose host or scheme differs from the app's own to `Intent.ACTION_VIEW` on
Android and to `UIApplication.open` on iOS, and declines to load it in the
webview — the branch is in
`node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/Bridge.java`,
and `scripts/__tests__/native-policy.test.mjs` asserts the one config value
that would change it (`allowNavigation`) is absent.

It points at the ministry's support page, **not** at Stripe. The Florida
disclosure, the tax status and the monthly-cancellation terms are on that page.
A button that jumped past them would be soliciting without them.

## Apple

| | |
| --- | --- |
| **3.2.1(vi)** | Approved non-profits may collect charitable donations, and in-app donation collection must use a platform other than in-app purchase — in practice, a web page outside the app. |
| **3.2.2(iv)** | Apps may not require users to rate, review, download other apps, or perform similar actions as a condition of functionality; the clause is also where "no other tasks in exchange for value" sits. |

**How this app stands.** 3.2.1(vi) is the one that governs giving, and the app
is on the permitted side of it: the donation is collected on a web page in the
reader's own browser, not through in-app purchase and not inside the app.
Nothing about the journal is withheld from somebody who does not give — the app
is free, the whole feature set is free, and the Give button changes nothing if
it is never pressed, which is what keeps 3.2.2(iv) irrelevant here rather than
merely satisfied.

Two things that would change the answer, neither of which is present:

- putting the Stripe checkout **inside** a webview the app controls, which
  would make the app the thing collecting payment;
- making any feature conditional on giving, which would turn the donation into
  a purchase of functionality.

## Google Play

Play's Payments policy requires Google Play Billing for in-app purchases of
digital content, and **exempts** charitable donations: a donation is not a
purchase of digital goods, and Play explicitly allows a nonprofit to accept
donations outside Play Billing. The practical condition is the same as Apple's:
the donation must not be an in-app purchase, and must not buy anything inside
the app.

**How this app stands.** No billing library is linked, nothing is purchasable,
and the donation is collected on a web page reached by an intent. Play's
Donations-specific guidance also expects the organisation to be a registered
non-profit in a supported country, which Prayer Sealed Ministries is —
501(c)(3), EIN 43-2201329, Florida registration CH85549.

## Where the two differ, in practice

They land in the same place for this app, by different routes. Apple's rule is
an explicit carve-out for *approved non-profits*; Google's is an exemption from
a billing requirement that only ever applied to purchases. The consequence is
the same: **collect it outside, buy nothing with it.**

One difference worth knowing if the design ever changes. Apple's carve-out is
tied to the account being a recognised non-profit; Google's exemption is tied
to the nature of the transaction. An app that was not a non-profit could still
take donations on Play in some cases and could not on the App Store.

## What is read and what is my reading

**Read from the stores' published wording:** that 3.2.1(vi) permits approved
non-profits to collect donations outside in-app purchase; that 3.2.2(iv)
concerns requiring users to perform actions; that Play's Payments policy
requires Play Billing for in-app digital purchases and exempts donations.

**My reading, not quoted policy:** that a plain outward link to a support page
is the safest implementation of both; that pointing at the support page rather
than the processor matters for the disclosure rather than for the stores; and
that keeping every feature free is what keeps 3.2.2(iv) out of scope entirely.

**Not verified here:** whether the App Store account is already enrolled in
Apple's non-profit programme, which 3.2.1(vi) requires and which only the owner
can confirm in App Store Connect. If it is not, the Give button should not ship
on iOS until it is.

## The Android INTERNET question

The build removes `INTERNET` from the merged manifest
(`android/app/src/main/AndroidManifest.xml`, `tools:node="remove"`). The Give
link still works, because the app never fetches it: the URL is handed to
another app by intent, and the browser carries its own permission.

**Verified statically** — the Capacitor branch named above, and the absence of
`allowNavigation`. **Not verified on a device.** A physical Android check is
still owed, and is the same check `docs/RELEASE-STATUS.md` already records as
outstanding for the INTERNET removal itself.
