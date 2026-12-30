/**
 * Where the privacy policy lives, said once.
 *
 * The policy covers the app and the web companion together, so it is published
 * once — at the companion's own domain — rather than twice with two dates on
 * it. The text of record is `docs/PRIVACY-POLICY.md`; the published page is
 * generated from a copy of that file in the companion repository.
 *
 * This is a constant rather than a string typed into each view because two
 * screens link to it and a store listing quotes it. One of them going stale
 * would be invisible: a privacy link that 404s looks exactly like a working
 * one until somebody taps it.
 */
export const PRIVACY_POLICY_URL = 'https://journal.prayersealed.org/privacy';

/** The same address, as a reader should see it written. */
export const PRIVACY_POLICY_LABEL = 'journal.prayersealed.org/privacy';
