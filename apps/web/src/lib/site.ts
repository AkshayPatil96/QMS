import type {
  LiveSite,
  PublicSite,
  PublicSiteDoctor,
  SiteDomainRecord,
  SiteLanguage,
  SiteLibraryPhoto,
  SitePage,
  SitePhoto,
  SiteSection,
  SiteText,
  Website,
} from '@qms/types';
import {
  customSites,
  homeTierPages,
  siteAddressOf,
  siteDomain,
  type CustomSiteName,
} from '@qms/validation';

/** Whether visitors of this host get a clinic's site instead of our app. */
function isSiteHost(host: string, sitesDomain: string, appHost?: string) {
  if (!sitesDomain) return false;
  if (host === sitesDomain || host.endsWith(`.${sitesDomain}`))
    return !!siteAddressOf(host, sitesDomain);
  // Any other domain is a clinic's own. Without knowing our app's address we
  // could take that for one, so then nothing is.
  return (
    !!appHost &&
    host !== appHost &&
    !host.endsWith('.vercel.app') &&
    !!siteDomain(host)
  );
}

/** Where a clinic's address is served from. Null is our own app. */
export function siteTarget(
  hostHeader: string,
  pathname: string,
  sitesDomain: string,
  appHost?: string,
) {
  const host = hostHeader.toLowerCase().replace(/:\d+$/, '');
  if (!isSiteHost(host, sitesDomain, appHost)) return null;
  // Next.js gives folders named sitemap.xml or robots.txt a meaning of its own.
  const file = /^\/(sitemap\.xml|robots\.txt)$/.exec(pathname)?.[1];
  if (file)
    return { host, lang: 'en', path: `/site/${host}/${file.split('.')[0]}` };
  const prefix = /^\/(mr|hi)(?=\/|$)/.exec(pathname);
  const lang = prefix?.[1] ?? 'en';
  const rest = pathname.slice(prefix?.[0].length ?? 0);
  return {
    host,
    lang,
    path: `/site/${host}/${lang}${rest === '/' ? '' : rest}`,
  };
}

/** English has no language in its address. */
export const siteHref = (lang: SiteLanguage, path = '') =>
  `/${[lang === 'en' ? '' : lang, path].filter(Boolean).join('/')}`;

/** The site's address in this browser, with the port used in development. */
export const siteUrl = (host: string) => {
  const { protocol, port } = window.location;
  return `${protocol}//${host}${port && `:${port}`}`;
};

/** The address to give visitors: the clinic's own domain once it works. */
export const siteHost = ({ host, domain }: Pick<Website, 'host' | 'domain'>) =>
  domain?.active ? domain.name : host;

/** What the last check found, and what to do about it. */
export function recordState({ ok, value, found }: SiteDomainRecord) {
  if (ok) return 'Correct';
  if (!found.length) return 'Not found yet';
  const others = found.filter((item) => item !== value).join(', ');
  if (!others) return 'Found, but it does not work yet';
  return found.includes(value)
    ? `Also leads to ${others}. Remove that record`
    : `Leads to ${others} now. Change it to this value`;
}

/** The design made for this clinic alone. Null for one of the basic designs. */
export function customSiteOf(site: PublicSite | null): CustomSiteName | null {
  const name = site?.state === 'LIVE' ? site.customSite : null;
  // The API can be newer than this app and name one we don't have yet.
  return name && Object.hasOwn(customSites, name)
    ? (name as CustomSiteName)
    : null;
}

/** Whether the site belongs to an invented clinic that shows what we can make. */
export function isDemo(site: PublicSite) {
  const name = customSiteOf(site);
  return !!name && customSites[name].demo;
}

const hasText = (text?: SiteText) => Object.values(text ?? {}).some(Boolean);

/** Whether a section has anything to show. Visitors never see an empty one. */
export function hasContent(section: SiteSection, site: LiveSite) {
  // An uploaded file can be gone. Library photos are part of the web app.
  const hasPhoto = (photo: SitePhoto | SiteLibraryPhoto) =>
    'library' in photo || !!site.photos[photo.id];
  switch (section.type) {
    case 'intro':
      return true;
    case 'text':
      return (
        hasText(section.text) || !!(section.photo && hasPhoto(section.photo))
      );
    case 'list':
      return section.items.some(hasText);
    case 'doctors':
      return site.doctors.length > 0;
    case 'services':
      return site.services.length > 0;
    case 'timings':
      return site.branches.some(({ weeklyHours }) => weeklyHours);
    case 'contact':
      return true;
    case 'photos':
      return section.photos.some(({ id }) => site.photos[id]);
    case 'questions':
      return section.items.some(
        ({ question, answer }) => hasText(question) && hasText(answer),
      );
    case 'steps':
    case 'reasons':
      return section.items.some(({ title }) => hasText(title));
  }
}

/** Pages with something to show. Empty sections are left out. */
export const sitePages = (site: LiveSite): SitePage[] =>
  site.content.pages
    .map((page) => ({
      ...page,
      sections: page.sections.filter((section) => hasContent(section, site)),
    }))
    .filter(
      ({ id, sections }) => sections.length || homeTierPages.includes(id),
    );

export type SiteView =
  | { kind: 'paused' }
  | { kind: 'page'; page: SitePage }
  | { kind: 'doctor'; doctor: PublicSiteDoctor }
  | { kind: 'redirect'; to: string }
  | { kind: 'missing' };

/** Decides what an address on a clinic site shows. */
export function siteView(
  site: PublicSite,
  lang: SiteLanguage,
  path: string[],
): SiteView {
  if (site.state === 'PAUSED')
    return path.length || lang !== 'en'
      ? { kind: 'redirect', to: '/' }
      : { kind: 'paused' };
  if (!site.content.languages.includes(lang))
    return { kind: 'redirect', to: siteHref('en', path.join('/')) };

  const pages = sitePages(site);
  const [slug = '', doctorSlug, ...rest] = path;
  const page = pages.find((item) => item.slug === slug);
  if (page && !doctorSlug) return { kind: 'page', page };
  if (page?.id === 'doctors' && !rest.length) {
    const doctor = site.doctors.find((item) => item.slug === doctorSlug);
    // Doctors leave and change names, so old links go to the list.
    return doctor
      ? { kind: 'doctor', doctor }
      : { kind: 'redirect', to: siteHref(lang, 'doctors') };
  }
  // Links to a clinic's other pages still work after it moves to the Home page.
  return site.tier === 'HOME'
    ? { kind: 'redirect', to: siteHref(lang) }
    : { kind: 'missing' };
}
