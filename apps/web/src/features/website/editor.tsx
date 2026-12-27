'use client';

import type { LiveSite, SitePage, SiteSection, Website } from '@qms/types';
import { homeTierPages, siteLimits, visibleSite } from '@qms/validation';
import {
  Eye,
  EyeOff,
  History,
  Palette,
  Pencil,
  Plus,
  Settings,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import { EmptyState, ErrorNotice, PageHeading } from '@/components/ui';
import type { SitePlace } from '@/features/site/preview-frame';
import { textIn } from '@/lib/clinic-text';
import { contactUs, dateTimeLabel } from '@/lib/presentation';
import { hasContent, siteHost, sitePages } from '@/lib/site';
import { useToast } from '@/providers/query-provider';
import { RequestStatus, useCustomOffer } from './custom-offer';
import { LookForm } from './designs';
import { AddressDialog } from './domain';
import { LanguageTabs, MoveButtons, type PhotoUrls } from './fields';
import { PageForm } from './page-form';
import { SitePreview } from './preview';
import { HistoryDialog, PublishDialog, SiteLink } from './publish';
import { SectionForm } from './section-form';
import {
  addPage,
  isAddedPage,
  moveSection,
  newSection,
  pageSlug,
  removePage,
  removeSection,
  savePage,
  saveSection,
  sectionKinds,
  type SectionType,
} from './site-draft';
import { websitePath, type useWebsite } from './use-website';

const widths = { Desktop: 1280, Phone: 390 };
// More than one of these on a page would repeat the same facts.
const onePerPage: SectionType[] = [
  'intro',
  'doctors',
  'services',
  'timings',
  'contact',
];

type Open =
  | {
      kind:
        | 'look'
        | 'history'
        | 'publish'
        | 'address'
        | 'offline'
        | 'types'
        | 'newPage';
    }
  | { kind: 'page' | 'removePage'; page: SitePage }
  | { kind: 'section' | 'removeSection'; section: SiteSection };

export function WebsiteEditor({
  editor,
  website,
  site,
  organizationId,
  paused,
}: {
  editor: ReturnType<typeof useWebsite>;
  website: Website;
  site: LiveSite;
  organizationId: string;
  paused: boolean;
}) {
  const { draft, published, changed } = website;
  const toast = useToast();
  const [place, setPlace] = useState<SitePlace>({ lang: 'en', path: [] });
  const [device, setDevice] = useState<keyof typeof widths>(() =>
    window.innerWidth < 640 ? 'Phone' : 'Desktop',
  );
  const [showing, setShowing] = useState<'edit' | 'preview'>('edit');
  const [open, setOpen] = useState<Open>();
  const [error, setError] = useState<unknown>();
  const [urls, setUrls] = useState<PhotoUrls>({});
  const request = useCustomOffer(organizationId).data?.request;

  const pages =
    site.tier === 'HOME'
      ? draft.pages.filter(({ id }) => homeTierPages.includes(id))
      : draft.pages;
  const at = place.path[0] ?? '';
  const page = pages.find(({ slug }) => slug === at) ?? pages[0];
  const pageId = page?.id ?? 'home';
  const lang = draft.languages.includes(place.lang) ? place.lang : 'en';

  // Visitors get the same content, except that the open page always shows.
  const shown = useMemo<LiveSite>(
    () => ({
      ...site,
      content: visibleSite(
        savePage(draft, pageId, { hidden: false }),
        site.tier,
      ),
      photos: { ...site.photos, ...urls },
    }),
    [site, draft, pageId, urls],
  );
  if (!page) return null;
  const filled = new Set(sitePages(shown).map(({ id }) => id));
  const store = { organizationId, urls: shown.photos, setUrls };
  const publishable = !published || changed;
  const host = siteHost(website);

  const close = () => setOpen(undefined);
  const go = ({ slug }: { slug: string }) =>
    setPlace({ lang, path: slug ? [slug] : [] });
  /** For changes made without a form: a failure shows above the editor. */
  function run(change: Promise<unknown>, done?: string) {
    setError(undefined);
    change.then(() => done && toast(done), setError);
  }
  async function saved(change: Promise<unknown>) {
    await change;
    toast('Saved to the draft');
  }

  return (
    <>
      <PageHeading
        title="Website"
        action={
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => setOpen({ kind: 'look' })}
            >
              <Palette />
              Design and languages
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setOpen({ kind: 'history' })}
            >
              <History />
              History
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={paused || !publishable || editor.saving}
              onClick={() => setOpen({ kind: 'publish' })}
            >
              <Upload />
              Publish
            </button>
          </div>
        }
      />
      <section className="card site-status" aria-label="Website status">
        <span
          className={`badge ${published && !paused ? 'badge-success' : 'badge-neutral'}`}
        >
          {!published ? 'Offline' : paused ? 'Paused' : 'Live'}
        </span>
        {host && published ? (
          <SiteLink host={host} />
        ) : (
          <span className="muted">{host ?? 'Address not set up yet'}</span>
        )}
        <span className="muted">
          {published
            ? `Version ${published.number}, published ${dateTimeLabel(published.publishedAt)}`
            : 'Nobody can see it until you publish'}
        </span>
        {published && changed && (
          <span className="badge badge-warning">Changes not published</span>
        )}
        <div className="row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setOpen({ kind: 'address' })}
          >
            Address
          </button>
          {published && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setOpen({ kind: 'offline' })}
            >
              Take offline
            </button>
          )}
        </div>
      </section>
      {request?.state === 'READY' && publishable && (
        <RequestStatus request={request} />
      )}
      {error != null && <ErrorNotice error={error} />}
      <div className="seg site-switch" role="group" aria-label="Show">
        {(['edit', 'preview'] as const).map((view) => (
          <button
            key={view}
            type="button"
            aria-pressed={showing === view}
            onClick={() => setShowing(view)}
          >
            {view === 'edit' ? 'Edit' : 'Preview'}
          </button>
        ))}
      </div>
      <div className="site-editor" data-showing={showing}>
        <div className="stack site-edit">
          <section className="card" aria-labelledby="site-pages">
            <header className="card-header">
              <h2 id="site-pages">Pages</h2>
              {site.tier === 'FULL' && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={draft.pages.length >= siteLimits.pages}
                  onClick={() => setOpen({ kind: 'newPage' })}
                >
                  <Plus />
                  Add page
                </button>
              )}
            </header>
            <ul className="site-pages">
              {pages.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={item.id === page.id ? 'true' : undefined}
                    onClick={() => go(item)}
                  >
                    <span>{item.title.en}</span>
                    {item.hidden ? (
                      <small>Hidden</small>
                    ) : (
                      !filled.has(item.id) && <small>Empty</small>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            {site.tier === 'HOME' && (
              <p className="field-hint site-tier">
                Your plan has the home page. A full website adds pages for
                doctors, services, photos, questions and your own topics.{' '}
                {contactUs('to add it')}
              </p>
            )}
          </section>
          <section className="card" aria-labelledby="site-sections">
            <header className="card-header">
              <h2 id="site-sections">{page.title.en}</h2>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setOpen({ kind: 'page', page })}
                >
                  <Settings />
                  Page settings
                </button>
                {isAddedPage(page) && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label="Delete page"
                    onClick={() => setOpen({ kind: 'removePage', page })}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            </header>
            <ul className="site-sections">
              {page.sections.map((section, index) => {
                const { label } = sectionKinds[section.type];
                const text = textIn(section.heading, 'en');
                const heading = text === label ? undefined : text;
                const name = heading ? `${label}: ${heading}` : label;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      className="site-section"
                      onClick={() => setOpen({ kind: 'section', section })}
                    >
                      <span>
                        <strong>{label}</strong>
                        <Pencil aria-hidden="true" />
                      </span>
                      {heading && <small>{heading}</small>}
                      {section.hidden ? (
                        <small className="site-note">Hidden</small>
                      ) : (
                        !hasContent(section, shown) && (
                          <small className="site-note">
                            Nothing to show yet, so visitors don’t see it
                          </small>
                        )
                      )}
                    </button>
                    <div className="site-item-actions">
                      <MoveButtons
                        name={name}
                        index={index}
                        count={page.sections.length}
                        onMove={(by) =>
                          run(
                            editor.save((content) =>
                              moveSection(content, pageId, section.id, by),
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`${section.hidden ? 'Show' : 'Hide'} ${name}`}
                        onClick={() =>
                          run(
                            editor.save((content) =>
                              saveSection(content, pageId, {
                                ...section,
                                hidden: !section.hidden,
                              }),
                            ),
                          )
                        }
                      >
                        {section.hidden ? <EyeOff /> : <Eye />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`Delete ${name}`}
                        onClick={() =>
                          setOpen({ kind: 'removeSection', section })
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="card-body">
              <button
                type="button"
                className="btn"
                disabled={page.sections.length >= siteLimits.sections}
                onClick={() => setOpen({ kind: 'types' })}
              >
                <Plus />
                Add section
              </button>
            </div>
          </section>
        </div>
        <section className="site-look" aria-label="Preview">
          <div className="row justify-between">
            <LanguageTabs
              label="Language of the preview"
              languages={draft.languages}
              lang={lang}
              onChange={(next) => setPlace({ ...place, lang: next })}
            />
            <div className="seg" role="group" aria-label="Size of the preview">
              {(Object.keys(widths) as (keyof typeof widths)[]).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={device === name}
                  onClick={() => setDevice(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          {page.hidden && (
            <p className="field-hint">
              This page is hidden. Visitors can’t open it.
            </p>
          )}
          {filled.has(page.id) ? (
            <SitePreview
              site={shown}
              lang={lang}
              path={page.slug === at ? place.path : []}
              width={widths[device]}
              title="Preview of your draft"
              onGo={setPlace}
            />
          ) : (
            <div className="card">
              <EmptyState
                title="This page has nothing to show yet"
                description="Visitors see it in the menu once a section has text, photos or records."
              />
            </div>
          )}
        </section>
      </div>
      {open?.kind === 'look' && (
        <LookForm
          content={draft}
          site={site}
          organizationId={organizationId}
          onSave={(edit) => saved(editor.save(edit))}
          onClose={close}
        />
      )}
      {open?.kind === 'history' && (
        <HistoryDialog
          website={website}
          path={websitePath(organizationId)}
          onRestore={async (version) => {
            await editor.send(`versions/${version.id}/restore`);
            toast(`Version ${version.number} is now the draft`);
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'publish' && (
        <PublishDialog
          website={website}
          path={websitePath(organizationId)}
          onPublish={(body) => editor.send('publish', body)}
          onOpen={({ pageId: id, sectionId }) => {
            const target = pages.find((item) => item.id === id);
            if (!target) return close();
            go(target);
            const section = target.sections.find(
              (item) => item.id === sectionId,
            );
            setOpen(
              section
                ? { kind: 'section', section }
                : { kind: 'page', page: target },
            );
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'address' && (
        <AddressDialog
          website={website}
          onCheck={() => editor.send('domain/check')}
          onClose={close}
        />
      )}
      {open?.kind === 'offline' && (
        <ConfirmDialog
          title="Take the website offline?"
          text="Visitors stop seeing it at once. Your draft and all versions are kept, and you can publish again at any time."
          confirm="Take offline"
          danger
          onConfirm={() =>
            run(editor.send('unpublish'), 'Your website is offline')
          }
          onClose={close}
        />
      )}
      {(open?.kind === 'page' || open?.kind === 'newPage') && (
        <PageForm
          page={open.kind === 'page' ? open.page : null}
          languages={draft.languages}
          startIn={lang}
          onSave={async (values) => {
            let { slug } = values;
            await saved(
              editor.save((content) => {
                if (open.kind === 'page')
                  return savePage(content, open.page.id, values);
                slug = pageSlug(content, values.title.en ?? '');
                return addPage(content, {
                  ...values,
                  id: crypto.randomUUID(),
                  slug,
                  sections: [newSection('text', crypto.randomUUID())],
                });
              }),
            );
            go({ slug });
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'removePage' && (
        <ConfirmDialog
          title={`Delete the page “${open.page.title.en}”?`}
          text="Its text and photos leave the draft. Visitors still see the page until you publish."
          confirm="Delete page"
          danger
          onConfirm={() => {
            run(
              editor.save((content) => removePage(content, open.page.id)),
              'Page deleted from the draft',
            );
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'types' && (
        <Dialog title="Add a section" onClose={close}>
          <ul className="site-types">
            {(Object.keys(sectionKinds) as SectionType[])
              .filter(
                (type) =>
                  !onePerPage.includes(type) ||
                  !page.sections.some((section) => section.type === type),
              )
              .map((type) => (
                <li key={type}>
                  <button
                    type="button"
                    className="choice"
                    onClick={() =>
                      setOpen({
                        kind: 'section',
                        section: newSection(type, crypto.randomUUID()),
                      })
                    }
                  >
                    <span>
                      <strong>{sectionKinds[type].label}</strong>
                      <small className="muted">{sectionKinds[type].hint}</small>
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </Dialog>
      )}
      {open?.kind === 'section' && (
        <SectionForm
          section={open.section}
          languages={draft.languages}
          startIn={lang}
          services={site.services}
          store={store}
          onSave={(section) =>
            saved(
              editor.save((content) => saveSection(content, pageId, section)),
            )
          }
          onClose={close}
        />
      )}
      {open?.kind === 'removeSection' && (
        <ConfirmDialog
          title={`Delete the section “${sectionKinds[open.section.type].label}”?`}
          text="Its text and photos leave the draft. To keep them for later, hide the section instead."
          confirm="Delete section"
          danger
          onConfirm={() =>
            run(
              editor.save((content) =>
                removeSection(content, pageId, open.section.id),
              ),
              'Section deleted from the draft',
            )
          }
          onClose={close}
        />
      )}
    </>
  );
}
