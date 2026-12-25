import type { SiteLanguage } from '@qms/types';
import { headers } from 'next/headers';
import { loadSite } from '@/features/site/load-site';
import { MissingPage } from '@/features/site/site-page';

export default async function SiteNotFound() {
  const request = await headers();
  const host = (request.get('host') ?? '').toLowerCase().replace(/:\d+$/, '');
  const site = await loadSite(host).catch(() => null);
  return (
    <MissingPage
      site={site?.state === 'MOVED' ? null : site}
      lang={(request.get('x-site-lang') ?? 'en') as SiteLanguage}
    />
  );
}
