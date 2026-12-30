/**
 * About: what this is, and what is true about it.
 *
 * Every factual claim here is one the implementation actually supports — no
 * account exists, nothing is uploaded, there is no analytics code, and the
 * export is a real file the reader keeps. Claims that would need a server, a
 * policy or a promise we cannot keep are absent rather than softened.
 *
 * Attribution reuses the existing `Attribution` component rather than restating
 * it, so there is one description of where the words came from and the wiring
 * test keeps covering it.
 */

import { Attribution } from '../components/Attribution';
import { APP_VERSION } from '../app/version';
import { Link } from '../app/router';
import { FOCUS } from '../components/styles';
import {
  EIN,
  FDACS_HREF,
  FDACS_LABEL,
  FL_DISCLOSURE,
  FL_DISCLOSURE_LABEL,
  FL_DOCUMENT_NO,
  FL_HELPLINE_HREF,
  FL_HELPLINE_LABEL,
  GIVE_LABEL,
  GIVE_URL,
  MINISTRY_NAME,
  MINISTRY_PLACE,
  TAX_DEDUCTIBLE,
  TAX_STATUS,
} from '../lib/ministry';

export default function AboutView() {
  return (
    <div className="space-y-10">
      <header>
        <h1 className="font-serif text-2xl font-semibold tracking-tight">About</h1>
        <p className="mt-1 text-base text-ink-soft">Your walk, remembered.</p>
      </header>

      <section aria-labelledby="what-it-is" className="space-y-3">
        <h2 id="what-it-is" className="font-serif text-lg font-semibold">
          What My Life With Christ is
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          A private, Scripture-centred journal for recording sermons, Scripture notes, prayers and
          reflections over a lifetime.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Over time those entries become <em>My Journey With Christ</em> — a readable record of
          faith that can be kept, printed and passed on. These are your words, your prayers, your
          story.
        </p>
        {/* Said once, quietly, where it explains a design decision rather than
            decorating the page. */}
        <p className="measure text-sm leading-relaxed text-ink-muted">
          The aim is not a place to store notes. It is a record of a life with Christ that can
          outlive the software that created it — which is why the export, not the app, is the thing
          you own.
        </p>
      </section>

      <section aria-labelledby="how-it-treats" className="space-y-3">
        <h2 id="how-it-treats" className="font-serif text-lg font-semibold">
          How it treats your journal
        </h2>
        <ul className="measure space-y-2 text-sm leading-relaxed text-ink-soft">
          <li>No account. There is nothing to sign up for and nothing to sign in to.</li>
          <li>This app uploads nothing. What you write is stored on this device.</li>
            <li>
              On iOS and Android, the operating system may include the app&rsquo;s data in your own
              device or cloud backup if backup is enabled. That is Apple&rsquo;s or Android&rsquo;s
              feature, not an upload by this app. Your App Lock PIN is never part of it.
            </li>
          <li>
            Your writing is saved locally as you type, so an interruption does not erase your
            draft.
          </li>
          <li>No advertising, and no analytics or tracking of any kind.</li>
          <li>It works offline. Scripture, topics and your journal are all on the device.</li>
          <li>
            Your export is a plain zip file you keep. Where you put it is your choice; the app does
            not need it back.
          </li>
        </ul>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Removing the app takes the journal with it. That is why{' '}
          <Link to={{ name: 'data' }} className="underline focus-visible:outline-2">
            exporting
          </Link>{' '}
          matters, and why the export is designed to be readable without this app at all.
        </p>
      </section>

      <section aria-labelledby="ministry" className="space-y-3">
        <h2 id="ministry" className="font-serif text-lg font-semibold">
          Who makes it
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          My Life With Christ is a ministry of {MINISTRY_NAME}, {MINISTRY_PLACE}.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">{TAX_STATUS}</p>
        <p className="measure text-sm leading-relaxed text-ink-muted">
          Florida document no. {FL_DOCUMENT_NO}
        </p>
      </section>

      <section aria-labelledby="support" className="space-y-3">
        <h2 id="support" className="font-serif text-lg font-semibold">
          Support this ministry
        </h2>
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
            className={`inline-flex min-h-11 items-center justify-center rounded-control border border-accent bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover ${FOCUS}`}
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
      </section>

      {/* One description of provenance, shared with the journal page. */}
      <Attribution headingId="about-attribution" />

      <section aria-labelledby="where" className="space-y-2 border-t border-line pt-6">
        <h2 id="where" className="font-serif text-lg font-semibold">
          My Life With Christ
        </h2>
        {/* Text, not a link: the app must not depend on a website, must not
            fetch anything, and cannot vouch for an address while offline. */}
        <p className="text-sm text-ink-soft">mylifewithchrist.com</p>
        <p className="text-sm text-ink-muted">Version {APP_VERSION}</p>
        <p className="text-sm text-ink-muted">
          {MINISTRY_NAME} &middot; EIN {EIN}
        </p>
      </section>
    </div>
  );
}
