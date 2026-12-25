import type { SiteLanguage } from '@qms/types';
import type { ReactNode } from 'react';
import { siteFonts } from '@/features/site/fonts';
import { loadSite } from '@/features/site/load-site';
import { siteLook } from '@/features/site/look';
import '@/features/site/site.css';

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
  const design = site?.state === 'LIVE' ? site.content.design : 'letterhead';
  const color =
    site && site.state !== 'MOVED' ? site.organization.brandColor : null;
  return (
    <html
      lang={lang as SiteLanguage}
      data-design={design}
      className={siteFonts}
      style={siteLook(design, color)}
    >
      <body>{children}</body>
    </html>
  );
}
