'use client';

import type { LiveSite, SiteLanguage } from '@qms/types';
import { useEffect, useRef, useState } from 'react';
import type {
  PreviewContent,
  PreviewReply,
  SitePlace,
} from '@/features/site/preview-frame';

/** The site as visitors would see it, drawn at `width` and scaled to fit. */
export function SitePreview({
  site,
  lang,
  path,
  width,
  title,
  onGo,
}: {
  site: LiveSite;
  lang: SiteLanguage;
  path: string[];
  width: number;
  title: string;
  /** Called when a link in the preview is used. Without it links do nothing. */
  onGo?: (place: SitePlace) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize(entry.contentRect);
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function receive({ origin, source, data }: MessageEvent) {
      if (
        origin !== window.location.origin ||
        source !== frame.current?.contentWindow
      )
        return;
      const reply = data as PreviewReply;
      if ('ready' in reply) setLoads((count) => count + 1);
      else if ('go' in reply) onGo?.(reply.go);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onGo]);

  const address = path.join('/');
  useEffect(() => {
    if (!loads) return;
    const content: PreviewContent = {
      site,
      lang,
      path: address.split('/').filter(Boolean),
      booking: `${window.location.origin}/c/${site.organization.slug}`,
    };
    frame.current?.contentWindow?.postMessage(content, window.location.origin);
  }, [loads, site, lang, address]);

  const scale = size.width ? Math.min(1, size.width / width) : 1;
  return (
    <div className="site-frame" ref={box} style={{ maxWidth: width }}>
      <iframe
        ref={frame}
        title={title}
        src="/site-preview"
        style={{
          width,
          height: size.height / scale,
          transform: `scale(${scale})`,
        }}
      />
    </div>
  );
}
