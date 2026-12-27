import type {
  PublicSite,
  PublicSiteDoctor,
  SiteLanguage,
  SitePage,
} from '@qms/types';
import type { ComponentType, ReactNode } from 'react';
import {
  clinicWords,
  languageNames,
  sayIn,
  siteWords,
  textIn,
} from '@/lib/clinic-text';
import { isDemo, siteHref, sitePages } from '@/lib/site';
import { PulseLine, SunriseHorizon } from './drawings';
import {
  DoctorFacts,
  DoctorHours,
  DoctorPhoto,
  Services,
  SiteButtons,
  designOf,
  type SectionProps,
  type SiteProps,
} from './sections';

const legalPages = ['terms', 'privacy'];

/** The top of every page except Home. */
export function PageHead({
  site,
  children,
}: {
  site: PublicSite;
  children: ReactNode;
}) {
  // Paused sites and missing pages have no content to say which design it is.
  const design = site.state === 'LIVE' ? designOf(site) : 'sunrise';
  return (
    <div className="page-head">
      {design === 'sunrise' && <SunriseHorizon />}
      {children}
      {design === 'pulse' && <PulseLine flat />}
    </div>
  );
}

/** A clinic on a demo is invented, and visitors are told on every page. */
const DemoBar = ({ children }: { children: string }) => (
  <p
    style={{
      padding: '0.625rem 1.25rem',
      background: 'var(--demo, #1f2937)',
      color: '#fff',
      fontSize: '1rem',
      lineHeight: 1.4,
      textAlign: 'center',
    }}
  >
    {children}
  </p>
);

export function SiteShell({
  site,
  lang,
  path,
  foot,
  children,
}: {
  site: PublicSite;
  lang: SiteLanguage;
  /** The page being shown, so other languages open the same one. */
  path?: string | undefined;
  /** What a custom site shows above the last line of the footer. */
  foot?: ReactNode;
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
        {isDemo(site) && <DemoBar>{t.demo(name)}</DemoBar>}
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
        {foot}
        <div className="foot-inner">
          <p>{name}</p>
          {pages.length > 0 && <ul>{links(true)}</ul>}
        </div>
      </footer>
    </>
  );
}

/** The sections of a page, each drawn by the same component. */
export function PageSections({
  page,
  as: Look,
  ...props
}: SiteProps & { page: SitePage; as: ComponentType<SectionProps> }) {
  const { site, lang } = props;
  const home = page.id === 'home';
  // Home is named by its intro; without one the clinic's name is the title.
  const titled = home && page.sections[0]?.type === 'intro';
  return (
    <>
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
        <Look
          key={section.id}
          {...props}
          section={section}
          title={titled && index === 0}
          first={index === 0 && !home}
        />
      ))}
    </>
  );
}

export function DoctorPage({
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

export function MissingText({
  site,
  lang,
}: {
  site: PublicSite;
  lang: SiteLanguage;
}) {
  const t = siteWords[lang];
  return (
    <PageHead site={site}>
      <h1>{t.missing}</h1>
      <p>{t.missingText}</p>
      <p className="buttons">
        <a className="button main" href={siteHref(lang)}>
          {t.home}
        </a>
      </p>
    </PageHead>
  );
}
