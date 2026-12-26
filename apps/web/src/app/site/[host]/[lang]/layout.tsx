import type { SiteLanguage } from '@qms/types';
import type { ReactNode } from 'react';
import { siteFonts } from '@/features/site/fonts';
import { loadSite } from '@/features/site/load-site';
import { siteLook } from '@/lib/site-look';
import '@/features/site/site.css';
import '@/features/site/sunrise.css';
import '@/features/site/pulse.css';
import '@/features/site/arch.css';

export default async function SiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ host: string; lang: string }>;
}) {
  const { host, lang } = await params;
  // The page reports a failure; the layout only needs the colours.
  const site = await loadSite(host).catch(() => null);
  const look =
    site?.state === 'LIVE'
      ? site.content
      : ({ design: 'sunrise', palette: 'brand' } as const);
  const color =
    site && site.state !== 'MOVED' ? site.organization.brandColor : null;
  return (
    <html
      lang={lang as SiteLanguage}
      data-design={look.design}
      className={siteFonts}
      style={siteLook(look, color)}
    >
      <body>{children}</body>
    </html>
  );
}
