const production = process.env.NODE_ENV === 'production';

/** Clinic sites are at <address>.<this domain>. Empty turns them off. */
export const sitesDomain =
  process.env.SITES_DOMAIN || (production ? '' : 'localhost');

const appUrl = process.env.APP_WEB_URL ?? '';
/** Every other domain that leads here is a clinic's own. */
export const appHost = URL.canParse(appUrl)
  ? new URL(appUrl).hostname
  : undefined;

/** Search engines see clinic sites only where this is set. */
export const sitesIndexed = process.env.SITES_INDEXED === 'true';

/** The visitor's address for the site, such as https://city-care.example.in. */
export const siteOrigin = (hostHeader: string) =>
  `${production ? 'https' : 'http'}://${hostHeader.toLowerCase()}`;

const portOf = (hostHeader: string) => /:\d+$/.exec(hostHeader)?.[0] ?? '';

/** The clinic's own domain, on the port used in development. */
export const movedOrigin = (domain: string, hostHeader: string) =>
  siteOrigin(domain + portOf(hostHeader));

/** The clinic's booking page in our app, or null when its address is not set. */
export function bookingUrl(slug: string, hostHeader: string) {
  const app =
    appUrl || (production ? '' : `http://localhost${portOf(hostHeader)}`);
  return app
    ? `${app.replace(/\/+$/, '')}/c/${encodeURIComponent(slug)}`
    : null;
}
