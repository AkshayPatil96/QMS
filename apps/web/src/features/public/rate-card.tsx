'use client';

import type { RateCard, Translations } from '@qms/types';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Printer } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment } from 'react';
import { Avatar, ErrorState, LoadingState } from '@/components/ui';
import { ApiError, publicApi } from '@/lib/api';
import {
  hoursSummary,
  rateCardHref,
  rateCardLanguages,
  slotsLabel,
  type RateCardLanguage,
} from '@/lib/presentation';
import { CustomerShell } from './public-queue-ui';

const languageNames: Record<RateCardLanguage, string> = {
  en: 'English',
  mr: 'मराठी',
  hi: 'हिंदी',
};

// ponytail: three fixed languages; move to message files if the dashboard gets translated.
const words = {
  en: {
    title: 'Fees and doctors',
    branch: 'Branch',
    services: 'Services and fees',
    doctors: 'Doctors',
    free: 'Free',
    ask: 'Ask at reception',
    noServices: 'No fees are published for this branch yet.',
    registration: 'Registration',
    number: 'Registration number',
    authority: 'Issued by',
    validUntil: 'Valid until',
    updated: 'Updated',
    print: 'Print',
    book: 'Join the queue',
    unavailable: 'This rate card is unavailable',
    hours: 'Opening hours',
    directions: 'Directions',
  },
  mr: {
    title: 'शुल्क आणि डॉक्टर',
    branch: 'शाखा',
    services: 'सेवा आणि शुल्क',
    doctors: 'डॉक्टर',
    free: 'मोफत',
    ask: 'स्वागत कक्षात विचारा',
    noServices: 'या शाखेचे शुल्क अद्याप प्रसिद्ध केलेले नाही.',
    registration: 'नोंदणी',
    number: 'नोंदणी क्रमांक',
    authority: 'जारीकर्ता',
    validUntil: 'वैधता',
    updated: 'अद्ययावत',
    print: 'प्रिंट करा',
    book: 'रांगेत सामील व्हा',
    unavailable: 'हे शुल्कपत्रक उपलब्ध नाही',
    hours: 'कामकाजाची वेळ',
    directions: 'नकाशावर पहा',
  },
  hi: {
    title: 'शुल्क और डॉक्टर',
    branch: 'शाखा',
    services: 'सेवाएँ और शुल्क',
    doctors: 'डॉक्टर',
    free: 'निःशुल्क',
    ask: 'रिसेप्शन पर पूछें',
    noServices: 'इस शाखा का शुल्क अभी प्रकाशित नहीं हुआ है।',
    registration: 'पंजीकरण',
    number: 'पंजीकरण संख्या',
    authority: 'जारीकर्ता',
    validUntil: 'वैधता',
    updated: 'अद्यतन',
    print: 'प्रिंट करें',
    book: 'कतार में शामिल हों',
    unavailable: 'यह शुल्क सूची उपलब्ध नहीं है',
    hours: 'खुलने का समय',
    directions: 'नक्शे पर देखें',
  },
} satisfies Record<RateCardLanguage, Record<string, string>>;

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);

const day = (value: string, lang: RateCardLanguage) =>
  new Intl.DateTimeFormat(`${lang}-IN`, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(value));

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
  // English stays in the record; a missing translation falls back to it.
  const say = <F extends string>(
    record: { translations: Translations<F> } & Partial<
      Record<F, string | null>
    >,
    field: F,
  ) =>
    (lang !== 'en' && record.translations?.[lang]?.[field]) ||
    record[field] ||
    '';
  const data = card.data;
  const doctors = new Map(data?.providers.map((doctor) => [doctor.id, doctor]));
  const fee = (paise: number | null) =>
    paise === null ? t.ask : paise === 0 ? t.free : rupees(paise);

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
                      <dd>{day(data.branch.registrationValidUntil, lang)}</dd>
                    </>
                  )}
                </dl>
              </section>
            )}
            <p className="muted">
              <small>
                {t.updated}: {day(data.updatedAt, lang)}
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
