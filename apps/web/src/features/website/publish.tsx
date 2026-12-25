'use client';

import type {
  SiteContent,
  SiteFinding,
  SiteLanguage,
  Website,
  WebsiteVersion,
} from '@qms/types';
import { useQuery } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, ExternalLink } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import { RecordTable, type Column } from '@/components/record-table';
import { ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { api } from '@/lib/api';
import { textIn } from '@/lib/clinic-text';
import { dateTimeLabel } from '@/lib/presentation';
import { siteHost, siteUrl } from '@/lib/site';
import { LanguageTabs } from './fields';
import { sectionKinds } from './site-draft';

export function SiteLink({ host }: { host: string }) {
  return (
    <a
      className="text-link"
      href={siteUrl(host)}
      target="_blank"
      rel="noreferrer"
    >
      {host}
      <ExternalLink aria-hidden="true" />
      <span className="sr-only">(opens a new tab)</span>
    </a>
  );
}

function LegalPages({ content }: { content: SiteContent }) {
  const [lang, setLang] = useState<SiteLanguage>('en');
  return (
    <div className="stack-small">
      <LanguageTabs
        label="Language of Terms and Privacy"
        languages={content.languages}
        lang={lang}
        onChange={setLang}
      />
      <div
        className="site-legal"
        role="region"
        aria-label="Terms and Privacy"
        // Keyboard users scroll it with the arrow keys.
        tabIndex={0}
        lang={lang}
      >
        {content.pages
          .filter(({ id }) => id === 'terms' || id === 'privacy')
          .map((page) => (
            <article key={page.id}>
              <h3>{textIn(page.title, lang)}</h3>
              {page.sections.map(
                (section) =>
                  section.type === 'text' &&
                  !section.hidden && (
                    <div key={section.id}>
                      <h4>{textIn(section.heading, lang)}</h4>
                      <p>{textIn(section.text, lang)}</p>
                    </div>
                  ),
              )}
            </article>
          ))}
      </div>
    </div>
  );
}

/** Where a finding is, such as "Home, Intro". */
function placeOf(content: SiteContent, { pageId, sectionId }: SiteFinding) {
  const page = content.pages.find(({ id }) => id === pageId);
  if (!page) return 'Your records';
  const section = page.sections.find(({ id }) => id === sectionId);
  return [page.title.en, section && sectionKinds[section.type].label]
    .filter(Boolean)
    .join(', ');
}

export function PublishDialog({
  website,
  path,
  onPublish,
  onOpen,
  onClose,
}: {
  website: Website;
  path: string;
  onPublish: (body: object) => Promise<unknown>;
  onOpen: (finding: SiteFinding) => void;
  onClose: () => void;
}) {
  const { draft } = website;
  const host = siteHost(website);
  const checks = useQuery({
    queryKey: ['data', `${path}/checks`],
    queryFn: ({ signal }) => api<SiteFinding[]>(`${path}/checks`, { signal }),
    staleTime: 0,
    gcTime: 0,
  });
  // Publishing approves them, and they must not vanish from the open dialog.
  const [firstTime] = useState(!website.legalApproved);
  const [publishing, setPublishing] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    setPublishing(true);
    try {
      await onPublish({ confirmed: true, approveLegal: firstTime });
      setDone(true);
    } catch (caught) {
      setError(caught);
    } finally {
      setPublishing(false);
    }
  }

  if (done)
    return (
      <Dialog title="Your website is live" onClose={onClose}>
        <div className="stack">
          <div className="alert alert-success" role="status">
            <CircleCheck aria-hidden="true" />
            <div>
              <strong>Version {website.published?.number} is published</strong>
              <p>
                {host
                  ? 'Anyone can open it at this address:'
                  : 'Its address is not set up yet. We will tell you when it is.'}
              </p>
              {host && <SiteLink host={host} />}
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      title="Publish your website"
      description="Visitors see your draft as soon as you publish it."
      onClose={onClose}
    >
      {checks.isPending ? (
        <LoadingState label="Checking your website…" />
      ) : checks.isError ? (
        <ErrorState error={checks.error} retry={() => void checks.refetch()} />
      ) : (
        <form className="stack" onSubmit={(event) => void submit(event)}>
          {checks.data.length > 0 ? (
            <section className="stack-small" aria-labelledby="site-findings">
              <h3 id="site-findings">Look at these first</h3>
              <ul className="site-findings">
                {checks.data.map((finding) => {
                  const place = placeOf(draft, finding);
                  return (
                    <li key={`${place} ${finding.message}`}>
                      <CircleAlert aria-hidden="true" />
                      <div>
                        <strong>{finding.message}</strong>
                        <small className="muted">{place}</small>
                      </div>
                      {finding.pageId && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onOpen(finding)}
                        >
                          Open
                          <span className="sr-only"> {place}</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <label className="check">
                <input type="checkbox" required />I have read these and want to
                publish anyway
              </label>
            </section>
          ) : (
            <div className="alert alert-success" role="status">
              <CircleCheck aria-hidden="true" />
              <div>
                <strong>The check found nothing</strong>
              </div>
            </div>
          )}
          <p className="field-hint">
            The check looks for common words that medical council rules don’t
            allow in advertising. It is not legal advice, and your clinic stays
            responsible for what the website says.
          </p>
          {firstTime && (
            <section className="stack-small" aria-labelledby="site-legal">
              <h3 id="site-legal">Read your Terms and Privacy pages</h3>
              <LegalPages content={draft} />
              <label className="check">
                <input type="checkbox" required />I have read both pages and
                they are right for our clinic
              </label>
            </section>
          )}
          {error != null && <ErrorNotice error={error} />}
          <div className="form-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={publishing}
            >
              {publishing ? 'Publishing…' : 'Publish now'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

const columns: Column<WebsiteVersion>[] = [
  { label: 'Version', cell: ({ number }) => <strong>{number}</strong> },
  { label: 'Published', cell: ({ publishedAt }) => dateTimeLabel(publishedAt) },
  {
    label: 'By',
    cell: ({ publishedBy }) =>
      `${publishedBy.firstName} ${publishedBy.lastName}`,
  },
];

export function HistoryDialog({
  website,
  path,
  onRestore,
  onClose,
}: {
  website: Website;
  path: string;
  onRestore: (version: WebsiteVersion) => Promise<unknown>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<WebsiteVersion>();
  const [error, setError] = useState<unknown>();
  if (chosen)
    return (
      <ConfirmDialog
        title={`Load version ${chosen.number} into the draft?`}
        text={`Visitors see no change until you publish.${website.changed ? ' Changes you have not published yet are lost.' : ''}`}
        confirm="Load into draft"
        onConfirm={() => {
          onRestore(chosen).then(onClose, setError);
        }}
        onClose={() => setChosen(undefined)}
      />
    );
  return (
    <Dialog
      title="Published versions"
      description="Every version is kept. Load one into the draft to look at it or publish it again."
      onClose={onClose}
    >
      <div className="stack">
        {error != null && <ErrorNotice error={error} />}
        <RecordTable
          path={`${path}/versions`}
          label="Versions"
          columns={columns}
          statusFilter={false}
          empty={{ description: 'Nothing has been published yet.' }}
          action={(version) => (
            <div className="row">
              {version.id === website.published?.id && (
                <span className="badge badge-success">Live</span>
              )}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setChosen(version)}
              >
                Load into draft
                <span className="sr-only">, version {version.number}</span>
              </button>
            </div>
          )}
        />
      </div>
    </Dialog>
  );
}
