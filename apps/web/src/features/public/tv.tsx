'use client';

import type { BusinessCategory } from '@qms/types';
import { Clock, Coffee } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { QrCode } from '@/components/kit';
import { SessionBadge } from '@/features/sample/badges';
import { categoryLabels } from '@/lib/presentation';
import { useNow, useSampleQueue } from '@/features/sample/queue-store';

// ponytail: public display reads the sample queue; the display API (tokenised link, live updates) replaces it.
export function TvDisplay({ organizationId }: { organizationId: string }) {
  const params = useSearchParams();
  const layout = params.get('layout') === 'multi' ? 'multi' : 'single';
  const name = params.get('name') || 'Your business';
  const raw = params.get('category') ?? '';
  const category = Object.hasOwn(categoryLabels, raw)
    ? (raw as BusinessCategory)
    : undefined;
  const queue = useSampleQueue(organizationId, category);
  const now = useNow(1000);
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const first =
    queue.providers.find((p) => queue.serving(p.id)) ?? queue.providers[0];
  const late = queue.providers.find((p) => p.onBreak);
  const switchHref = (to: string) =>
    `?${new URLSearchParams({ ...Object.fromEntries(params), layout: to })}`;

  return (
    <main
      className="tv"
      id="main-content"
      aria-label={`Queue display for ${name}`}
    >
      <header className="tv-head">
        <span className="tv-logo" style={{ background: queue.org.brand }}>
          {name.slice(0, 1)}
        </span>
        <div>
          <div style={{ fontSize: '1.6em', fontWeight: 650 }}>{name}</div>
          <div className="tv-sub">{queue.org.branch}</div>
        </div>
        <span className="tv-status">
          <SessionBadge status={queue.session} />
        </span>
        <div className="tv-clock">
          <b>
            {now
              ? new Date(now).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '--:--'}
          </b>
          <span className="tv-sub">
            {now
              ? new Date(now).toLocaleDateString('en-GB', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })
              : ''}
          </span>
        </div>
      </header>
      <div>
        {layout === 'single' && late && (
          <div className="tv-alert">
            <Clock aria-hidden="true" />
            {late.short} is running about 15 minutes late. Thank you for your
            patience.
          </div>
        )}
        {layout === 'single' ? (
          <div className="tv-main">
            <section className="tv-now" aria-live="polite">
              <div className="tv-now-label">Now serving</div>
              <div className="tv-now-token">
                {queue.serving(first.id)?.no ?? '—'}
              </div>
              <div className="tv-room">
                {first.room} · {first.short}
              </div>
            </section>
            <section className="tv-next">
              <h2>Next</h2>
              {queue
                .waitingFor(first.id)
                .slice(0, 5)
                .map((t, i) => (
                  <div className="tv-next-item" key={t.no}>
                    {t.no}
                    <span>{i === 0 ? 'Please be ready' : ''}</span>
                  </div>
                ))}
            </section>
          </div>
        ) : (
          <div className="tv-grid" aria-live="polite">
            {queue.providers.map((p) => {
              const next = queue.waitingFor(p.id).slice(0, 3);
              return (
                <section className="tv-col" key={p.id}>
                  <div style={{ fontSize: '1.4em', fontWeight: 600 }}>
                    {p.short}
                  </div>
                  <div className="tv-room" style={{ fontSize: '1.2em' }}>
                    {p.room}
                  </div>
                  {p.onBreak ? (
                    <>
                      <div
                        className="tv-col-token"
                        style={{ color: '#64748b' }}
                      >
                        —
                      </div>
                      <div style={{ color: '#fbbf24', fontSize: '1.2em' }}>
                        <Coffee aria-hidden="true" /> On a short break
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="tv-col-token">
                        {queue.serving(p.id)?.no ?? '—'}
                      </div>
                      <div className="tv-sub">Now serving</div>
                    </>
                  )}
                  <div className="tv-col-next">
                    {next.length ? (
                      next.map((t) => <span key={t.no}>{t.no}</span>)
                    ) : (
                      <span className="tv-sub">No one waiting</span>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
      <footer className="tv-foot">
        <QrCode size={70} seed={3} />
        <div style={{ fontSize: '1.2em', lineHeight: 1.3 }}>
          <strong>Scan to join the queue</strong>
          <div className="tv-sub">/c/{slug}</div>
        </div>
        <div className="tv-ticker">
          <span>
            Please keep your phone on silent. · Track your token live from the
            link in your WhatsApp message. · Masks are available at reception.
          </span>
        </div>
      </footer>
      <nav className="tv-switch" aria-label="Display layout">
        <Link
          href={switchHref('single')}
          aria-current={layout === 'single' ? 'page' : undefined}
        >
          Single
        </Link>
        <Link
          href={switchHref('multi')}
          aria-current={layout === 'multi' ? 'page' : undefined}
        >
          Multiple
        </Link>
      </nav>
    </main>
  );
}
