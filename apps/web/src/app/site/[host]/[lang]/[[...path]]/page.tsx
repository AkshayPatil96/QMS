import type { SiteLanguage } from '@qms/types';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { loadSite } from '@/features/site/load-site';
import { SitePageView } from '@/features/site/site-page';
import { pageSummary, structuredData } from '@/features/site/structured-data';
import { isDemo, siteHref, siteView } from '@/lib/site';
import {
  bookingUrl,
  movedOrigin,
  siteOrigin,
  sitesIndexed,
} from '@/lib/site-environment';

type Props = {
  params: Promise<{ host: string; lang: SiteLanguage; path?: string[] }>;
};

async function load({ params }: Props) {
  const { host, lang, path = [] } = await params;
  const site = await loadSite(host);
  if (!site) notFound();
  const hostHeader = (await headers()).get('host') ?? host;
  if (site.state === 'MOVED')
    permanentRedirect(
      movedOrigin(site.domain, hostHeader) + siteHref(lang, path.join('/')),
    );
  const view = siteView(site, lang, path);
  if (view.kind === 'redirect') redirect(view.to);
  if (view.kind === 'missing') notFound();
  return { site, lang, view, host: hostHeader };
}

const icon = (color: string | null, name: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${color ?? '#334155'}"/><text x="16" y="23" font-family="sans-serif" font-size="19" font-weight="700" text-anchor="middle" fill="#fff" stroke="#0006" stroke-width=".5">${name.replace(/[<&]/g, '').slice(0, 1)}</text></svg>`,
  )}`;

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { site, lang, view, host } = await load(props);
  const { title, description, path } = pageSummary(site, view, lang);
  const { name, logoUrl, brandColor } = site.organization;
  const languages = site.state === 'LIVE' ? site.content.languages : ['en'];
  const origin = siteOrigin(host);
  const url = origin + siteHref(lang, path);
  return {
    title,
    description,
    robots: {
      index: sitesIndexed && site.state === 'LIVE' && !isDemo(site),
      follow: sitesIndexed,
    },
    alternates: {
      canonical: url,
      languages: Object.fromEntries([
        ...languages.map((code) => [
          code,
          origin + siteHref(code as SiteLanguage, path),
        ]),
        ['x-default', origin + siteHref('en', path)],
      ]),
    },
    openGraph: {
      type: 'website',
      title,
      description,
      url,
      siteName: name,
      locale: `${lang}_IN`,
      images: logoUrl ? [logoUrl] : undefined,
    },
    icons: { icon: logoUrl ?? icon(brandColor, name) },
  };
}

export default async function SitePage(props: Props) {
  const { site, lang, view, host } = await load(props);
  const data = structuredData(site, view, lang, siteOrigin(host));
  return (
    <>
      {data && (
        <script
          type="application/ld+json"
          // Clinic text can't close the script.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(data).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <SitePageView
        site={site}
        view={view}
        lang={lang}
        booking={bookingUrl(site.organization.slug, host)}
      />
    </>
  );
}
