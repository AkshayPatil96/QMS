'use client';

import type { PublicDisplaySnapshot } from '@qms/types';
import { Clock, Monitor, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { tokenAnnouncement } from '@/lib/presentation';
import {
  BookingQr,
  bookingHref,
  unusableLink,
  usePublicSnapshot,
} from './public-queue-ui';

const labels = { OPEN: 'Open', PAUSED: 'Paused', CLOSED: 'Closed' };
const soundKey = 'qms-display-sound';

// Browsers only allow speech after someone taps the page, so the display
// remembers the choice but staff tap once after each reload.
function useAnnouncer(serving?: PublicDisplaySnapshot['serving']) {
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
      serving
        .filter(({ status }) => status === 'CALLED')
        .map(({ displayLabel }) => displayLabel),
    );
    // The first snapshot only records what is already on screen.
    if (!before || !sound) return;
    for (const token of serving)
      if (token.status === 'CALLED' && !before.has(token.displayLabel))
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
  const announcer = useAnnouncer(data?.serving);
  return (
    <main id="main-content" className="tv" aria-label="Reception display">
      <header className="tv-head">
        <span className="tv-logo">
          <Monitor aria-hidden="true" />
        </span>
        <div>
          <h1>{data?.organizationName ?? 'Queue display'}</h1>
          {data && (
            <p className="tv-sub">
              {data.branchName} · {data.queueName}
            </p>
          )}
        </div>
        {data && (
          <span
            className={`badge tv-status ${data.status === 'OPEN' ? 'badge-success' : 'badge-warning'}`}
          >
            {labels[data.status]}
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
      {data ? (
        <div className="tv-main live-tv-main">
          <section
            aria-label="Current tokens"
            className={`live-tv-calls${data.serving.length > 1 ? ' live-tv-multiple' : ''}`}
          >
            {data.serving.length ? (
              data.serving.map((token) => (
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
                <span className="tv-now-label">
                  {data.status === 'CLOSED'
                    ? 'Queue closed'
                    : data.status === 'PAUSED'
                      ? 'Queue paused'
                      : 'Waiting for the next call'}
                </span>
              </article>
            )}
          </section>
          <aside className="tv-next">
            <h2>Up next</h2>
            {data.upcoming.length ? (
              data.upcoming.map((label) => (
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
                  href={bookingHref(
                    data.booking.slug,
                    data.booking.queueId,
                    true,
                  )}
                  size={144}
                />
                <p>Scan to join the queue</p>
              </div>
            )}
          </aside>
        </div>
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
