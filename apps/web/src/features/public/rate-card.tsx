'use client';

import type { RateCard } from '@qms/types';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Printer } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment } from 'react';
import { Avatar, ErrorState, LoadingState } from '@/components/ui';
import { ApiError, publicApi } from '@/lib/api';
import {
  clinicWords,
  dayText,
  feeText,
  languageNames,
  sayIn,
} from '@/lib/clinic-text';
import {
  hoursSummary,
  rateCardHref,
  rateCardLanguages,
  slotsLabel,
  type RateCardLanguage,
} from '@/lib/presentation';
import { CustomerShell } from './public-queue-ui';

const words = {
  en: {
    ...clinicWords.en,
    title: 'Fees and doctors',
    noServices: 'No fees are published for this branch yet.',
    updated: 'Updated',
    print: 'Print',
    unavailable: 'This rate card is unavailable',
  },
  mr: {
    ...clinicWords.mr,
    title: 'शुल्क आणि डॉक्टर',
    noServices: 'या शाखेचे शुल्क अद्याप प्रसिद्ध केलेले नाही.',
    updated: 'अद्ययावत',
    print: 'प्रिंट करा',
    unavailable: 'हे शुल्कपत्रक उपलब्ध नाही',
  },
  hi: {
    ...clinicWords.hi,
    title: 'शुल्क और डॉक्टर',
    noServices: 'इस शाखा का शुल्क अभी प्रकाशित नहीं हुआ है।',
    updated: 'अद्यतन',
    print: 'प्रिंट करें',
    unavailable: 'यह शुल्क सूची उपलब्ध नहीं है',
  },
};

// Keeps "8:00 PM" together on narrow phones.
const keepTimes = (hours: string) => hours.replace(/ (?=[AP]M)/g, '\u00a0');

