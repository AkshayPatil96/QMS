import type {
  LiveSite,
  PublicSiteDoctor,
  SiteSection,
  WeeklyHours,
} from '@qms/types';
import type { StaticImageData } from 'next/image';
import type { CSSProperties } from 'react';
import {
  DoctorFacts,
  DoctorHours,
  FactList,
  Offers,
  Paragraphs,
  Section,
  SiteButtons,
  Slots,
  addressText,
  headingOf,
  photoOf,
  telephone,
  todayAt,
  type SectionProps,
  type SiteProps,
} from '@/features/site/sections';
import {
  DoctorPage,
  MissingText,
  PageSections,
  SiteShell,
} from '@/features/site/shell';
import {
  clinicWords,
  dayText,
  feeRange,
  sayIn,
  siteWords,
  textIn,
} from '@/lib/clinic-text';
import {
  hoursSummary,
  mondayFirst,
  slotsLabel,
  weekdayShort,
} from '@/lib/presentation';
import { siteHref, sitePages } from '@/lib/site';
import type { CustomSiteProps } from '..';
import back from './photos/back.webp';
import lanes from './photos/lanes.webp';
import rope from './photos/rope.webp';
import runner from './photos/runner.webp';
import { Tape, type Line } from './tape';
import { words } from './words';

// MoveWell: aubergine, off-white and one bright thing, the marigold tape that
// physiotherapists put on a joint. It goes on the photo at the top, on the spot
// that hurts, and it is the line that the first session follows.

/** Tape on the shoulder at the top, in the measure of back.webp. */
const shoulder: Line[] = [
  [
    [1150, 475],
    [950, 500],
    [895, 700],
    [912, 1030],
  ],
  [
    [985, 810],
    [1060, 785],
    [1140, 700],
    [1180, 570],
  ],
];

/** Tape for each reason that has a place on the body, on runner.webp. */
const spots: Record<string, Line[]> = {
  neck: [
    [
      [1085, 215],
      [1040, 260],
      [980, 330],
      [860, 372],
    ],
  ],
  shoulder: [
    [
      [845, 225],
      [765, 330],
      [745, 470],
      [770, 640],
    ],
  ],
  back: [
    [
      [400, 240],
      [480, 190],
      [590, 165],
      [760, 170],
    ],
  ],
  hip: [
    [
      [315, 305],
      [300, 400],
      [355, 515],
      [470, 600],
    ],
  ],
  knee: [
    [
      [850, 560],
      [925, 630],
      [915, 730],
      [845, 840],
    ],
  ],
  ankle: [
    [
      [640, 1050],
      [590, 1120],
      [540, 1190],
      [500, 1290],
    ],
  ],
};

type Look<T extends SiteSection = SiteSection> = Omit<
  SectionProps,
  'section'
> & {
  section: T;
  heading: string;
  /** The level of the names inside the section. */
  item: 'h2' | 'h3';
};

type Of<T extends SiteSection['type']> = Extract<SiteSection, { type: T }>;

/** One of this design's own photos. It only sets the mood, so it has no text. */
const Mood = ({ photo }: { photo: StaticImageData }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={photo.src}
    width={photo.width}
    height={photo.height}
    alt=""
    loading="lazy"
  />
);

/** Tape over a photo that fills the same box. */
const TapeOn = ({
  photo,
  ...tape
}: {
  photo: StaticImageData;
  id: string;
  lines: readonly Line[];
  width: number;
}) => (
  <svg viewBox={`0 0 ${photo.width} ${photo.height}`} aria-hidden="true">
    <Tape {...tape} />
  </svg>
);

