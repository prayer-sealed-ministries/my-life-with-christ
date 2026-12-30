/**
 * The ministry behind the app, as facts rather than prose.
 *
 * In one module because several of these are legally load-bearing and must
 * read identically wherever they appear — the About screen, the footer, a
 * store listing, and the companion website, which is where they were copied
 * from on 2026-12-30.
 *
 * Copied, not composed. `FL_DISCLOSURE` is the statutory Florida notice word
 * for word as it stands on prayersealed.org/support.html, including its
 * capitalisation. Nothing here may be reworded, shortened for a narrow screen,
 * or "tidied" — a solicitation disclosure that has been improved is a
 * disclosure that no longer says what the statute requires.
 */

export const MINISTRY_NAME = 'Prayer Sealed Ministries, Inc.';
export const MINISTRY_PLACE = 'Tallahassee, Florida';

/** Federal status, as the ministry states it. */
export const EIN = '43-2201329';
export const TAX_STATUS = `${MINISTRY_NAME} is a 501(c)(3) public charity, EIN ${EIN}.`;
export const TAX_DEDUCTIBLE = 'Contributions are tax deductible to the extent allowed by law.';

/** Florida corporate filing. */
export const FL_DOCUMENT_NO = 'N26000013210';

/** Florida charitable-solicitation registration. */
export const FL_REGISTRATION = 'CH85549';
export const FL_DISCLOSURE_LABEL = `Florida charitable solicitation disclosure · ${FL_REGISTRATION}`;

/**
 * The notice itself. Verbatim, capitals included.
 *
 * On the website the toll-free number sits on its own line beneath this, as a
 * link, and is not part of the sentence. That arrangement is reproduced rather
 * than collapsed, so the sentence stays exactly the sentence.
 */
export const FL_DISCLOSURE =
  'A COPY OF THE OFFICIAL REGISTRATION AND FINANCIAL INFORMATION MAY BE OBTAINED FROM THE ' +
  'DIVISION OF CONSUMER SERVICES BY CALLING TOLL-FREE WITHIN THE STATE. REGISTRATION DOES NOT ' +
  'IMPLY ENDORSEMENT, APPROVAL, OR RECOMMENDATION BY THE STATE.';

export const FL_HELPLINE_LABEL = '1-800-HELP-FLA (435-7352)';
export const FL_HELPLINE_HREF = 'tel:+18004357352';
export const FDACS_LABEL = 'FDACS.gov';
export const FDACS_HREF = 'https://www.fdacs.gov/';

/**
 * Where giving happens: the ministry's own page, in the reader's browser.
 *
 * Never a payment sheet inside the app, and never a Stripe URL reached
 * directly from it. Both stores draw the same line in different words — Apple
 * 3.2.1(vi) permits a non-profit to collect charitable donations only outside
 * the app, and Google Play's Payments policy exempts a donation only when it
 * is not an in-app purchase — and the way to stay on the right side of both is
 * for the app to hand the reader to a web page and stop.
 *
 * The support page rather than the Stripe link on purpose: the disclosure, the
 * tax status and the cancellation terms live on that page, and a button that
 * jumped past them would be soliciting without them.
 */
export const GIVE_URL = 'https://www.prayersealed.org/support.html#donate';
export const GIVE_LABEL = 'Give at prayersealed.org';