export function RateCardView({
  slug,
  branch,
  lang,
}: {
  slug: string;
  branch?: string;
  lang: RateCardLanguage;
}) {
  const router = useRouter();
  const t = words[lang];
  const card = useQuery({
    queryKey: ['public', 'rate-card', slug, branch ?? ''],
    queryFn: ({ signal }) =>
      publicApi<RateCard>(
        `/public/organizations/${encodeURIComponent(slug)}/rate-card${
          branch ? `?branch=${encodeURIComponent(branch)}` : ''
        }`,
        { signal },
      ),
  });
  const say = sayIn(lang);
  const data = card.data;
  const doctors = new Map(data?.providers.map((doctor) => [doctor.id, doctor]));
  const fee = (paise: number | null) => feeText(paise, lang);

  return (
    <div lang={lang}>
      <CustomerShell
        organization={
          data && { ...data.organization, name: say(data.organization, 'name') }
        }
        pending={card.isPending}
      >
        {card.isPending ? (
          <LoadingState />
        ) : !data ? (
          <section className="stack">
            <h1>
              {card.error instanceof ApiError && card.error.status === 404
                ? t.unavailable
                : t.title}
            </h1>
            <ErrorState error={card.error} retry={() => void card.refetch()} />
          </section>
        ) : (
          <>
            <section className="stack-small">
              <h1>{t.title}</h1>
              <p className="muted">
                {say(data.branch, 'name')} ·{' '}
                {[
                  say(data.branch, 'addressLine1'),
                  say(data.branch, 'addressLine2'),
                  say(data.branch, 'city'),
                  data.branch.postalCode,
                ]
                  .filter(Boolean)
                  .join(', ')}
                {data.branch.phone && ` · ${data.branch.phone}`}
              </p>
              {data.branch.mapsUrl && (
                <div className="no-print">
                  <a
                    className="btn"
                    href={data.branch.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MapPin aria-hidden="true" /> {t.directions}
                  </a>
                </div>
              )}
            </section>
            <nav className="rate-tools no-print" aria-label={t.title}>
              <div className="rate-langs">
                {rateCardLanguages.map((code) => (
                  <Link
                    key={code}
                    lang={code}
                    className={code === lang ? 'btn btn-primary' : 'btn'}
                    aria-current={code === lang ? 'true' : undefined}
                    href={rateCardHref(slug, { branch, lang: code })}
                    replace
                  >
                    {languageNames[code]}
                  </Link>
                ))}
              </div>
              {data.branches.length > 1 && (
                <label className="field">
                  <span>{t.branch}</span>
                  <select
                    className="input"
                    value={data.branch.slug}
                    onChange={(event) =>
                      router.replace(
                        rateCardHref(slug, {
                          branch: event.target.value,
                          lang,
                        }),
                      )
                    }
                  >
                    {data.branches.map((option) => (
                      <option key={option.slug} value={option.slug}>
                        {say(option, 'name')}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </nav>
            {data.branch.weeklyHours && (
              <section className="stack-small">
                <h2>{t.hours}</h2>
                <dl className="rate-facts">
                  {hoursSummary(data.branch.weeklyHours, lang).map((row) => (
                    <Fragment key={row.days}>
                      <dt>{row.days}</dt>
                      <dd>{keepTimes(row.hours)}</dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            )}
            <section className="stack-small">
              <h2>{t.services}</h2>
              {data.services.length ? (
                <ul className="rate-list">
                  {data.services.map((service) => (
                    <li key={service.id}>
                      <div className="rate-row">
                        <strong>{say(service, 'name')}</strong>
                        <strong>{fee(service.feePaise)}</strong>
                      </div>
                      {service.feeNote && (
                        <small className="muted">
                          {say(service, 'feeNote')}
                        </small>
                      )}
                      {service.providerFees.map(({ providerId, feePaise }) => {
                        const doctor = doctors.get(providerId);
                        return (
                          doctor && (
                            <div className="rate-row muted" key={providerId}>
                              <span>{say(doctor, 'displayName')}</span>
                              <span>{fee(feePaise)}</span>
                            </div>
                          )
                        );
                      })}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">{t.noServices}</p>
              )}
            </section>
            {data.providers.length > 0 && (
              <section className="stack-small">
                <h2>{t.doctors}</h2>
                <ul className="rate-list">
                  {data.providers.map((doctor) => (
                    <li key={doctor.id} className="rate-doctor">
                      {doctor.photoUrl ? (
                        // Photos come from the storage domain, which next/image does not list.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={doctor.photoUrl} alt="" />
                      ) : (
                        <Avatar name={doctor.displayName} round />
                      )}
                      <div>
                        <strong>{say(doctor, 'displayName')}</strong>
                        {[
                          say(doctor, 'specialization'),
                          say(doctor, 'qualifications'),
                        ]
                          .filter(Boolean)
                          .map((line) => (
                            <small key={line} className="muted">
                              {line}
                            </small>
                          ))}
                        {doctor.registrationNumber && (
                          <small className="muted">
                            {[
                              doctor.registrationCouncil,
                              doctor.registrationNumber,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        )}
                        {doctor.weeklyHours &&
                          // Days off are left out: the days here are the answer.
                          hoursSummary(doctor.weeklyHours, lang)
                            .filter(
                              ({ hours }) => hours !== slotsLabel([], lang),
                            )
                            .map(({ days, hours }) => (
                              <small key={days}>
                                {days}: {keepTimes(hours)}
                              </small>
                            ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {data.branch.registrationNumber && (
              <section className="stack-small">
                <h2>{t.registration}</h2>
                <dl className="rate-facts">
                  <dt>{t.number}</dt>
                  <dd>{data.branch.registrationNumber}</dd>
                  {data.branch.registrationAuthority && (
                    <>
                      <dt>{t.authority}</dt>
                      <dd>{data.branch.registrationAuthority}</dd>
                    </>
                  )}
                  {data.branch.registrationValidUntil && (
                    <>
                      <dt>{t.validUntil}</dt>
                      <dd>
                        {dayText(data.branch.registrationValidUntil, lang)}
                      </dd>
                    </>
                  )}
                </dl>
              </section>
            )}
            <p className="muted">
              <small>
                {t.updated}: {dayText(data.updatedAt, lang)}
              </small>
            </p>
            <div className="rate-tools no-print">
              {data.bookingAvailable && (
                <Link
                  className="btn btn-primary"
                  href={`/c/${encodeURIComponent(slug)}?branch=${encodeURIComponent(data.branch.slug)}`}
                >
                  {t.book}
                </Link>
              )}
              <button
                className="btn"
                type="button"
                onClick={() => window.print()}
              >
                <Printer aria-hidden="true" /> {t.print}
              </button>
            </div>
          </>
        )}
      </CustomerShell>
    </div>
  );
}
