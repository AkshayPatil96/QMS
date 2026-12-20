'use client';

import type { PublicDisplayQueue, PublicDisplaySnapshot } from '@qms/types';
import { Clock, Monitor, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { tokenAnnouncement } from '@/lib/presentation';
import { brandStyle } from '@/lib/utils';
import {
  BookingQr,
  bookingHref,
  unusableLink,
  usePublicSnapshot,
} from './public-queue-ui';

const labels = { OPEN: 'Open', PAUSED: 'Paused', CLOSED: 'Closed' };
const idle = {
  OPEN: 'Waiting for the next call',
  PAUSED: 'Queue paused',
  CLOSED: 'Queue closed',
};
const soundKey = 'qms-display-sound';

type Call = PublicDisplayQueue['serving'][number] & { key: string };

// Browsers only allow speech after someone taps the page, so the display
// remembers the choice but staff tap once after each reload.
function useAnnouncer(serving?: Call[]) {
  const [supported, setSupported] = useState(false);
  const [sound, setSound] = useState(false);
  const called = useRef<Set<string>>(undefined);

  useEffect(() => {
    const restore = () => {
      if (!('speechSynthesis' in window)) return;
      setSupported(true);
      setSound(localStorage.getItem(soundKey) === 'on');
    };
    restore();
  }, []);

  const speak = useCallback((text: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-IN';
    utterance.rate = 0.9;
    utterance.onerror = ({ error }) => {
      if (error === 'not-allowed') setSound(false);
    };
    window.speechSynthesis.speak(utterance);
  }, []);

  useEffect(() => {
    if (!serving) return;
    const before = called.current;
    called.current = new Set(
      serving.filter(({ status }) => status === 'CALLED').map(({ key }) => key),
    );
    // The first snapshot only records what is already on screen.
    if (!before || !sound) return;
    for (const token of serving)
      if (token.status === 'CALLED' && !before.has(token.key))
        speak(tokenAnnouncement(token.displayLabel, token.providerLabel));
  }, [serving, sound, speak]);

  const toggle = () => {
    const next = !sound;
    setSound(next);
    localStorage.setItem(soundKey, next ? 'on' : 'off');
    window.speechSynthesis.cancel();
    if (next) speak('Announcements on.');
  };
  return { supported, sound, toggle };
}

export function ReceptionDisplay() {
  const { snapshot, enabled, ready } =
    usePublicSnapshot<PublicDisplaySnapshot>('display');
  const [time, setTime] = useState<number>();
  useEffect(() => {
    const update = () => setTime(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const unavailable = ready && (!enabled || unusableLink(snapshot.error));
  const data = unavailable ? undefined : snapshot.data;
  const stale = snapshot.isError || snapshot.fetchStatus === 'paused';
  const single = data?.queues.length === 1 ? data.queues[0] : undefined;
  // Two queues can share a token prefix, so calls are keyed by queue too. A
  // branch screen names the queue when no provider is set.
  const calls = useMemo(
    () =>
      data?.queues.flatMap((queue) =>
        queue.serving.map((token) => ({
          ...token,
          key: `${queue.id}:${token.displayLabel}`,
          providerLabel:
            token.providerLabel ?? (data.queues.length > 1 ? queue.name : null),
        })),
      ),
    [data],
  );
  const announcer = useAnnouncer(calls);
  return (
    <main
      id="main-content"
      className="tv"
      aria-label="Reception display"
      style={brandStyle(data?.brandColor)}
    >
      <header className="tv-head">
        {data?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- logos are arbitrary external URLs
          <img className="tv-logo tv-logo-img" src={data.logoUrl} alt="" />
        ) : (
          <span className="tv-logo">
            <Monitor aria-hidden="true" />
          </span>
        )}
        <div>
          <h1>{data?.organizationName ?? 'Queue display'}</h1>
          {data && (
            <p className="tv-sub">
              {single ? `${data.branchName} · ${single.name}` : data.branchName}
            </p>
          )}
        </div>
        {single && (
          <span
            className={`badge tv-status ${single.status === 'OPEN' ? 'badge-success' : 'badge-warning'}`}
          >
            {labels[single.status]}
          </span>
        )}
        {data && time && (
          <div className="tv-clock">
            <Clock aria-hidden="true" />
            <b>
              {new Intl.DateTimeFormat(undefined, {
                timeZone: data.timezone,
                hour: 'numeric',
                minute: '2-digit',
              }).format(time)}
            </b>
          </div>
        )}
        {data && announcer.supported && (
          <button
            type="button"
            className="btn tv-sound"
            aria-pressed={announcer.sound}
            onClick={announcer.toggle}
          >
            {announcer.sound ? (
              <Volume2 aria-hidden="true" />
            ) : (
              <VolumeX aria-hidden="true" />
            )}
            {announcer.sound ? 'Sound on' : 'Turn on sound'}
          </button>
        )}
      </header>
      {data && stale && (
        <p className="tv-alert" role="status">
          Connection interrupted. Showing the last update.
        </p>
      )}
      {single && data ? (
        <div className="tv-main live-tv-main">
          <section
            aria-label="Current tokens"
            className={`live-tv-calls${single.serving.length > 1 ? ' live-tv-multiple' : ''}`}
          >
            {single.serving.length ? (
              single.serving.map((token) => (
                <article className="tv-now" key={token.displayLabel}>
                  <span className="tv-now-label">
                    {token.status === 'CALLED' ? 'Now calling' : 'In service'}
                  </span>
                  <strong className="tv-now-token">{token.displayLabel}</strong>
                  <span className="tv-room">
                    {token.providerLabel ?? 'Reception'}
                  </span>
                </article>
              ))
            ) : (
              <article className="tv-now">
                <span className="tv-now-label">{idle[single.status]}</span>
              </article>
            )}
          </section>
          <aside className="tv-next">
            <h2>Up next</h2>
            {single.upcoming.length ? (
              single.upcoming.map((label) => (
                <div key={label} className="tv-next-item">
                  {label}
                </div>
              ))
            ) : (
              <p className="tv-sub">No tokens ready to call</p>
            )}
            {data.booking && (
              <div className="tv-qr">
                <BookingQr
                  href={bookingHref(data.booking.slug, data.booking, true)}
                  size={144}
                />
                <p>Scan to join the queue</p>
              </div>
            )}
          </aside>
        </div>
      ) : data ? (
        <>
          <div className="tv-board">
            {data.queues.length ? (
              data.queues.map((queue) => (
                <section
                  key={queue.id}
                  className="tv-lane"
                  aria-label={queue.name}
                >
                  <header className="tv-lane-head">
                    <h2>{queue.name}</h2>
                    <span
                      className={`badge ${queue.status === 'OPEN' ? 'badge-success' : 'badge-warning'}`}
                    >
                      {labels[queue.status]}
                    </span>
                  </header>
                  {queue.serving.length ? (
                    queue.serving.slice(0, 2).map((token) => (
                      <article className="tv-now" key={token.displayLabel}>
                        <span className="tv-now-label">
                          {token.status === 'CALLED'
                            ? 'Now calling'
                            : 'In service'}
                        </span>
                        <strong className="tv-now-token">
                          {token.displayLabel}
                        </strong>
                        {token.providerLabel && (
                          <span className="tv-room">{token.providerLabel}</span>
                        )}
                      </article>
                    ))
                  ) : (
                    <article className="tv-now">
                      <span className="tv-now-label">{idle[queue.status]}</span>
                    </article>
                  )}
                  <div className="tv-lane-next">
                    <span className="tv-sub">Up next</span>
                    {queue.upcoming.length ? (
                      queue.upcoming.slice(0, 3).map((label) => (
                        <div key={label} className="tv-next-item">
                          {label}
                        </div>
                      ))
                    ) : (
                      <p className="tv-sub">None ready</p>
                    )}
                  </div>
                </section>
              ))
            ) : (
              <section className="tv-now" role="status">
                <span className="tv-now-label">
                  No queues are running at this branch.
                </span>
              </section>
            )}
          </div>
          {data.booking && (
            <footer className="tv-foot">
              <BookingQr
                href={bookingHref(data.booking.slug, data.booking, true)}
                size={88}
              />
              <p>Scan to join a queue at {data.branchName}</p>
            </footer>
          )}
        </>
      ) : (
        <div className="tv-main">
          <section className="tv-now" role="status">
            <span className="tv-now-label">
              {unavailable
                ? 'This display link is unavailable. Ask the clinic for a new link.'
                : stale
                  ? 'Connecting to the queue. The display will retry automatically.'
                  : 'Loading queue…'}
            </span>
          </section>
        </div>
      )}
    </main>
  );
}
