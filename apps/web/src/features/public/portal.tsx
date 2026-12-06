'use client';

import type { BusinessCategory } from '@qms/types';
import {
  Activity,
  ArrowBigRight,
  BellRing,
  Car,
  CheckCheck,
  CircleCheck,
  CirclePause,
  CircleX,
  Clock,
  ClockAlert,
  Copy,
  Info,
  Lock,
  MapPin,
  MapPinCheck,
  Megaphone,
  Navigation,
  Phone,
  RefreshCw,
  Shuffle,
  SkipForward,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { Est } from '@/components/kit';
import { Avatar } from '@/components/ui';
import { CheckInBadge, SessionBadge } from '@/features/sample/badges';
import {
  categoryTerms,
  sampleOrg,
  type SampleOrg,
} from '@/features/sample/data';
import { useToast } from '@/providers/query-provider';

// ponytail: the public booking API doesn't exist yet; the business is inferred from its slug and shown with sample data.
function usePortal(slug: string) {
  const category: BusinessCategory = /salon|spa|style|beauty/.test(slug)
    ? 'BEAUTY_AND_WELLNESS'
    : /clinic|care|dental|health|hospital/.test(slug)
      ? 'HEALTHCARE'
      : 'OTHER';
  const [customer, provider, service] = categoryTerms[category];
  const name = slug
    .split('-')
    .map((w) => (w === 'and' ? '&' : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
  return {
    org: sampleOrg(category),
    name,
    terms: { customer, provider, service },
  };
}

const waits = ['15–25', '30–45', '5–10', '20–30'];

function Shell({
  slug,
  children,
  bar,
  top,
}: {
  slug: string;
  children: ReactNode;
  bar?: ReactNode;
  top?: ReactNode;
}) {
  const { org, name } = usePortal(slug);
  return (
    <div className="cx-wrap" style={{ ['--brand' as string]: org.brand }}>
      {top}
      <div className="cx">
        <header className="cx-head">
          <Avatar name={name} />
          <div className="grow">
            <strong style={{ fontSize: 17 }}>{name}</strong>
            <small>
              {org.branch}, {org.city}
            </small>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="cx-body">
          {children}
        </main>
        {bar && <div className="cx-bar">{bar}</div>}
        <footer className="cx-foot">Powered by QMS</footer>
      </div>
    </div>
  );
}

function Availability({ onBreak }: { onBreak: boolean }) {
  return onBreak ? (
    <span className="badge badge-warning">On a short break</span>
  ) : (
    <span className="badge badge-success">Available</span>
  );
}

export function CustomerHome({ slug }: { slug: string }) {
  const { org, terms } = usePortal(slug);
  return (
    <Shell
      slug={slug}
      bar={
        <Link className="btn btn-brand btn-block" href={`/c/${slug}/book`}>
          Join queue
        </Link>
      }
    >
      <section className="stack-small">
        <div className="row">
          <SessionBadge status="open" />
          <span className="small muted">Open now until 13:00</span>
        </div>
        <h1>Join the queue from your phone</h1>
        <p className="muted">
          Get a token now and wait wherever you like. We’ll send updates on
          WhatsApp.
        </p>
      </section>
      <section className="card card-body stack-small">
        <div className="row">
          <MapPin aria-hidden="true" />
          <span className="small">{org.address}</span>
        </div>
        <div className="row">
          <Phone aria-hidden="true" />
          <a className="small" href={`tel:${org.phone.replace(/\s/g, '')}`}>
            {org.phone}
          </a>
        </div>
        <div className="row">
          <Clock aria-hidden="true" />
          <span className="small">{org.hours}</span>
        </div>
      </section>
      <section className="stack-small" aria-labelledby="svc-h">
        <h2 id="svc-h">{terms.service}s</h2>
        {org.services.map((s, i) => (
          <div className="opt opt-static" key={s.name}>
            <div className="grow">
              <strong>{s.name}</strong>
              <div className="small muted">{s.description}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="strong num">{waits[i]} min</div>
              <div className="xsmall muted">est. wait</div>
            </div>
          </div>
        ))}
      </section>
      <section className="stack-small" aria-labelledby="pr-h">
        <h2 id="pr-h">{terms.provider}s today</h2>
        {org.providers.map((p) => (
          <div className="opt opt-static" key={p.id}>
            <Avatar name={p.name} />
            <div className="grow">
              <strong>{p.name}</strong>
              <div className="small muted">{p.spec}</div>
            </div>
            <Availability onBreak={p.onBreak} />
          </div>
        ))}
      </section>
      <p className="xsmall muted">
        Waiting times are estimates and can change.
      </p>
    </Shell>
  );
}

type Booking = {
  service?: string;
  provider?: string;
  name?: string;
  mobile?: string;
  consent?: boolean;
};

function summary(org: SampleOrg, d: Booking) {
  return {
    service: d.service ?? org.services[0].name,
    provider:
      org.providers.find((p) => p.id === d.provider)?.name ?? 'First available',
  };
}

export function BookingFlow({ slug }: { slug: string }) {
  const { org, terms } = usePortal(slug);
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Booking>({ consent: true });
  const [error, setError] = useState('');
  const titles = [
    `Choose a ${terms.service.toLowerCase()}`,
    `Choose a ${terms.provider.toLowerCase()}`,
    'Your details',
    'Check and confirm',
  ];
  const chosen = summary(org, d);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next: Booking = { ...d, ...(Object.fromEntries(form) as Booking) };
    if (step === 2) {
      next.consent = form.get('consent') === 'on';
      if (!next.name?.trim())
        return setError('Enter your name so staff can call you.');
      if ((next.mobile ?? '').replace(/\D/g, '').length !== 10)
        return setError('Enter your 10-digit mobile number.');
    }
    setError('');
    setD(next);
    if (step < 3) return setStep(step + 1);
    router.push(
      `/c/${slug}/confirmed?${new URLSearchParams({ service: chosen.service, provider: chosen.provider })}`,
    );
  }

  return (
    <Shell
      slug={slug}
      bar={
        <>
          <button className="btn btn-brand btn-block" form="book-form">
            {step === 3 ? 'Confirm token' : 'Continue'}
          </button>
          {step ? (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => setStep(step - 1)}
            >
              Back
            </button>
          ) : (
            <Link className="btn btn-ghost btn-block" href={`/c/${slug}`}>
              Back
            </Link>
          )}
        </>
      }
    >
      <div className="stack-small">
        <div className="steps-dots" aria-hidden="true">
          {titles.map((t, i) => (
            <span key={t} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <span className="small muted">Step {step + 1} of 4</span>
        <h1>{titles[step]}</h1>
      </div>
      <form
        id="book-form"
        className="stack-small"
        noValidate
        onSubmit={submit}
        key={step}
      >
        {step === 0 && (
          <>
            <p className="small muted row">
              <MapPin aria-hidden="true" />
              {org.branch} is the only open branch, so we skipped choosing a
              branch.
            </p>
            <fieldset
              className="stack-small"
              style={{ border: 0, padding: 0, margin: 0 }}
            >
              <legend className="sr-only">{terms.service}</legend>
              {org.services.map((s, i) => (
                <label className="opt" key={s.name}>
                  <input
                    type="radio"
                    name="service"
                    value={s.name}
                    defaultChecked={
                      (d.service ?? org.services[0].name) === s.name
                    }
                  />
                  <div className="grow">
                    <strong>{s.name}</strong>
                    <div className="small muted">{s.description}</div>
                  </div>
                  <div className="num small">{waits[i]} min</div>
                </label>
              ))}
            </fieldset>
          </>
        )}
        {step === 1 && (
          <fieldset
            className="stack-small"
            style={{ border: 0, padding: 0, margin: 0 }}
          >
            <legend className="sr-only">{terms.provider}</legend>
            <label className="opt">
              <input
                type="radio"
                name="provider"
                value="any"
                defaultChecked={(d.provider ?? 'any') === 'any'}
              />
              <span className="avatar">
                <Shuffle aria-hidden="true" />
              </span>
              <div className="grow">
                <strong>First available</strong>
                <div className="small muted">Usually the shortest wait</div>
              </div>
              <div className="num small">15–25 min</div>
            </label>
            {org.providers.map((p, i) => (
              <label className="opt" key={p.id}>
                <input
                  type="radio"
                  name="provider"
                  value={p.id}
                  defaultChecked={d.provider === p.id}
                />
                <Avatar name={p.name} />
                <div className="grow">
                  <strong>{p.name}</strong>
                  <div className="small muted">
                    {p.spec} · {[4, 2, 6][i]} waiting
                  </div>
                  {p.onBreak && (
                    <div className="xsmall" style={{ color: 'var(--warning)' }}>
                      On a short break
                    </div>
                  )}
                </div>
                <div className="num small">
                  {['25–35', '15–25', '40–55'][i]} min
                </div>
              </label>
            ))}
          </fieldset>
        )}
        {step === 2 && (
          <>
            <div className="field">
              <label htmlFor="b-name">Full name</label>
              <input
                className="input"
                id="b-name"
                name="name"
                autoComplete="name"
                required
                defaultValue={d.name}
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="b-mobile">Mobile number</label>
              <div className="input-group">
                <span className="addon">+91</span>
                <input
                  className="input"
                  id="b-mobile"
                  name="mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  required
                  defaultValue={d.mobile}
                />
              </div>
              <p className="field-hint">
                We’ll only use this for queue updates.
              </p>
            </div>
            <label className="check">
              <input
                type="checkbox"
                name="consent"
                defaultChecked={d.consent}
              />
              Send me queue updates on WhatsApp
            </label>
            <p className="xsmall muted">
              The business sees your name and number. QMS deletes them 30 days
              after your visit.
            </p>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <dl className="card review-list card-body">
              {[
                ['Branch', org.branch],
                [terms.service, chosen.service],
                [terms.provider, chosen.provider],
                ['Name', d.name],
                ['Mobile', `+91 ${d.mobile}`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className="strong">{v}</dd>
                </div>
              ))}
              <div>
                <dt>
                  Estimated wait <Est />
                </dt>
                <dd className="strong">25–35 min</dd>
              </div>
            </dl>
            <p className="small muted">
              Waiting times are estimates and may change if the queue moves
              faster or slower.
            </p>
          </>
        )}
      </form>
    </Shell>
  );
}

function CancelToken({ onCancelled }: { onCancelled: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ color: 'var(--danger)' }}
        onClick={() => setOpen(true)}
      >
        <CircleX />
        Cancel token
      </button>
      {open && (
        <ConfirmDialog
          title="Cancel your token?"
          text="You’ll lose your place in the queue. You can book again if the queue is still open."
          confirm="Cancel token"
          danger
          onConfirm={() => {
            setOpen(false);
            onCancelled();
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

const sampleToken = '7Kq2xR9m';

export function TokenConfirmed({ slug }: { slug: string }) {
  const { org, terms } = usePortal(slug);
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const track = `/t/${sampleToken}?${new URLSearchParams({ org: slug })}`;
  return (
    <Shell
      slug={slug}
      bar={
        <Link className="btn btn-brand btn-block" href={track}>
          Track my token
        </Link>
      }
    >
      <div className="track-hero">
        <span className="badge badge-success">
          <CircleCheck aria-hidden="true" />
          Token confirmed
        </span>
        <span className="small muted">Your token</span>
        <span className="token-no xl">{org.prefix}-024</span>
        <strong>{params.get('provider') ?? 'First available'}</strong>
        <span className="small muted">
          {params.get('service') ?? org.services[0].name}
        </span>
      </div>
      <dl className="track-meta">
        <div>
          <dt>Position</dt>
          <dd>5th</dd>
        </div>
        <div>
          <dt>
            Estimated wait <Est />
          </dt>
          <dd>25–35 min</dd>
        </div>
        <div>
          <dt>Booked</dt>
          <dd style={{ fontSize: 16 }}>6 Dec, 09:58</dd>
        </div>
        <div>
          <dt>WhatsApp</dt>
          <dd style={{ fontSize: 16, color: 'var(--success)' }}>
            <CheckCheck aria-hidden="true" /> Sent
          </dd>
        </div>
      </dl>
      <div className="alert alert-info">
        <Info aria-hidden="true" />
        <div>
          <strong>Waiting times are estimates</strong>
          <p>
            We’ll message you on WhatsApp when 5 {terms.customer.toLowerCase()}s
            are ahead and again when you’re next.
          </p>
        </div>
      </div>
      <div className="grid-2">
        <button
          type="button"
          className="btn"
          onClick={async () => {
            await navigator.clipboard.writeText(
              new URL(track, window.location.origin).toString(),
            );
            toast('Tracking link copied');
          }}
        >
          <Copy />
          Copy link
        </button>
        <a
          className="btn"
          href={`https://maps.google.com/?q=${encodeURIComponent(org.address)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Navigation />
          Directions
        </a>
      </div>
      <CancelToken
        onCancelled={() => router.push(`${track}&state=cancelled`)}
      />
    </Shell>
  );
}

type TrackState = [
  tone: string,
  icon: LucideIcon,
  title: string,
  message: string,
  ahead: number | null,
  wait: string,
];
const trackStates: Record<string, TrackState> = {
  waiting: [
    'muted',
    Clock,
    'You’re in the queue',
    'We’ll message you when your turn gets close. You don’t need to stay on this page.',
    9,
    '45–60 min',
  ],
  approaching: [
    'approach',
    BellRing,
    'Your turn is approaching',
    '4 people are ahead of you. Please start making your way back.',
    4,
    '25–35 min',
  ],
  next: [
    'approach',
    ArrowBigRight,
    'You’re next',
    'Please check in at reception now if you haven’t already.',
    1,
    'Under 10 min',
  ],
  called: [
    'called',
    Megaphone,
    'It’s your turn',
    'Please go to {room} now. Show this screen if asked.',
    0,
    'Now',
  ],
  checked_in: [
    'muted',
    MapPinCheck,
    'You’re checked in',
    'Reception knows you’re here. Please stay nearby.',
    3,
    '15–25 min',
  ],
  in_service: [
    'done',
    Activity,
    'You’re being served',
    'Your appointment with {provider} has started.',
    0,
    '—',
  ],
  paused: [
    'muted',
    CirclePause,
    'The queue is paused',
    'The queue is temporarily on hold. Your place is kept and we’ll message you when it resumes.',
    4,
    'Paused',
  ],
  delayed: [
    'approach',
    ClockAlert,
    'The queue is running late',
    'Estimates have increased by about 15 minutes. Sorry for the wait.',
    4,
    '40–50 min',
  ],
  skipped: [
    'bad',
    SkipForward,
    'You missed your turn',
    'You were called but weren’t at reception. Tell reception you’re here and they can put you back in the queue.',
    null,
    '—',
  ],
  no_show: [
    'bad',
    UserX,
    'Token expired',
    'You weren’t there within 10 minutes of being called, so your token was closed. You can book a new one.',
    null,
    '—',
  ],
  cancelled: [
    'bad',
    CircleX,
    'Token cancelled',
    'Your token was cancelled. You can book again if the queue is open.',
    null,
    '—',
  ],
  completed: [
    'done',
    CircleCheck,
    'All done',
    'Thank you for visiting. You can close this page.',
    null,
    '—',
  ],
};

export function TokenTracking() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const slug = params.get('org') ?? 'city-care-clinic';
  const { org } = usePortal(slug);
  const key = Object.hasOwn(trackStates, params.get('state') ?? '')
    ? (params.get('state') as string)
    : 'waiting';
  const [tone, Icon, title, message, ahead, wait] = trackStates[
    key
  ] as TrackState;
  const provider = org.providers[0];
  const closed = ahead === null;
  const called = key === 'called';
  const go = (to: string) =>
    router.replace(`?${new URLSearchParams({ org: slug, state: to })}`, {
      scroll: false,
    });
  const chips = (
    <div
      className="state-chips"
      role="group"
      aria-label="Sample: preview tracking state"
    >
      {Object.keys(trackStates).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={key === k}
          onClick={() => go(k)}
        >
          {k.replace('_', ' ')}
        </button>
      ))}
    </div>
  );
  return (
    <Shell
      slug={slug}
      top={chips}
      bar={
        !closed && !['called', 'in_service', 'checked_in'].includes(key) ? (
          <>
            <button
              type="button"
              className="btn btn-brand btn-block"
              onClick={() => go('checked_in')}
            >
              <MapPinCheck />
              I’ve arrived, check me in
            </button>
            {key === 'waiting' && (
              <button
                type="button"
                className="btn btn-block"
                onClick={() =>
                  toast('Reception has been told you’re on your way.')
                }
              >
                <Car />
                I’m on my way
              </button>
            )}
          </>
        ) : undefined
      }
    >
      <div
        className={`track-hero tone-${tone}`}
        role="status"
        aria-live="polite"
      >
        <span className="row strong">
          <Icon aria-hidden="true" />
          {title}
        </span>
        <span className="small" style={{ opacity: 0.8 }}>
          Your token
        </span>
        <span className="token-no xl">{org.prefix}-024</span>
        <p className="small" style={{ maxWidth: '34ch' }}>
          {message
            .replace('{room}', provider.room)
            .replace('{provider}', provider.name)}
        </p>
        {called && (
          <strong style={{ fontSize: 22 }}>
            {provider.room} · {provider.name}
          </strong>
        )}
      </div>
      {!closed && !called && (
        <>
          <dl className="track-meta">
            <div>
              <dt>Now serving</dt>
              <dd>{org.prefix}-019</dd>
            </div>
            <div>
              <dt>Ahead of you</dt>
              <dd>{ahead}</dd>
            </div>
            <div>
              <dt>
                Estimated wait <Est />
              </dt>
              <dd>{wait}</dd>
            </div>
            <div>
              <dt>Queue</dt>
              <dd style={{ fontSize: 16 }}>
                <SessionBadge status={key === 'paused' ? 'paused' : 'open'} />
              </dd>
            </div>
          </dl>
          <div>
            <div className="row between small">
              <span>Progress</span>
              <span className="muted num">{10 - (ahead ?? 0)} of 10</span>
            </div>
            <div
              className="progress"
              role="progressbar"
              aria-label="Queue progress"
              aria-valuenow={(10 - (ahead ?? 0)) * 10}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span
                style={{
                  width: `${(10 - (ahead ?? 0)) * 10}%`,
                  background: 'var(--brand)',
                }}
              />
            </div>
          </div>
        </>
      )}
      {!closed && (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <CheckInBadge
            checkedIn={['checked_in', 'called', 'in_service', 'next'].includes(
              key,
            )}
          />
          <span className="badge badge-outline">
            <CheckCheck aria-hidden="true" />
            WhatsApp updates on
          </span>
        </div>
      )}
      <p className="xsmall muted row">
        <RefreshCw aria-hidden="true" />
        Updated a few seconds ago ·
        <button
          type="button"
          className="text-link"
          onClick={() => toast('Queue status refreshed.')}
        >
          Refresh
        </button>
      </p>
      {!closed && key !== 'in_service' && (
        <>
          <div className="grid-2">
            <a
              className="btn"
              href={`https://maps.google.com/?q=${encodeURIComponent(org.address)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation />
              Directions
            </a>
            <a className="btn" href={`tel:${org.phone.replace(/\s/g, '')}`}>
              <Phone />
              Call
            </a>
          </div>
          <CancelToken onCancelled={() => go('cancelled')} />
        </>
      )}
      {closed && key !== 'completed' && (
        <Link className="btn btn-brand btn-block" href={`/c/${slug}`}>
          Book a new token
        </Link>
      )}
      <p className="xsmall muted row" style={{ justifyContent: 'center' }}>
        <Lock aria-hidden="true" />
        Private link. Other people’s details are never shown.
      </p>
    </Shell>
  );
}
