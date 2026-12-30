'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type {
  PublicBookingConfirmation,
  PublicBookingListing,
} from '@qms/types';
import { publicBookingFormSchema } from '@qms/validation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleCheck, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { ApiError, publicApi } from '@/lib/api';
import { SpecialDayNotices } from '@/features/queue/opening-hours';
import {
  dayLabel,
  hoursSummary,
  openingLabel,
  rateCardHref,
  slotsLabel,
} from '@/lib/presentation';
import {
  CustomerShell,
  LinkField,
  useBrowserLocation,
} from './public-queue-ui';

type Fields = z.infer<typeof publicBookingFormSchema>;
type Offering = PublicBookingListing['offerings'][number];
type Intent = {
  key: string;
  offering: Offering;
  body: Fields & { queueId: string; sessionId: string; entryChannel?: 'QR' };
};

const availability = {
  OPEN: 'Open',
  CLOSED: 'Closed',
  PAUSED: 'Paused',
  FULL: 'Full',
  UNAVAILABLE: 'No one available',
  ONLINE_OFF: 'Online booking paused',
  ONLINE_FULL: 'Online slots full',
};

// Why a queue can't take a booking right now, and what to do instead.
const unavailable: Partial<
  Record<keyof typeof availability, [string, string]>
> = {
  PAUSED: [
    'This queue is paused for a moment',
    'Please check back shortly or visit the reception.',
  ],
  CLOSED: [
    'This queue is closed right now',
    'Please check back when it opens.',
  ],
  FULL: [
    'All tokens for this session are taken',
    'Please try another day or visit the reception.',
  ],
  UNAVAILABLE: [
    'No one is available to serve this queue',
    'Please check back later or visit the reception.',
  ],
};

