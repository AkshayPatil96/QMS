import type { PublicSite, SiteLanguage } from '@qms/types';
import { CustomSite } from '@/custom-sites';
import { sayIn, siteWords } from '@/lib/clinic-text';
import { customSiteOf, type SiteView } from '@/lib/site';
import { Contacts, Section, type SiteProps } from './sections';
import {
  DoctorPage,
  MissingText,
  PageHead,
  PageSections,
  SiteShell,
} from './shell';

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
  const custom = customSiteOf(site);
  if (custom) return <CustomSite {...props} name={custom} view={view} />;
  if (site.customSite)
    console.error(`This app has no custom site named ${site.customSite}`);
  if (view.kind === 'doctor')
    return (
      <SiteShell site={site} lang={lang} path={`doctors/${view.doctor.slug}`}>
        <DoctorPage {...props} doctor={view.doctor} />
      </SiteShell>
    );
  return (
    <SiteShell site={site} lang={lang} path={view.page.slug}>
      <PageSections {...props} page={view.page} as={Section} />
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
  const custom = customSiteOf(site);
  if (custom && site.state === 'LIVE')
    return (
      <CustomSite
        name={custom}
        view={{ kind: 'missing' }}
        site={site}
        lang={lang}
        booking={null}
      />
    );
  return (
    <SiteShell site={site} lang={lang}>
      <MissingText site={site} lang={lang} />
    </SiteShell>
  );
}