function Hero({ section, ...props }: Look<Of<'intro'>>) {
  const { site, lang } = props;
  const say = sayIn(lang);
  const own = section.photo && photoOf(section.photo, site, lang);
  const text = textIn(section.text, lang);
  const heading =
    textIn(section.heading, lang) || say(site.organization, 'name');
  const [service] = site.services;
  const known = service?.offers.some(({ feePaise }) => feePaise !== null);
  const long =
    heading.length > 30 || heading.split(' ').some((word) => word.length > 10);
  const { title: today, boards } = todayAt(props);
  const open = boards.filter(({ slots }) => slots);
  // More branches than this would cover the photo.
  const listed = open.length < 4 ? open : [];
  return (
    <section className="hero">
      <div className="hero-photo">
        {own ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={own.url} alt={own.alt} fetchPriority="high" />
        ) : (
          <div className="frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={back.src}
              width={back.width}
              height={back.height}
              alt=""
              fetchPriority="high"
            />
            <TapeOn photo={back} id="tape" lines={shoulder} width={78} />
          </div>
        )}
      </div>
      <div className="hero-copy">
        <h1 data-long={long || undefined}>{heading}</h1>
        {text && <p className="lead">{text}</p>}
        <SiteButtons {...props} show={section.buttons} />
      </div>
      {(listed.length > 0 || known) && (
        <div className="today">
          {listed.length > 0 && (
            <div>
              <h2>{today}</h2>
              {listed.map(({ branch, slots }) => (
                <p key={branch.slug}>
                  {site.branches.length > 1 && <>{say(branch, 'name')} </>}
                  <strong>
                    <Slots hours={slotsLabel(slots ?? [], lang)} />
                  </strong>
                </p>
              ))}
            </div>
          )}
          {service && known && (
            <div>
              <h2>{say(service, 'name')}</h2>
              <p>
                <strong>{feeRange(service, lang)}</strong>
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** A list of places that hurt. The open one has tape on the photo. */
function Spots({ section, heading, ...props }: Look<Of<'reasons'>>) {
  const { site, lang } = props;
  const say = sayIn(lang);
  const page = sitePages(site).find(({ id }) => id === 'services');
  const emergency = textIn(section.emergency, lang);
  const items = section.items.filter(({ title }) => textIn(title, lang));
  const onBody = items.some(({ id }) => spots[id]);
  return (
    <section className={`section section-reasons${onBody ? ' with-body' : ''}`}>
      <div className="spots">
        <div className="heading">
          {heading && <h2>{heading}</h2>}
          <p>{words[lang].choose}</p>
        </div>
        {items.map(({ id, title, text, serviceId }, index) => {
          const service = site.services.find((item) => item.id === serviceId);
          const lines = spots[id];
          const [, , [x, y] = [0, 0]] = lines?.[0] ?? [];
          return (
            <details
              key={id}
              className="line"
              name="spot"
              open={index === 0}
              style={
                {
                  '--x': x / runner.width,
                  '--y': y / runner.height,
                } as CSSProperties
              }
            >
              <summary>{textIn(title, lang)}</summary>
              <div className="answer">
                {lines && (
                  // On a phone this is a close-up of the spot. Beside a wide
                  // list it lies over the whole photo, which is there anyway.
                  <div className="spot">
                    <div className="body">
                      <Mood photo={runner} />
                      <TapeOn
                        photo={runner}
                        id={`tape-${id}`}
                        lines={lines}
                        width={88}
                      />
                    </div>
                  </div>
                )}
                {textIn(text, lang) && <p>{textIn(text, lang)}</p>}
                {service && (
                  <p className="answer-service">
                    {page ? (
                      <a href={siteHref(lang, page.slug)}>
                        {say(service, 'name')}
                      </a>
                    ) : (
                      say(service, 'name')
                    )}{' '}
                    <strong>{feeRange(service, lang)}</strong>
                  </p>
                )}
                <SiteButtons {...props} show={['queue']} />
              </div>
            </details>
          );
        })}
        {onBody && (
          <div className="body whole">
            <Mood photo={runner} />
          </div>
        )}
      </div>
      {emergency && <p className="emergency">{emergency}</p>}
    </section>
  );
}

type Service = LiveSite['services'][number];

/** Whether one number is not the whole truth about what a service costs. */
const varies = ({ offers }: Service, { branches }: LiveSite) =>
  offers.length < branches.length ||
  offers.some(
    ({ feePaise, feeNote, doctors }) =>
      feePaise !== offers[0]?.feePaise ||
      feeNote ||
      doctors.some((doctor) => doctor.feePaise !== null),
  );

function Fees({ heading, item: Item, ...props }: Look) {
  const { site, lang } = props;
  const say = sayIn(lang);
  return (
    <section className="section section-services">
      <div className="heading">
        {heading && <h2>{heading}</h2>}
        <SiteButtons {...props} show={['queue', 'call']} />
      </div>
      <ul className="prices">
        {site.services.map((service) => (
          <li key={service.id}>
            <div>
              <Item>{say(service, 'name')}</Item>
              {service.description && <p>{say(service, 'description')}</p>}
            </div>
            <p className="price">{feeRange(service, lang)}</p>
            {varies(service, site) && (
              <div className="offers">
                <Offers site={site} lang={lang} service={service} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Steps({ section, heading, item: Item, lang }: Look<Of<'steps'>>) {
  const items = section.items.filter(({ title }) => textIn(title, lang));
  return (
    <section className="section section-steps">
      {heading && <h2>{heading}</h2>}
      <ol className="way" style={{ '--count': items.length } as CSSProperties}>
        {items.map(({ title, text }, index) => (
          <li key={index}>
            <span aria-hidden="true">{index + 1}</span>
            <div>
              <Item>{textIn(title, lang)}</Item>
              {textIn(text, lang) && <p>{textIn(text, lang)}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

const hoursOf = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours + minutes / 60;
};

/** A week with a strip of tape for the hours of each day. */
function Week({
  weeklyHours,
  today,
  lang,
}: Pick<SiteProps, 'lang'> & { weeklyHours: WeeklyHours; today: number }) {
  const all = weeklyHours.flat();
  const from = Math.min(...all.map(({ open }) => hoursOf(open)));
  const to = Math.max(...all.map(({ close }) => hoursOf(close)));
  const share = (hours: number) => `${(hours / (to - from)) * 100}%`;
  return (
    <dl className="week">
      {mondayFirst.map((day) => {
        const slots = weeklyHours[day] ?? [];
        return (
          <div key={day} className={day === today ? 'now' : undefined}>
            <dt>{weekdayShort[lang][day]}</dt>
            <dd>
              <span className="strips" aria-hidden="true">
                {slots.map(({ open, close }) => (
                  <span
                    key={open}
                    style={{
                      insetInlineStart: share(hoursOf(open) - from),
                      width: share(hoursOf(close) - hoursOf(open)),
                    }}
                  />
                ))}
              </span>
              <Slots hours={slotsLabel(slots, lang)} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Physiotherapists({ section, heading, item, ...props }: Look) {
  const { site, lang } = props;
  const say = sayIn(lang);
  const linked = sitePages(site).some(({ id }) => id === 'doctors');
  const alone = site.doctors.length === 1;
  // One person needs no "Doctors" above the name.
  const named = !alone || textIn(section.heading, lang) !== '';
  const Name = alone && !named ? 'h2' : item;
  const { day } = todayAt(props);
  const hours = (doctor: PublicSiteDoctor) => {
    const [only] = doctor.hours;
    return alone && doctor.hours.length === 1 && only?.weeklyHours.flat().length
      ? only.weeklyHours
      : null;
  };
  return (
    <section className={`section section-doctors${alone ? ' alone' : ''}`}>
      {named && heading && <h2>{heading}</h2>}
      <ul className="people">
        {site.doctors.map((doctor) => {
          const week = hours(doctor);
          return (
            <li key={doctor.id}>
              {doctor.photoUrl && (
                // The name is next to the photo, so screen readers skip it.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="portrait"
                  src={doctor.photoUrl}
                  alt=""
                  loading="lazy"
                />
              )}
              <div className="doctor">
                <Name>
                  {linked ? (
                    <a href={siteHref(lang, `doctors/${doctor.slug}`)}>
                      {say(doctor, 'displayName')}
                    </a>
                  ) : (
                    say(doctor, 'displayName')
                  )}
                </Name>
                <DoctorFacts doctor={doctor} lang={lang} />
                {!week && <DoctorHours {...props} doctor={doctor} />}
              </div>
              {week && <Week weeklyHours={week} today={day} lang={lang} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Questions({ section, heading, ...props }: Look<Of<'questions'>>) {
  const { lang } = props;
  return (
    <section className="section section-questions">
      <div className="heading">
        {heading && <h2>{heading}</h2>}
        <p>{words[lang].ask}</p>
        <SiteButtons {...props} show={['call']} />
      </div>
      <div className="section-body">
        {section.items.map(({ question, answer }, index) => (
          <details key={index} className="line">
            <summary>{textIn(question, lang)}</summary>
            <div className="answer">
              <Paragraphs text={textIn(answer, lang)} />
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

function Places({ heading, first, item: Item, site, lang }: Look) {
  const say = sayIn(lang);
  const t = clinicWords[lang];
  const alone = site.branches.length === 1;
  return (
    <section className={`section section-contact${alone ? ' alone' : ''}`}>
      {heading && <h2>{heading}</h2>}
      {alone && (
        <div className="track">
          <Mood photo={lanes} />
        </div>
      )}
      <ul className="places">
        {site.branches.map((branch) => {
          const phone = branch.phone || site.organization.phone;
          return (
            <li key={branch.slug}>
              {!alone && <Item>{say(branch, 'name')}</Item>}
              <address>{addressText(branch, lang)}</address>
              {branch.weeklyHours && (
                <div>
                  {hoursSummary(branch.weeklyHours, lang).map(
                    ({ days, hours }) => (
                      <p key={days}>
                        {days} <Slots hours={hours} />
                      </p>
                    ),
                  )}
                </div>
              )}
              {(phone || branch.mapsUrl) && (
                <p className="buttons">
                  {phone && (
                    <a className="button main" href={telephone(phone)}>
                      {siteWords[lang].call} {phone}
                    </a>
                  )}
                  {branch.mapsUrl && (
                    <a className="button" href={branch.mapsUrl}>
                      {t.directions}
                    </a>
                  )}
                </p>
              )}
              {/* Every page has the number in its footer. */}
              {first && branch.registrationNumber && (
                <FactList
                  facts={[
                    [t.number, branch.registrationNumber],
                    [t.authority, branch.registrationAuthority],
                    [
                      t.validUntil,
                      branch.registrationValidUntil &&
                        dayText(branch.registrationValidUntil, lang),
                    ],
                  ]}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Ending({ section, heading, ...props }: Look<Of<'text'>>) {
  const { site, lang } = props;
  const own = section.photo && photoOf(section.photo, site, lang);
  return (
    <section className="section ending">
      <div className="ending-photo">
        {own ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={own.url} alt={own.alt} loading="lazy" />
        ) : (
          <Mood photo={rope} />
        )}
      </div>
      <div className="heading">
        {heading && <h2>{heading}</h2>}
        <Paragraphs text={textIn(section.text, lang)} />
        <SiteButtons {...props} show={['queue', 'call']} />
      </div>
    </section>
  );
}

/** What this design has its own look for. The rest share one, in movewell.css. */
function MoveWellSection(props: SectionProps) {
  const { section, title, first, lang } = props;
  const heading = headingOf(section, lang, first);
  const own = { ...props, heading, item: heading ? 'h3' : 'h2' } as const;
  switch (section.type) {
    case 'intro':
      return title ? (
        <Hero {...own} section={section} />
      ) : (
        <Section {...props} />
      );
    case 'reasons':
      return <Spots {...own} section={section} />;
    case 'services':
      return <Fees {...own} section={section} />;
    case 'steps':
      return <Steps {...own} section={section} />;
    case 'doctors':
      return <Physiotherapists {...own} section={section} />;
    case 'questions':
      return <Questions {...own} section={section} />;
    case 'contact':
      return <Places {...own} section={section} />;
    case 'text':
      return section.id === 'ending' ? (
        <Ending {...own} section={section} />
      ) : (
        <Section {...props} />
      );
    default:
      return <Section {...props} />;
  }
}

function Foot({ site, lang }: SiteProps) {
  const say = sayIn(lang);
  return (
    <ul className="foot-branches">
      {/* A long list of branches is one click away on the Find us page. */}
      {site.branches.slice(0, 4).map((branch) => (
        <li key={branch.slug}>
          <h2>{say(branch, 'name')}</h2>
          <p>{addressText(branch, lang)}</p>
          {branch.weeklyHours &&
            hoursSummary(branch.weeklyHours, lang).map(({ days, hours }) => (
              <p key={days}>
                {days} <Slots hours={hours} />
              </p>
            ))}
          {branch.registrationNumber && (
            <p>
              {clinicWords[lang].number} {branch.registrationNumber}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function MoveWell({ view, ...props }: CustomSiteProps) {
  const { site, lang } = props;
  const path =
    view.kind === 'doctor'
      ? `doctors/${view.doctor.slug}`
      : view.kind === 'page'
        ? view.page.slug
        : undefined;
  return (
    <SiteShell site={site} lang={lang} path={path} foot={<Foot {...props} />}>
      {view.kind === 'page' && (
        <PageSections {...props} page={view.page} as={MoveWellSection} />
      )}
      {view.kind === 'doctor' && <DoctorPage {...props} doctor={view.doctor} />}
      {view.kind === 'missing' && <MissingText site={site} lang={lang} />}
    </SiteShell>
  );
}
