import type { PublicSite, PublicSiteDoctor, SiteLanguage } from '@qms/types';
import type { ReactNode } from 'react';
import {
  clinicWords,
  languageNames,
  sayIn,
  siteWords,
  textIn,
} from '@/lib/clinic-text';
import { siteHref, sitePages, type SiteView } from '@/lib/site';
import { PulseLine, SunriseHorizon } from './drawings';
import {
  Contacts,
  DoctorFacts,
  DoctorHours,
  DoctorPhoto,
  Section,
  Services,
  SiteButtons,
  type SiteProps,
} from './sections';

const legalPages = ['terms', 'privacy'];

/** The top of every page except Home. */
function PageHead({
  site,
  children,
}: {
  site: PublicSite;
  children: ReactNode;
}) {
  // Paused sites and missing pages have no content to say which design it is.
  const design = site.state === 'LIVE' ? site.content.design : 'sunrise';
  return (
    <div className="page-head">
      {design === 'sunrise' && <SunriseHorizon />}
      {children}
      {design === 'pulse' && <PulseLine flat />}
    </div>
  );
}

function SiteShell({
  site,
  lang,
  path,
  children,
}: {
  site: PublicSite;
  lang: SiteLanguage;
  /** The page being shown, so other languages open the same one. */
  path?: string | undefined;
  children: ReactNode;
}) {
  const say = sayIn(lang);
  const t = siteWords[lang];
  const { organization } = site;
  const name = say(organization, 'name');
  const pages = site.state === 'LIVE' ? sitePages(site) : [];
  const languages = site.state === 'LIVE' ? site.content.languages : [];
  const links = (legal: boolean) =>
    pages
      .filter(({ id }) => legalPages.includes(id) === legal)
      .map((page) => (
        <li key={page.id}>
          <a
            href={siteHref(lang, page.slug)}
            aria-current={page.slug === path ? 'page' : undefined}
          >
            {textIn(page.title, lang)}
          </a>
        </li>
      ));
  const menu = links(false);
  return (
    <>
      <a className="skip" href="#main">
        {t.skip}
      </a>
      <header className="head">
        <div className="head-inner">
          <a className="name" href={siteHref(lang)}>
            {organization.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={organization.logoUrl} alt="" width={44} height={44} />
            )}
            <span>{name}</span>
          </a>
          {menu.length > 1 && (
            <>
              <nav className="menu-wide" aria-label={t.menu}>
                <ul>{menu}</ul>
              </nav>
              <details className="menu-small">
                <summary>{t.menu}</summary>
                <nav aria-label={t.menu}>
                  <ul>{menu}</ul>
                </nav>
              </details>
            </>
          )}
          {languages.length > 1 && (
            <nav className="languages" aria-label={t.languages}>
              <ul>
                {languages.map((code) => (
                  <li key={code}>
                    <a
                      lang={code}
                      hrefLang={code}
                      href={siteHref(code, path)}
                      aria-current={code === lang ? 'true' : undefined}
                    >
                      {languageNames[code]}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="foot">
        <div className="foot-inner">
          <p>{name}</p>
          {pages.length > 0 && <ul>{links(true)}</ul>}
        </div>
      </footer>
    </>
  );
}

function DoctorPage({
  doctor,
  ...props
}: SiteProps & { doctor: PublicSiteDoctor }) {
  const { site, lang } = props;
  const t = clinicWords[lang];
  const offered = site.services.some(({ offers }) =>
    offers.some(({ doctors }) => doctors.some(({ id }) => id === doctor.id)),
  );
  return (
    <>
      <PageHead site={site}>
        <DoctorPhoto doctor={doctor} site={site} />
        <h1>{sayIn(lang)(doctor, 'displayName')}</h1>
        <DoctorFacts doctor={doctor} lang={lang} />
        <SiteButtons {...props} show={['queue', 'call']} />
      </PageHead>
      {doctor.hours.length > 0 && (
        <section className="section section-timings">
          <h2>{siteWords[lang].timings}</h2>
          <div className="section-body">
            <DoctorHours {...props} doctor={doctor} large />
          </div>
        </section>
      )}
      {offered && (
        <section className="section section-services">
          <h2>{t.services}</h2>
          <div className="section-body">
            <Services {...props} doctor={doctor} item="h3" />
          </div>
        </section>
      )}
      <p className="page-end">
        <a href={siteHref(lang, 'doctors')}>{siteWords[lang].allDoctors}</a>
      </p>
    </>
  );
}

export function SitePageView({
  view,
  site,
  lang,
  booking,
}: SiteProps<PublicSite> & {
  view: Exclude<SiteView, { kind: 'redirect' | 'missing' }>;
}) {
  if (view.kind === 'paused' || site.state === 'PAUSED')
    return (
      <SiteShell site={site} lang={lang}>
        <PageHead site={site}>
          <h1>{sayIn(lang)(site.organization, 'name')}</h1>
        </PageHead>
        <section className="section section-contact untitled">
          <div className="section-body">
            <Contacts site={site} lang={lang} item="h2" />
          </div>
        </section>
      </SiteShell>
    );
  const props = { site, lang, booking };
  if (view.kind === 'doctor')
    return (
      <SiteShell site={site} lang={lang} path={`doctors/${view.doctor.slug}`}>
        <DoctorPage {...props} doctor={view.doctor} />
      </SiteShell>
    );
  const { page } = view;
  const home = page.id === 'home';
  // Home is named by its intro; without one the clinic's name is the title.
  const titled = home && page.sections[0]?.type === 'intro';
  return (
    <SiteShell site={site} lang={lang} path={page.slug}>
      {!titled && (
        <PageHead site={site}>
          <h1>
            {home
              ? sayIn(lang)(site.organization, 'name')
              : textIn(page.title, lang)}
          </h1>
        </PageHead>
      )}
      {page.sections.map((section, index) => (
        <Section
          key={section.id}
          {...props}
          section={section}
          title={titled && index === 0}
          first={index === 0 && !home}
        />
      ))}
    </SiteShell>
  );
}

export function MissingPage({
  site,
  lang,
}: {
  site: PublicSite | null;
  lang: SiteLanguage;
}) {
  const t = siteWords[lang];
  if (!site)
    return (
      <main id="main" className="page-head">
        <h1>{t.gone}</h1>
        <p>{t.goneText}</p>
      </main>
    );
  return (
    <SiteShell site={site} lang={lang}>
      <PageHead site={site}>
        <h1>{t.missing}</h1>
        <p>{t.missingText}</p>
        <p className="buttons">
          <a className="button main" href={siteHref(lang)}>
            {t.home}
          </a>
        </p>
      </PageHead>
    </SiteShell>
  );
}
