'use client';

import type { LiveSite, SiteLanguage } from '@qms/types';
import { useEffect, useLayoutEffect, useState, type MouseEvent } from 'react';
import { Skin } from '@/custom-sites/skins';
import { customSiteOf, siteView } from '@/lib/site';
import { siteLook } from '@/lib/site-look';
import { MissingPage, SitePageView } from './site-page';

/** Where a visitor would be on the site. */
export type SitePlace = { lang: SiteLanguage; path: string[] };
/** What the editor sends to the frame. */
export type PreviewContent = SitePlace & {
  site: LiveSite;
  booking: string | null;
};
/** What the frame sends back: it can show something, or a link was used. */
export type PreviewReply = { ready: true } | { go: SitePlace };

const reply = (message: PreviewReply) =>
  window.parent.postMessage(message, window.location.origin);

function placeOf(href: string): SitePlace {
  const path = href.split(/[/?#]/).filter(Boolean);
  const lang = path[0] === 'mr' || path[0] === 'hi' ? path[0] : 'en';
  return { lang, path: lang === 'en' ? path : path.slice(1) };
}

/** Shows an unpublished site. Only the editor that opened the frame can fill it. */
export function PreviewFrame() {
  const [content, setContent] = useState<PreviewContent>();
  useEffect(() => {
    function receive({ origin, source, data }: MessageEvent) {
      if (
        origin === window.location.origin &&
        source === window.parent &&
        data?.site
      )
        setContent(data as PreviewContent);
    }
    window.addEventListener('message', receive);
    reply({ ready: true });
    return () => window.removeEventListener('message', receive);
  }, []);

  const { design, palette } = content?.site.content ?? {};
  const custom = customSiteOf(content?.site ?? null);
  const color = content?.site.organization.brandColor ?? null;
  const lang = content?.lang ?? 'en';
  useLayoutEffect(() => {
    if (!design) return;
    const root = document.documentElement;
    root.lang = lang;
    root.dataset.design = custom ?? design;
    // Each design has its own colours, so the last one's are taken out.
    root.removeAttribute('style');
    if (custom) return;
    for (const [name, value] of Object.entries(
      siteLook({ design, palette }, color),
    ))
      root.style.setProperty(name, String(value));
  }, [custom, design, palette, color, lang]);

  const address = content && [lang, ...content.path].join('/');
  useEffect(() => {
    // Not returned: newer browsers answer with a promise.
    window.scrollTo(0, 0);
  }, [address]);

  const view = content && siteView(content.site, lang, content.path);
  const redirect = view?.kind === 'redirect' ? view.to : undefined;
  useEffect(() => {
    if (redirect) reply({ go: placeOf(redirect) });
  }, [redirect]);

  if (!content || !view || view.kind === 'redirect') return null;

  function follow(event: MouseEvent) {
    const href = (event.target as Element).closest('a')?.getAttribute('href');
    if (!href || href.startsWith('#')) return;
    event.preventDefault();
    // Phone numbers, maps and booking do nothing in a preview.
    if (href.startsWith('/')) reply({ go: placeOf(href) });
  }

  return (
    <div style={{ display: 'contents' }} onClickCapture={follow}>
      <Skin name={custom}>
        {view.kind === 'missing' ? (
          <MissingPage site={content.site} lang={lang} />
        ) : (
          <SitePageView
            view={view}
            site={content.site}
            lang={lang}
            booking={content.booking}
          />
        )}
      </Skin>
    </div>
  );
}
