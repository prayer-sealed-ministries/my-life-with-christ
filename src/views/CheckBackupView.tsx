/**
 * Check a backup without opening it.
 *
 * The export is the product, and a reader is asked to keep backups for a
 * lifetime. Until now the only way to find out whether one was any good was to
 * restore it — which is the worst moment to discover a download that stopped
 * halfway, and which asks somebody to risk the journal they still have in
 * order to test the copy they are unsure about.
 *
 * THIS SCREEN HAS NO STORAGE
 *
 * Deliberately, and structurally rather than by care: it never calls
 * `useStorage`, so there is no provider in scope for it to write to even by
 * mistake. The file is read into memory, described, and dropped. Nothing is
 * imported, nothing is merged, nothing is deleted, and the journal is not read
 * either — what is on this device is none of this screen's business.
 */

import { useRef, useState } from 'react';

import { Button, Card, EmptyState, Spinner, Tag } from '../components/ui';
import { Link } from '../app/router';
import { usePlatform } from '../platform/context';
import { parseImport } from '../export/importer';
import {
  backupVerdict,
  describeBackup,
  unreadableBackup,
  type BackupReport,
} from '../export/backup-report';
import { ENTRY_KIND_LABELS } from '../lib/entry-kinds';
import { formatDay } from '../lib/dates';

const ACCEPT = ['application/zip', 'application/json', 'application/octet-stream', '.zip', '.json'];

export default function CheckBackupView() {
  const { picker } = usePlatform();
  const [reading, setReading] = useState(false);
  const [fileName, setFileName] = useState('');
  const [report, setReport] = useState<BackupReport | null>(null);
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState<Uint8Array | string | null>(null);
  /** Fences a slow read so an earlier file cannot replace a later choice. */
  const token = useRef(0);

  async function describe(data: Uint8Array | string, name: string, mine: number, secret?: string) {
    setReading(true);
    try {
      const parsed = await parseImport(data, {}, secret);
      if (mine !== token.current) return;
      setNeedsPassword(null);
      setPassword('');
      setReport(describeBackup(parsed));
    } catch (cause) {
      if (mine !== token.current) return;
      // A protected transfer asks for its password rather than reading as a
      // damaged file, which it is not.
      if (cause instanceof Error && /password/i.test(cause.message) && !secret) {
        setNeedsPassword(data);
        setReport(null);
      } else {
        setNeedsPassword(null);
        setReport(unreadableBackup(cause));
      }
    } finally {
      if (mine === token.current) setReading(false);
      setFileName(name);
    }
  }

  function start(): number {
    const mine = ++token.current;
    setReport(null);
    setNeedsPassword(null);
    setPassword('');
    setFileName('');
    return mine;
  }

  return (
    <>
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Check my backup</h1>
      <p className="measure mt-2 text-ink-soft">
        Open a backup file and see what is inside it. This never changes your journal, and never
        imports anything — it reads the file and tells you what it holds.
      </p>

      <Card className="mt-6 space-y-3">
        <label htmlFor="check-file" className="block text-sm font-medium text-ink">
          Choose a backup to check
        </label>
        <p id="check-file-hint" className="text-xs text-ink-muted">
          A .zip archive, a journey.json file, or a password-protected .lwc transfer.
        </p>

        {picker.presentsOwnUI ? (
          <Button
            id="check-file"
            aria-describedby="check-file-hint"
            disabled={reading}
            onClick={() => {
              const mine = start();
              void picker
                .pick({ accept: ACCEPT })
                .then((result) => {
                  // A cancelled picker returns nothing, which is not an error
                  // and must not read as a damaged file.
                  if (!result) {
                    if (mine === token.current) setReading(false);
                    return;
                  }
                  return describe(result.bytes, result.name, mine);
                })
                .catch((cause) => {
                  if (mine === token.current) {
                    setReport(unreadableBackup(cause));
                    setReading(false);
                  }
                });
            }}
          >
            Choose a backup…
          </Button>
        ) : (
          <input
            id="check-file"
            type="file"
            accept=".zip,.json,.lwc,application/zip,application/json,application/octet-stream"
            aria-describedby="check-file-hint"
            disabled={reading}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = '';
              if (!chosen) return;
              const mine = start();
              void chosen
                .arrayBuffer()
                .then((buffer) => describe(new Uint8Array(buffer), chosen.name, mine))
                .catch((cause) => {
                  if (mine === token.current) {
                    setReport(unreadableBackup(cause));
                    setReading(false);
                  }
                });
            }}
            className="block w-full text-sm"
          />
        )}
      </Card>

      {reading ? <Spinner label="Reading the backup" /> : null}

      {needsPassword ? (
        <Card className="mt-6 space-y-3">
          <h2 className="font-serif text-lg font-semibold">This transfer has a password</h2>
          <p className="measure text-sm text-ink-soft">
            It is used here only to open the file for this report. It is not stored and goes
            nowhere.
          </p>
          <label htmlFor="check-password" className="block text-sm font-medium text-ink">
            Password
          </label>
          <input
            id="check-password"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="min-h-11 w-full rounded-control border border-line bg-surface px-3 text-ink"
          />
          <Button
            variant="primary"
            disabled={reading || password.length === 0}
            onClick={() => {
              const data = needsPassword;
              const mine = ++token.current;
              void describe(data, fileName, mine, password);
            }}
          >
            Open it for checking
          </Button>
        </Card>
      ) : null}

      {report ? <Report report={report} fileName={fileName} /> : null}

      {!report && !reading && !needsPassword ? (
        <div className="mt-6">
          <EmptyState title="Nothing checked yet">
            <p>
              Choose a file above. If you have not made a backup yet,{' '}
              <Link to={{ name: 'data' }} className="underline">
                Backup &amp; Export
              </Link>{' '}
              is where one comes from.
            </p>
          </EmptyState>
        </div>
      ) : null}
    </>
  );
}

