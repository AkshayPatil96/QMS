const production = process.env.NODE_ENV === 'production';

/** Clinic sites are at <address>.<this domain>. Empty turns them off. */
export const sitesDomain =
  process.env.SITES_DOMAIN || (production ? '' : 'localhost');

/** Search engines see clinic sites only where this is set. */
export const sitesIndexed = process.env.SITES_INDEXED === 'true';

/** The visitor's address for the site, such as https://city-care.example.in. */
export const siteOrigin = (hostHeader: string) =>
  `${production ? 'https' : 'http'}://${hostHeader.toLowerCase()}`;

/** The clinic's booking page in our app, or null when its address is not set. */
export function bookingUrl(slug: string, hostHeader: string) {
  const port = /:\d+$/.exec(hostHeader)?.[0] ?? '';
  const app =
    process.env.APP_WEB_URL || (production ? '' : `http://localhost${port}`);
  return app
    ? `${app.replace(/\/+$/, '')}/c/${encodeURIComponent(slug)}`
    : null;
}