function bookingKey() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // getRandomValues also works on a clinic's local HTTP network.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 15) | 64;
  bytes[8] = ((bytes[8] ?? 0) & 63) | 128;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function CustomerBooking({
  slug,
  preferredQueue,
  branch,
  fromQr,
}: {
  slug: string;
  preferredQueue?: string;
  /** A branch slug from a branch booking link. */
  branch?: string;
  fromQr?: boolean;
}) {
  const location = useBrowserLocation();
  const field = useId();
  const [selected, setSelected] = useState(preferredQueue ?? '');
  const sending = useRef(false);
  const base = `/public/organizations/${encodeURIComponent(slug)}`;
  const catalog = useQuery({
    queryKey: ['public', 'booking', slug],
    queryFn: ({ signal }) =>
      publicApi<PublicBookingListing>(`${base}/booking`, { signal }),
    refetchInterval: 15000,
    refetchOnWindowFocus: 'always',
  });
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Fields>({
    resolver: zodResolver(publicBookingFormSchema),
    defaultValues: {
      customerName: '',
      customerPhone: '',
      providerId: '',
      whatsapp: false,
    },
  });
  const agreed = useWatch({ control, name: 'whatsapp' });
  const booking = useMutation({
    mutationFn: async (request: Intent) => {
      const { body, key, offering } = request;
      const confirmation = await publicApi<PublicBookingConfirmation>(
        `${base}/bookings`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          body: {
            ...body,
            customerPhone: body.customerPhone || null,
            providerId: body.providerId || null,
          },
        },
      );
      return { confirmation, offering };
    },
    onSuccess({ confirmation }) {
      // Keep the private link in the address bar so a reload or bookmark finds it.
      window.history.replaceState(
        window.history.state,
        '',
        `#token=${confirmation.trackingCredential}`,
      );
    },
    onError(error) {
      if (error instanceof ApiError && error.status === 409) {
        void catalog.refetch();
      }
    },
    onSettled() {
      sending.current = false;
    },
  });
  const uncertain =
    booking.isError &&
    (!(booking.error instanceof ApiError) ||
      booking.error.status >= 500 ||
      booking.error.status === 429);
  const organization = catalog.data?.organization;
  const everyOffering = catalog.data?.offerings ?? [];
  // An unknown or emptied branch link falls back to every branch.
  const atBranch = everyOffering.filter((item) => item.branch.slug === branch);
  const offerings = atBranch.length ? atBranch : everyOffering;
  const groups = [...Map.groupBy(offerings, (item) => item.branch.id).values()];
  const offering =
    offerings.find(({ id }) => id === selected) ??
    (offerings.length === 1 && !selected ? offerings[0] : undefined);
  const intake =
    !catalog.isError &&
    offering?.availability === 'OPEN' &&
    Boolean(offering.sessionId);
  // Staff stopped online booking or its quota is taken; walk-ins continue,
  // so the form is hidden rather than shown disabled.
  const paused =
    offering?.availability === 'ONLINE_OFF' ||
    offering?.availability === 'ONLINE_FULL';
  const overridden =
    Boolean(offering?.sessionId) && offering?.availability !== 'ONLINE_OFF';
  const closedToday = offering?.schedule?.specialDays.some(
    (day) =>
      !day.slots.length &&
      dayLabel(day.date, offering.branch.timezone) === 'Today',
  );
  const labels = organization?.settings;
  const sender = catalog.data?.whatsapp;
  const savedToken = new URLSearchParams(location.split('#')[1]).get('token');

  function send(request: Intent) {
    if (sending.current) return;
    sending.current = true;
    booking.mutate(request);
  }

  return (
    <CustomerShell organization={organization} pending={catalog.isPending}>
      {booking.data ? (
        <section className="stack" aria-live="polite">
          <h1>Token confirmed</h1>
          <div className="token-card">
            <span className="badge badge-success">
              <CircleCheck aria-hidden="true" /> Joined the queue
            </span>
            <strong className="token-no md">
              {booking.data.confirmation.displayLabel}
            </strong>
            <span>
              {booking.data.offering.branch.name} ·{' '}
              {booking.data.offering.service.name}
            </span>
          </div>
          <p>
            Save your private link to follow your turn and see whether you need
            to check in.
            {booking.data.confirmation.whatsapp &&
              ' We will also send updates on WhatsApp.'}
          </p>
          <Link
            className="btn btn-primary btn-block"
            href={`/t#token=${booking.data.confirmation.trackingCredential}`}
          >
            Track my token
          </Link>
          {location && (
            <LinkField
              label="Private tracking link"
              value={
                new URL(
                  `/t#token=${booking.data.confirmation.trackingCredential}`,
                  location,
                ).href
              }
            />
          )}
        </section>
      ) : catalog.isPending ? (
        <LoadingState label="Loading booking availability…" />
      ) : !catalog.data ? (
        <section className="stack">
          <h1>
            {catalog.error instanceof ApiError && catalog.error.status === 404
              ? 'Online booking is unavailable'
              : 'Booking availability'}
          </h1>
          <ErrorState
            error={catalog.error}
            retry={() => void catalog.refetch()}
          />
        </section>
      ) : !everyOffering.length ? (
        <section className="stack">
          <h1>Online booking is unavailable</h1>
          <p className="muted">
            {organization?.name} isn’t taking online bookings right now. Please
            visit reception to get a token.
          </p>
          <Link className="text-link" href={rateCardHref(slug, { branch })}>
            Fees and doctors
          </Link>
        </section>
      ) : (
        <section className="stack">
          <div>
            <h1>Join the queue</h1>
            <p className="muted">
              {atBranch[0]
                ? `Get a token at ${atBranch[0].branch.name}.`
                : 'Get a token for the current session.'}
              {atBranch.length > 0 &&
                atBranch.length < everyOffering.length && (
                  <>
                    {' '}
                    <Link
                      className="text-link"
                      href={`/c/${encodeURIComponent(slug)}`}
                    >
                      See all branches
                    </Link>
                  </>
                )}
            </p>
            <Link className="text-link" href={rateCardHref(slug, { branch })}>
              Fees and doctors
            </Link>
          </div>
          {savedToken && (
            <div className="alert alert-info" role="status">
              <CircleCheck aria-hidden="true" />
              <div>
                <strong>You already booked a token on this page</strong>
                <p>
                  <Link href={`/t#token=${savedToken}`}>Track my token</Link>
                </p>
              </div>
            </div>
          )}
          {catalog.isError && (
            <ErrorState
              error={catalog.error}
              retry={() => void catalog.refetch()}
            />
          )}
          <form
            className="stack"
            noValidate
            onSubmit={(event) =>
              void handleSubmit((values) => {
                if (!intake || !offering?.sessionId || uncertain) return;
                const body: Intent['body'] = {
                  ...values,
                  // The box may be gone since it was ticked.
                  whatsapp: values.whatsapp && Boolean(sender),
                  providerId: offering.providers.some(
                    ({ id }) => id === values.providerId,
                  )
                    ? values.providerId
                    : '',
                  queueId: offering.id,
                  sessionId: offering.sessionId,
                  ...(fromQr &&
                    preferredQueue === offering.id && { entryChannel: 'QR' }),
                };
                send({ key: bookingKey(), offering, body });
              })(event)
            }
          >
            <fieldset
              className="stack queue-fields"
              disabled={booking.isPending || uncertain}
            >
              {offerings.length > 1 || !offering ? (
                <label className="field">
                  <span>
                    {labels?.serviceLabel ?? 'Service'}
                    {groups.length > 1 && ' and branch'}
                  </span>
                  <select
                    className="input"
                    value={offering?.id ?? ''}
                    onChange={(event) => {
                      setSelected(event.target.value);
                      setValue('providerId', '');
                    }}
                  >
                    <option value="">Choose a queue</option>
                    {groups.map((group) => {
                      // Queues taking bookings come first.
                      const options = group
                        .toSorted(
                          (a, b) =>
                            Number(b.availability === 'OPEN') -
                            Number(a.availability === 'OPEN'),
                        )
                        .map(({ id, service, availability: status }) => (
                          <option key={id} value={id}>
                            {service.name} ({availability[status]})
                          </option>
                        ));
                      return groups.length > 1 ? (
                        <optgroup
                          key={group[0]?.branch.id}
                          label={group[0]?.branch.name}
                        >
                          {options}
                        </optgroup>
                      ) : (
                        options
                      );
                    })}
                  </select>
                </label>
              ) : null}
              {offering && (
                <div className="card">
                  <div className="card-body stack-small">
                    <div className="row">
                      <strong>{offering.service.name}</strong>
                      <span
                        className={`badge ${intake ? 'badge-success' : 'badge-warning'}`}
                      >
                        {availability[offering.availability]}
                      </span>
                    </div>
                    <p className="row">
                      <MapPin aria-hidden="true" size={16} />{' '}
                      {offering.branch.name}
                    </p>
                    {offering.branch.addressLine1 && (
                      <p className="muted">
                        {[
                          offering.branch.addressLine1,
                          offering.branch.addressLine2,
                          offering.branch.city,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                    {paused && (
                      <div className="booking-paused" role="status">
                        <p className="strong">
                          {offering.availability === 'ONLINE_FULL'
                            ? 'Online slots are full for this session'
                            : closedToday
                              ? 'Online booking is off today'
                              : 'Online booking is paused right now'}
                        </p>
                        {offering.onlineBookingMessage && (
                          <p>{offering.onlineBookingMessage}</p>
                        )}
                        <p className="small muted">
                          {offering.availability === 'ONLINE_FULL'
                            ? 'You can still visit the reception.'
                            : 'Please check back later or visit the reception.'}
                        </p>
                      </div>
                    )}
                    {!catalog.isError &&
                      unavailable[offering.availability] &&
                      !(
                        offering.availability === 'CLOSED' &&
                        offering.schedule?.opensAt
                      ) && (
                        <div className="booking-paused" role="status">
                          <p className="strong">
                            {unavailable[offering.availability]?.[0]}
                          </p>
                          <p className="small muted">
                            {unavailable[offering.availability]?.[1]}
                          </p>
                        </div>
                      )}
                    {offering.schedule && (
                      <>
                        {offering.schedule.specialDays
                          .filter(
                            (day) =>
                              dayLabel(day.date, offering.branch.timezone) ===
                                'Today' &&
                              // Staff opened online booking despite the closed day.
                              !(overridden && !day.slots.length),
                          )
                          .map((day) => (
                            <p className="strong" key={day.date}>
                              Today: {slotsLabel(day.slots)}
                              {day.note && ` · ${day.note}`}
                            </p>
                          ))}
                        {offering.availability === 'CLOSED' &&
                          offering.schedule.opensAt && (
                            <div className="booking-paused" role="status">
                              <p className="strong">
                                Closed now. Opens{' '}
                                {openingLabel(
                                  offering.schedule.opensAt,
                                  offering.branch.timezone,
                                )}
                              </p>
                              <p className="small muted">
                                You can book once it opens.
                              </p>
                            </div>
                          )}
                        <ul
                          className="hours-summary small muted"
                          aria-label="Opening hours"
                        >
                          {hoursSummary(offering.schedule.weeklyHours).map(
                            (row) => (
                              <li key={row.days}>
                                <span className="strong">{row.days}</span>{' '}
                                {row.hours}
                              </li>
                            ),
                          )}
                        </ul>
                        <SpecialDayNotices
                          days={offering.schedule.specialDays}
                          timeZone={offering.branch.timezone}
                          label="Holidays and changed hours"
                        />
                      </>
                    )}
                  </div>
                </div>
              )}
              {offering && !paused && offering.providers.length > 0 && (
                <label className="field">
                  <span>{labels?.providerLabel ?? 'Provider'}</span>
                  <select className="input" {...register('providerId')}>
                    <option value="">First available</option>
                    {offering.providers.map(({ id, displayName }) => (
                      <option key={id} value={id}>
                        {displayName}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!paused && (
                <>
                  <label className="field">
                    <span>{labels?.customerLabel ?? 'Customer'} name</span>
                    <input
                      className="input"
                      autoComplete="name"
                      {...register('customerName')}
                      aria-invalid={Boolean(errors.customerName)}
                      aria-describedby={
                        errors.customerName ? `${field}-name` : undefined
                      }
                    />
                    {errors.customerName && (
                      <small id={`${field}-name`} className="field-error">
                        {errors.customerName.message}
                      </small>
                    )}
                  </label>
                  <label className="field">
                    <span>
                      Phone number{' '}
                      {!(sender && agreed) && (
                        <span className="muted">(optional)</span>
                      )}
                    </span>
                    <input
                      className="input"
                      type="tel"
                      autoComplete="tel"
                      {...register('customerPhone')}
                      aria-invalid={Boolean(errors.customerPhone)}
                      aria-describedby={
                        errors.customerPhone ? `${field}-phone` : undefined
                      }
                    />
                    {errors.customerPhone && (
                      <small id={`${field}-phone`} className="field-error">
                        {errors.customerPhone.message}
                      </small>
                    )}
                  </label>
                  {sender && (
                    <div className="field">
                      <label className="check">
                        <input
                          type="checkbox"
                          {...register('whatsapp')}
                          aria-describedby={`${field}-whatsapp`}
                        />
                        Send me WhatsApp updates about this token
                      </label>
                      <p className="field-hint" id={`${field}-whatsapp`}>
                        {organization?.name} sends up to 3 messages from{' '}
                        {sender}: token confirmed, turn is near and now calling.
                        Reply STOP to stop them.
                      </p>
                    </div>
                  )}
                </>
              )}
            </fieldset>
            {booking.error && <ErrorNotice error={booking.error} />}
            {uncertain ? (
              <>
                <p>
                  Retry the same request to check whether your token was issued.
                </p>
                <button
                  className="btn btn-primary btn-block"
                  type="button"
                  onClick={() => {
                    if (booking.variables) send(booking.variables);
                  }}
                >
                  Retry booking
                </button>
              </>
            ) : paused ? null : (
              <button
                className="btn btn-primary btn-block"
                type="submit"
                disabled={!intake || booking.isPending}
              >
                {booking.isPending ? 'Joining…' : 'Join queue'}
              </button>
            )}
          </form>
        </section>
      )}
    </CustomerShell>
  );
}
