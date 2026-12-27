import type { LiveSite, SiteSection } from '@qms/types';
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
import { hoursSummary, slotsLabel } from '@/lib/presentation';
import { siteHref, sitePages } from '@/lib/site';
import type { CustomSiteProps } from '..';
import { BigBrush, BigTooth, Tooth } from './drawings';
import chairFromAbove from './photos/chair-from-above.webp';
import coralChair from './photos/coral-chair.webp';
import fromAbove from './photos/from-above.webp';
import instruments from './photos/instruments.webp';
import lamp from './photos/lamp.webp';
import toothbrush from './photos/toothbrush.webp';
import treatmentRoom from './photos/treatment-room.webp';
import whiteRoom from './photos/white-room.webp';
import { words } from './words';

// Pearl Dental: everything hangs on one thread. A pearl rides it down the page,
// the reasons to come are a necklace, and the first visit is beads on a string.

const rooms = [coralChair, instruments, whiteRoom, chairFromAbove];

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
const Mood = ({
  photo,
  className,
}: {
  photo: StaticImageData;
  className: string;
}) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    className={className}
    src={photo.src}
    width={photo.width}
    height={photo.height}
    alt=""
    loading="lazy"
  />
);

function Opening({ section, ...props }: Look<Of<'intro'>>) {
  const { site, lang } = props;
  const say = sayIn(lang);
  const own = section.photo && photoOf(section.photo, site, lang);
  const text = textIn(section.text, lang);
  const heading =
    textIn(section.heading, lang) || say(site.organization, 'name');
  const [service] = site.services;
  const known = service?.offers.some(({ feePaise }) => feePaise !== null);
  const { title: today, boards } = todayAt(props);
  const open = boards.filter(({ slots }) => slots);
  return (
    <section className="opening">
      <div className="opening-copy">
        <h1 data-long={heading.length > 34 || undefined}>{heading}</h1>
        {text && <p className="lead">{text}</p>}
        <SiteButtons {...props} show={section.buttons} />
      </div>
      <div className="opening-picture">
        <div className="shell">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={own?.url ?? treatmentRoom.src}
            alt={own?.alt ?? ''}
            width={treatmentRoom.width}
            height={treatmentRoom.height}
            fetchPriority="high"
          />
        </div>
        <svg className="thread" viewBox="0 0 600 600" aria-hidden="true">
          <radialGradient id="pearl" cx="0.42" cy="0.38" r="0.85">
            <stop offset="0" stopColor="#f7f4f2" />
            <stop offset="0.42" stopColor="#ebe7e9" />
            <stop offset="0.76" stopColor="#c3c0cd" />
            <stop offset="1" stopColor="#9695ad" />
          </radialGradient>
          <radialGradient id="glow" cx="0.74" cy="0.82" r="0.36">
            <stop offset="0" stopColor="#ffe0d3" stopOpacity="0.8" />
            <stop offset="1" stopColor="#ffe0d3" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="shine" cx="0.33" cy="0.27" r="0.24">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <path d="M-900 505C-600 600-360 575-120 570S140 600 270 594S480 520 600 470S860 380 1500 330" />
          {/* It rides the same path, which pearl.css repeats. */}
          <g className="rider">
            <circle r="34" fill="url(#pearl)" />
            <circle r="34" fill="url(#glow)" />
            <circle r="34" fill="url(#shine)" />
          </g>
        </svg>
        {service && known && (
          <p className="first-fee">
            <span>{say(service, 'name')}</span>
            <strong data-long={feeRange(service, lang).length > 6 || undefined}>
              {feeRange(service, lang)}
            </strong>
          </p>
        )}
        {/* More branches than this would cover the photo. */}
        {open.length > 0 && open.length < 4 && (
          <div className="today">
            <h2>{today}</h2>
            {open.map(({ branch, slots }) => (
              <p key={branch.slug}>
                {site.branches.length > 1 && (
                  <strong>{say(branch, 'name')}</strong>
                )}
                <Slots hours={slotsLabel(slots ?? [], lang)} />
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Rows of up to six, as even as they can be. */
function strandsOf<T>(items: T[]) {
  const size = Math.ceil(items.length / Math.ceil(items.length / 6));
  return Array.from({ length: Math.ceil(items.length / size) }, (_, row) =>
    items.slice(row * size, (row + 1) * size),
  );
}

function Necklace({ section, heading, ...props }: Look<Of<'reasons'>>) {
  const { site, lang } = props;
  const say = sayIn(lang);
  const page = sitePages(site).find(({ id }) => id === 'services');
  const emergency = textIn(section.emergency, lang);
  const strands = strandsOf(
    section.items.filter(({ title }) => textIn(title, lang)),
  );
  return (
    <section className="section section-reasons">
      <div className="heading">
        {heading && <h2>{heading}</h2>}
        <p>{words[lang].choose}</p>
      </div>
      {strands.map((strand, row) => (
        <div key={row} className="strand">
          <div
            className="necklace"
            style={{ '--count': strand.length } as CSSProperties}
          >
            <svg
              className="thread"
              viewBox="0 0 1000 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M-900-440L-60 7Q500 305 1060 7L1900-440" />
            </svg>
            {strand.map(({ id, title, text, serviceId }, index) => {
              const service = site.services.find(
                (item) => item.id === serviceId,
              );
              return (
                <details
                  key={id}
                  name="reason"
                  open={row + index === 0}
                  style={
                    {
                      '--at': (index + 0.5) / strand.length,
                      '--column': index + 1,
                    } as CSSProperties
                  }
                >
                  <summary>
                    <span className="pearl">
                      <Tooth sign={id} />
                    </span>
                    <span className="label">{textIn(title, lang)}</span>
                  </summary>
                  <div className="answer">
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
          </div>
        </div>
      ))}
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

function Treatments({ heading, item: Item, site, lang }: Look) {
  const say = sayIn(lang);
  const same =
    site.branches.length > 1 &&
    site.services.every(
      (service) => !varies(service, site) && service.offers[0]?.feePaise,
    );
  return (
    <section className="section section-services">
      {heading && <h2>{heading}</h2>}
      <ul
        className="treatments"
        data-many={site.services.length > 4 || undefined}
      >
        {site.services.map((service) => {
          const fee = feeRange(service, lang);
          return (
            <li key={service.id}>
              {/scal|polish|clean|whiten/i.test(service.name) ? (
                <BigBrush />
              ) : (
                <BigTooth />
              )}
              <div>
                <Item>{say(service, 'name')}</Item>
                {service.description && <p>{say(service, 'description')}</p>}
              </div>
              <div>
                {varies(service, site) && (
                  <Offers site={site} lang={lang} service={service} />
                )}
                <p className="big-fee" data-long={fee.length > 7 || undefined}>
                  {fee}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {same && <p>{words[lang].sameFee}</p>}
    </section>
  );
}

function Steps({ section, heading, item: Item, ...props }: Look<Of<'steps'>>) {
  const { lang } = props;
  return (
    <section className="section section-steps">
      <div>
        {heading && <h2>{heading}</h2>}
        <ol className="string">
          {section.items
            .filter(({ title }) => textIn(title, lang))
            .map(({ title, text }, index) => (
              <li key={index}>
                <span className="pearl" aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <Item>{textIn(title, lang)}</Item>
                  {textIn(text, lang) && <p>{textIn(text, lang)}</p>}
                </div>
              </li>
            ))}
        </ol>
        <SiteButtons {...props} show={['queue']} />
      </div>
      <Mood className="bowl" photo={fromAbove} />
    </section>
  );
}

function Dentists({ section, heading, item, ...props }: Look) {
  const { site, lang } = props;
  const say = sayIn(lang);
  const linked = sitePages(site).some(({ id }) => id === 'doctors');
  const alone = site.doctors.length === 1;
  // One dentist needs no "Doctors" above the name.
  const named = !alone || textIn(section.heading, lang) !== '';
  const Name = alone && !named ? 'h2' : item;
  return (
    <section
      className={`section section-doctors${alone ? ' section-dentist' : ''}`}
    >
      {named && heading && <h2>{heading}</h2>}
      <ul className="dentists">
        {site.doctors.map((doctor) => (
          <li key={doctor.id}>
            {doctor.photoUrl ? (
              // The name is next to the photo, so screen readers skip it.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="arch"
                src={doctor.photoUrl}
                alt=""
                loading="lazy"
              />
            ) : alone ? (
              <Mood className="arch" photo={toothbrush} />
            ) : (
              <span className="arch">
                <Tooth />
              </span>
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
              <DoctorHours {...props} doctor={doctor} />
            </div>
          </li>
        ))}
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
          <details key={index} className="question">
            <summary>{textIn(question, lang)}</summary>
            <Paragraphs text={textIn(answer, lang)} />
          </details>
        ))}
      </div>
    </section>
  );
}

function Branches({ heading, first, item: Item, site, lang }: Look) {
  const say = sayIn(lang);
  const t = clinicWords[lang];
  return (
    <section className="section section-contact">
      {heading && <h2>{heading}</h2>}
      <ul className="rooms">
        {site.branches.map((branch, index) => {
          const phone = branch.phone || site.organization.phone;
          const room = rooms[index % rooms.length];
          return (
            <li key={branch.slug}>
              {room && <Mood className="room" photo={room} />}
              <div>
                {site.branches.length > 1 && <Item>{say(branch, 'name')}</Item>}
                <address>{addressText(branch, lang)}</address>
                {branch.weeklyHours && (
                  <div className="room-hours">
                    {hoursSummary(branch.weeklyHours, lang)
                      .filter(({ slots }) => slots.length)
                      .map(({ days, hours }) => (
                        <p key={days}>
                          {days} <Slots hours={hours} />
                        </p>
                      ))}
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
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The last word on the page: the lamp goes on. */
function Ending({ section, heading, ...props }: Look<Of<'text'>>) {
  const { site, lang } = props;
  const own = section.photo && photoOf(section.photo, site, lang);
  return (
    <section className="section ending">
      <div className="lamp">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={own?.url ?? lamp.src} alt={own?.alt ?? ''} loading="lazy" />
        <span className="pearl" aria-hidden="true" />
        <span className="pearl" aria-hidden="true" />
      </div>
      <div>
        {heading && <h2>{heading}</h2>}
        <Paragraphs text={textIn(section.text, lang)} />
        <SiteButtons {...props} show={['queue', 'call']} />
      </div>
    </section>
  );
}

/** What this design has its own look for. The rest share one, in pearl.css. */
function PearlSection(props: SectionProps) {
  const { section, title, first, lang } = props;
  const heading = headingOf(section, lang, first);
  const own = { ...props, heading, item: heading ? 'h3' : 'h2' } as const;
  switch (section.type) {
    case 'intro':
      return title ? (
        <Opening {...own} section={section} />
      ) : (
        <Section {...props} />
      );
    case 'reasons':
      return <Necklace {...own} section={section} />;
    case 'services':
      return <Treatments {...own} section={section} />;
    case 'steps':
      return <Steps {...own} section={section} />;
    case 'doctors':
      return <Dentists {...own} section={section} />;
    case 'questions':
      return <Questions {...own} section={section} />;
    case 'contact':
      return <Branches {...own} section={section} />;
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
  // A long list of branches is one click away on the Branches page.
  const branches = site.branches.slice(0, 4);
  return (
    <ul className="foot-branches">
      {branches.map((branch) => (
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

export default function PearlDental({ view, ...props }: CustomSiteProps) {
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
        <PageSections {...props} page={view.page} as={PearlSection} />
      )}
      {view.kind === 'doctor' && <DoctorPage {...props} doctor={view.doctor} />}
      {view.kind === 'missing' && <MissingText site={site} lang={lang} />}
    </SiteShell>
  );
}
