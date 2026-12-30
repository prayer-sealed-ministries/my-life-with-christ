/**
 * How to give, and everything the law requires said alongside it.
 *
 * One component, two places: the About page carries it as a section, and the
 * menu's own Support page carries it as the page. It is shared rather than
 * written twice because of what is in it — a charitable solicitation
 * disclosure that has drifted in one of its two copies is worse than one that
 * was never duplicated, and nobody would notice for months.
 *
 * The heading is the caller's, not this component's. On About it is an `h2`
 * among the other sections; on the Support page it is the page's `h1`. A
 * component that owned the heading would force one of those two to skip a
 * level or say the same words twice.
 */

import { FOCUS } from './styles';
import {
  FDACS_HREF,
  FDACS_LABEL,
  FL_DISCLOSURE,
  FL_DISCLOSURE_LABEL,
  FL_HELPLINE_HREF,
  FL_HELPLINE_LABEL,
  GIVE_LABEL,
  GIVE_URL,
  TAX_DEDUCTIBLE,
} from '../lib/ministry';

export function SupportMinistry() {
  return (
    <>
      <p className="measure text-sm leading-relaxed text-ink-soft">
        The app is free and always will be. If you would like to help keep it that way, you
        can give on our website.
      </p>
      {/*
        A link out, never a payment sheet in.

        The app takes no money and has no way to: Apple 3.2.1(vi) permits a
        non-profit to collect charitable donations only outside the app, and
        Google Play's Payments policy exempts a donation only where it is not
        an in-app purchase. One plain anchor satisfies both, and it is the
        same mechanism a link saved with an entry already uses — the webview
        hands an off-origin address to the reader's own browser rather than
        navigating away from the app.

        It points at the support page, not at the payment processor: the
        disclosure below, the tax status and the cancellation terms are on
        that page, and a button that jumped past them would be soliciting
        without them.
      */}
      <p>
        <a
          href={GIVE_URL}
          rel="noreferrer noopener"
          /*
            `max-w-full` and a wrappable label, because this button carries a
            domain name and a flex item refuses to shrink below its content.
            At 320px with the reader's text doubled, the fixed row was 344px
            wide on CI's font and the whole page scrolled sideways — a 1.4.10
            failure, and the sweep found it the day About and Support were
            first swept.
          */
          className={`inline-flex min-h-11 max-w-full flex-wrap items-center justify-center text-balance break-words rounded-control border border-accent bg-accent px-4 py-2 text-center text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover ${FOCUS}`}
        >
          {GIVE_LABEL}
        </a>
      </p>
      <p className="measure text-xs leading-relaxed text-ink-muted">
        Giving happens on prayersealed.org, in your own browser. The app takes no payment and
        never sees your card. {TAX_DEDUCTIBLE}
      </p>

      {/*
        The Florida notice, word for word.

        Copied from prayersealed.org/support.html, capitals and all. It is
        not reworded, not shortened for a narrow screen, and not split
        differently: a solicitation disclosure that has been improved no
        longer says what the statute requires. The helpline sits beneath the
        sentence rather than inside it, as it does on the website.
      */}
      <div className="measure space-y-1 border-t border-line pt-4">
        <p className="text-xs font-semibold text-ink-soft">{FL_DISCLOSURE_LABEL}</p>
        <p className="text-xs leading-relaxed text-ink-muted">{FL_DISCLOSURE}</p>
        <p className="text-xs text-ink-muted">
          <a href={FL_HELPLINE_HREF} className={`underline ${FOCUS}`}>
            {FL_HELPLINE_LABEL}
          </a>
          <span aria-hidden="true"> &middot; </span>
          <a href={FDACS_HREF} rel="noreferrer noopener" className={`underline ${FOCUS}`}>
            {FDACS_LABEL}
          </a>
        </p>
      </div>
    </>
  );
}