function Report({ report, fileName }: { report: BackupReport; fileName: string }) {
  const serious = report.concerns.filter((concern) => concern.serious);
  const notes = report.concerns.filter((concern) => !concern.serious);

  return (
    <section className="mt-6" aria-labelledby="check-result">
      {/* The verdict first and in one sentence: it is the thing somebody came
          for, and a list of counts above it would bury it. */}
      <h2 id="check-result" className="font-serif text-xl font-semibold">
        {backupVerdict(report)}
      </h2>
      {fileName ? <p className="mt-1 text-sm text-ink-soft">{fileName}</p> : null}

      {report.readable ? (
        <>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <Fact label="Format" value={report.format} />
            <Fact
              label="Written"
              value={report.exportedAt ? formatDay(report.exportedAt.slice(0, 10)) : 'not recorded'}
            />
            <Fact label="Entries" value={String(report.entryCount)} />
            <Fact label="Unfinished drafts" value={String(report.draftCount)} />
            {report.recentlyDeletedCount > 0 ? (
              <Fact label="Recently deleted" value={String(report.recentlyDeletedCount)} />
            ) : null}
            {report.earliest ? (
              <Fact
                label="Covering"
                value={`${formatDay(report.earliest)} to ${formatDay(report.latest ?? report.earliest)}`}
              />
            ) : null}
          </dl>

          {report.byKind.length > 0 ? (
            <p className="mt-4 flex flex-wrap gap-2">
              {report.byKind.map(({ kind, count }) => (
                <Tag key={kind}>
                  {ENTRY_KIND_LABELS[kind] ?? kind}: {count}
                </Tag>
              ))}
            </p>
          ) : null}

          {report.sample.length > 0 ? (
            <>
              <h3 id="check-sample" className="mt-6 font-serif text-lg font-semibold">
                A few of them
              </h3>
              <ul aria-labelledby="check-sample" className="mt-2 divide-y divide-line border-y border-line">
                {report.sample.map((item, index) => (
                  <li key={`${item.date}-${index}`} className="py-2">
                    <span className="font-medium text-ink">{item.title || 'Untitled'}</span>
                    <span className="block text-sm text-ink-soft">
                      {ENTRY_KIND_LABELS[item.kind] ?? item.kind} · {formatDay(item.date)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : null}

      {serious.length > 0 ? (
        <div className="mt-6">
          <h3 className="font-serif text-lg font-semibold">What to know</h3>
          <ul className="mt-2 space-y-2">
            {serious.map((concern) => (
              <li key={concern.message} className="measure text-sm text-ink">
                {concern.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {notes.length > 0 ? (
        <div className="mt-6">
          <h3 className="font-serif text-lg font-semibold">Also worth knowing</h3>
          <ul className="mt-2 space-y-2">
            {notes.map((concern) => (
              <li key={concern.message} className="measure text-sm text-ink-soft">
                {concern.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="measure mt-6 text-sm text-ink-soft">
        Nothing on this device was changed by this check.
      </p>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}
