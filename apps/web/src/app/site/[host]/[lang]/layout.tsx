import type { SiteLanguage } from '@qms/types';
import type { ReactNode } from 'react';
import { Skin } from '@/custom-sites/skins';
import { siteFonts } from '@/features/site/fonts';
import { loadSite } from '@/features/site/load-site';
import { customSiteOf } from '@/lib/site';
import { siteLook } from '@/lib/site-look';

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
  const facts = site && site.state !== 'MOVED' ? site : null;
  const custom = customSiteOf(facts);
  const look =
    facts?.state === 'LIVE'
      ? facts.content
      : ({ design: 'sunrise', palette: 'brand' } as const);
  return (
    <html
      lang={lang as SiteLanguage}
      data-design={custom ?? look.design}
      className={siteFonts}
      style={
        custom
          ? undefined
          : siteLook(look, facts?.organization.brandColor ?? null)
      }
    >
      <body>
        <Skin name={custom}>{children}</Skin>
      </body>
    </html>
  );
}
