import type { SiteDesign, SiteLanguage } from '@qms/types';
import {
  Anek_Devanagari,
  Baloo_2,
  Martel,
  Martel_Sans,
  Mukta,
} from 'next/font/google';
import type { ReactNode } from 'react';
import { loadSite } from '@/features/site/load-site';
import { siteColors } from '@/lib/utils';
import '@/features/site/site.css';

// Each family has Latin and Devanagari. A design uses one or two of them, so
// none is preloaded and the browser only fetches those.
const anek = Anek_Devanagari({ preload: false, variable: '--font-anek' });
const martel = Martel({
  preload: false,
  weight: ['400', '700'],
  variable: '--font-martel',
});
const martelSans = Martel_Sans({
  preload: false,
  weight: ['400', '700'],
  variable: '--font-martel-sans',
});
const baloo = Baloo_2({ preload: false, variable: '--font-baloo' });
const mukta = Mukta({
  preload: false,
  weight: ['400', '600'],
  variable: '--font-mukta',
});
const fonts = [anek, martel, martelSans, baloo, mukta]
  .map(({ variable }) => variable)
  .join(' ');

const designColors: Record<SiteDesign, string> = {
  signboard: '#0a4da2',
  letterhead: '#1f5a4c',
  courtyard: '#a3386c',
};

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
  return (
    <html
      lang={lang as SiteLanguage}
      data-design={design}
      className={fonts}
      style={siteColors(
        site?.organization.brandColor ?? null,
        designColors[design],
      )}
    >
      <body>{children}</body>
    </html>
  );
}
