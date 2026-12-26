import { loadSite } from '@/features/site/load-site';
import { isDemo, siteHref, sitePages } from '@/lib/site';
import { movedOrigin, siteOrigin } from '@/lib/site-environment';

/** Every page in every language, each naming its other languages. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ host: string }> },
) {
  const { host } = await params;
  const site = await loadSite(host);
  const hostHeader = request.headers.get('host') ?? host;
  if (site?.state === 'MOVED')
    return new Response(null, {
      status: 308,
      headers: {
        Location: `${movedOrigin(site.domain, hostHeader)}/sitemap.xml`,
        'Cache-Control': 'no-store',
      },
    });
  if (site?.state !== 'LIVE' || isDemo(site))
    return new Response(null, { status: 404 });
  const origin = siteOrigin(hostHeader);
  const { languages } = site.content;
  const paths = sitePages(site).flatMap(({ id, slug }) =>
    id === 'doctors'
      ? [slug, ...site.doctors.map((doctor) => `${slug}/${doctor.slug}`)]
      : [slug],
  );
  // Addresses hold only letters, digits and hyphens, so nothing needs escaping.
  const urls = paths.flatMap((path) => {
    const links = languages
      .map(
        (code) =>
          `<xhtml:link rel="alternate" hreflang="${code}" href="${origin}${siteHref(code, path)}"/>`,
      )
      .join('');
    return languages.map(
      (code) =>
        `<url><loc>${origin}${siteHref(code, path)}</loc>${links}</url>`,
    );
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
}
