/**
 * Help: what this app actually does, in the order someone meets it.
 *
 * Only features that exist are described. In particular the backup section says
 * what an export IS and how to bring one back, without claiming anything about
 * how thoroughly restore has been tested on every platform — that is a fact
 * about our QA, not about the product, and stating it would be both irrelevant
 * and, today, untrue.
 */

import { Link } from '../app/router';
import { PRIVACY_POLICY_LABEL, PRIVACY_POLICY_URL } from '../lib/privacy-policy';
import { RECENTLY_DELETED_DAYS } from '../storage/semantics';

export default function HelpView() {
  return (
    <div className="space-y-10">
      <header>
        <h1 className="font-serif text-2xl font-semibold tracking-tight">Help</h1>
        <p className="measure mt-2 text-sm leading-relaxed text-ink-soft">
          Short answers to what this app does and how to keep what you write.
        </p>
      </header>

      <section aria-labelledby="getting-started" className="space-y-2">
        <h2 id="getting-started" className="font-serif text-lg font-semibold">
          Getting started
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Start writing before you do anything else. <strong>New entry</strong> — on the home
          page, in My Journal, or the Write tab — asks one question, sermon notes, a reflection or
          a prayer, and then opens an empty entry with today&rsquo;s date. You can add the
          passage, the speaker and everything else afterwards, or never. Nothing else needs
          setting up.
        </p>
      </section>

      <section aria-labelledby="reading" className="space-y-2">
        <h2 id="reading" className="font-serif text-lg font-semibold">
          Reading Scripture
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <Link to={{ name: 'browse' }} className="underline focus-visible:outline-2">
            Bible
          </Link>{' '}
          lists all 66 books. Open a book to read it in passages, and any passage has an{' '}
          <strong>Add entry</strong> action so you can write against exactly what you were
          reading. Every verse is reachable, including the stretches no passage title covers.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <Link to={{ name: 'topics' }} className="underline focus-visible:outline-2">
            Topics
          </Link>{' '}
          approaches it from the other side: fear, forgiveness, grief and others, each gathering
          passages with a line on why they belong there.
        </p>
      </section>

      <section aria-labelledby="writing" className="space-y-2">
        <h2 id="writing" className="font-serif text-lg font-semibold">
          Writing an entry
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          An entry needs nothing but the notes. Kind, title, date, place, speaker, series, tags and
          links are all optional and can be filled in later.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <strong>Add passage</strong> and <strong>Add topic</strong> sit above the writing box.
          Each opens a picker and closes again when you are done, and what you attach shows as a
          small tag you can remove. A passage can be found by name or by reference —
          &ldquo;sermon on the mount&rdquo;, or &ldquo;John 4&rdquo; — or by choosing the book and
          then the passage or the verse.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          On a prayer or a reflection the sheet is the box and a few facts.
          <strong> Add more</strong> brings the rest — place, tags, links, and the other writing
          boxes — onto the page underneath it. A field with something in it always shows, whatever
          the kind says, and nothing you have typed is lost by switching between them.
        </p>
        {/* Deliberately not a set of platform instructions, which would be
            wrong on half the devices and stale on the rest. Android is named
            for the widget, and only there, because it is the one place the
            widget exists — and a sentence that quietly implied otherwise would
            send somebody looking for it on a phone that has not got it. */}
        <p className="measure text-sm leading-relaxed text-ink-soft">
          On supported devices, the <strong>Sermon note</strong> shortcut on the app icon starts
          writing straight away. On Android, the <strong>Sermon note</strong> widget does the same
          from your Home screen. You can also share a sermon document to My Life With Christ from
          another app and review it here first — nothing is added to your journal until you
          confirm it. From a saved entry, <strong>Share this entry</strong> sends that one page to
          somebody, without sharing your whole journal.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Your writing is saved locally as you type, so an interruption does not erase your
          draft. If the phone locks, a call comes in, or the app closes before you press
          <strong>Save</strong>, your words are still here when you come back — look for the
          card marked <strong>Draft</strong> on the home page, or the <strong>Drafts</strong>
          tab in My Journal.
        </p>
        {/*
          Three words that sound alike and mean different things. Worth ten
          seconds of anyone's time, because getting them confused is how a
          person ends up believing their journal is backed up when it is not.
        */}
        <ul className="measure list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-soft">
          <li>
            A <strong>draft</strong> is writing in progress, kept on this device. It is not in
            your journal yet.
          </li>
          <li>
            <strong>Save</strong> puts an entry into your journal, where it joins your timeline,
            your search, and the book.
          </li>
          <li>
            An <strong>export</strong> is your backup: a file you keep somewhere that is not this
            device. Neither drafts nor saved entries are backed up until you make one.
          </li>
        </ul>
      </section>

      {/*
        The one distinction worth explaining carefully, in the words the editor
        itself uses: "What was taught" and "What it meant to me". They are
        separate fields in the entry, separate sections in the exported book, and
        a reflection is never shared implicitly with notes.
      */}
      <section aria-labelledby="notes-reflection" className="space-y-2">
        <h2 id="notes-reflection" className="font-serif text-lg font-semibold">
          Notes and Reflection are different
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <strong>Notes</strong> is what was taught — the sermon, the passage, what was actually
          said. <strong>Reflection</strong> is what it meant to you: what you saw, what you were
          convicted of, what you want to remember.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          They are kept apart everywhere and never merged. Years later that separation is what lets
          you read what you heard and what it did in you as two different things.
        </p>
      </section>

      <section aria-labelledby="sermon-notes-import" className="space-y-2">
        <h2 id="sermon-notes-import" className="font-serif text-lg font-semibold">
          Importing sermon notes
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          If your church hands out notes, you can bring the file straight into an entry:{' '}
          <strong>Import notes</strong>, on a new entry. A <strong>.txt</strong>,{' '}
          <strong>.md</strong>, <strong>.json</strong> sermon-notes file, or a{' '}
          <strong>.pdf</strong> that contains real text. You see what was read before anything is
          added, and nothing is saved until you save the entry.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          What comes in is kept as <strong>Provided notes</strong> — its own section, under the
          name of whoever gave it to you. It never goes into your Notes. Your Notes, Reflection
          and Prayer start blank after an import, exactly as they would on any new entry, because
          those three are yours and a handout is not.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Two things this does not do yet. A <strong>scanned</strong> PDF — a photograph of a page,
          with no text inside it — cannot be read, and the app will say so rather than import an
          empty sermon; there is no text recognition in this version. And the{' '}
          <strong>original file is not kept</strong>: the app stores the text it read, the file's
          name and a checksum of it, so your export and your book carry the words — but the PDF
          itself stays your own file, wherever you keep it.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          All of it happens on this device. Nothing is uploaded and nothing is sent anywhere to be
          converted.
        </p>
      </section>

      <section aria-labelledby="prayer" className="space-y-2">
        <h2 id="prayer" className="font-serif text-lg font-semibold">
          Prayer
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          An entry can carry a prayer of its own, under <strong>Details</strong>. It is kept
          separate from both the notes and the reflection.
        </p>
      </section>

      <section aria-labelledby="journal" className="space-y-2">
        <h2 id="journal" className="font-serif text-lg font-semibold">
          My Journal
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <Link to={{ name: 'timeline' }} className="underline focus-visible:outline-2">
            My Journal
          </Link>{' '}
          is everything you have written, newest first, grouped by year and month. The buttons
          along the top narrow it to one kind of writing and say how many there are; slide them
          sideways to reach the rest. Below them, search and sort share a row.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          The search box looks through your own words and any notes your church provided. For
          Scripture references and topics, use <strong>Search</strong>, which is its own place.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          The <strong>&#x22ef;</strong> button beside them holds what you need less often.
          <strong> Select entries</strong> is there: it turns the list into checkboxes so several
          can be deleted at once, with a confirm step and an undo afterwards.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          A deleted entry waits in{' '}
          <Link to={{ name: 'recentlyDeleted' }} className="underline focus-visible:outline-2">
            Recently deleted
          </Link>{' '}
          for {RECENTLY_DELETED_DAYS} days, where you can put it back or delete it for good. Nothing
          is removed while the app is closed: an entry whose time is up goes the next time you open
          it. Exports leave deleted entries out and say how many, unless you tick{' '}
          <strong>Include recently deleted</strong>.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Some things take years to finish. At the foot of a saved entry,{' '}
          <strong>Continue this story</strong> starts a new entry that links back to it, and the
          earlier one shows what came after.
        </p>
      </section>

      <section aria-labelledby="searching" className="space-y-2">
        <h2 id="searching" className="font-serif text-lg font-semibold">
          Search
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <Link to={{ name: 'search', query: '' }} className="underline focus-visible:outline-2">
            Search
          </Link>{' '}
          looks through everything you have written — notes, reflections, prayers, titles, tags,
          the speaker, church and series — as well as the passages an entry is attached to, and any
          sermon notes your church provided. It searches on this device; nothing you type is sent
          anywhere.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          You only need to remember part of it. A few words in any order will do, a name, a series,
          or a passage — &ldquo;John 15&rdquo; and &ldquo;Jn 15&rdquo; both find the Sundays you
          attached to it, even where you never wrote the reference down. Small misspellings are
          forgiven.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Each result says where the words were found. If a match came from sermon notes your
          church handed out rather than from your own writing, it says{' '}
          <strong>Provided notes</strong>, so the two are never confused.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <strong>Advanced search</strong> can narrow results to one or more kinds of journal
          entry — a prayer, a sermon, a reflection. Leave it closed and everything is searched.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <strong>My history with a passage</strong> gathers the saved moments in your journal
          attached to one place in Scripture, oldest first. You can open it from a passage, or
          from a reference you have searched for.
        </p>
      </section>

      <section aria-labelledby="backing-up" className="space-y-2">
        <h2 id="backing-up" className="font-serif text-lg font-semibold">
          Backing up your journal
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          The copy on this device is not a backup. Removing the app, clearing its data, or
            losing the device takes the journal with it. On iOS and Android, the operating system
            may include the app&rsquo;s data in your own device or cloud backup when backup is enabled
            — that is Apple&rsquo;s or Android&rsquo;s feature, not something this app arranges, and not
            something to rely on. An export is the copy you control.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          <Link to={{ name: 'data' }} className="underline focus-visible:outline-2">
            Backup &amp; Export
          </Link>{' '}
          exports everything as a single zip file that belongs to you. It holds your entries as
          plain Markdown, a readable{' '}
          <em>My Journey With Christ</em> book as one self-contained HTML file, a spreadsheet-ready
          CSV, and a manifest listing every file with its checksum so damage is detectable rather
          than silent. It is built to be readable by someone with a text editor and no app at all.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Keep an exported copy somewhere other than this device.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          If a month goes by without an export, your journal page says so. You can change how long
          it waits in{' '}
          <Link to={{ name: 'settings' }} className="underline focus-visible:outline-2">
            Settings
          </Link>
          . The reminder does not make a copy of anything — exporting is what does that.
        </p>
      </section>

      <section aria-labelledby="restoring" className="space-y-2">
        <h2 id="restoring" className="font-serif text-lg font-semibold">
          Restoring a journal
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          On the same page, choose an export and you are shown exactly what it would do — how many
          entries are new, updated or unchanged — before anything is written. You then choose
          whether to merge it with what is here or replace what is here entirely.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Nothing is written until you press the button that says so, and a file that is damaged or
          is not a journal export is refused without touching what you already have.
        </p>
      </section>

      <section aria-labelledby="the-book" className="space-y-2">
        <h2 id="the-book" className="font-serif text-lg font-semibold">
          My Journey With Christ
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          Every export contains your entries laid out as a book, in one HTML file that needs no
          app, no network and no account to read. You can open it in any web browser and print it.
          It is the thing meant to outlast this software.
        </p>
      </section>

      <section aria-labelledby="privacy-offline" className="space-y-2">
        <h2 id="privacy-offline" className="font-serif text-lg font-semibold">
          Privacy and working offline
        </h2>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          There is no account, and this app uploads nothing. The installed Android and iOS apps
          bundle their code and Scripture, so reading and writing work without a network. The
          hosted browser edition keeps journal data locally but is not an installable offline app;
          pages that have not already loaded may need a connection.
          </p>
          <p className="measure text-sm leading-relaxed text-ink-soft">
            One thing the app does not control: on iOS and Android, the operating system may
            include what the app stores in your own device or cloud backup when backup is enabled.
            That is Apple&rsquo;s or Android&rsquo;s feature, not an upload to anyone here. Your App Lock
            PIN is never included in it.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          The full privacy policy, covering this app and the web companion, is at{' '}
          <a
            href={PRIVACY_POLICY_URL}
            rel="noreferrer noopener"
            className="underline focus-visible:outline-2"
          >
            {PRIVACY_POLICY_LABEL}
          </a>
          . Opening it leaves the app.
        </p>
        <p className="measure text-sm leading-relaxed text-ink-soft">
          More about the product and where its words come from is in{' '}
          <Link to={{ name: 'about' }} className="underline focus-visible:outline-2">
            About
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
