import type {
  LiveSite,
  PublicSite,
  PublicSiteDoctor,
  PublicSiteService,
  SiteDesign,
  SiteLanguage,
  SiteLibraryPhoto,
  SitePhoto,
  SiteSection,
  WeeklyHours,
} from '@qms/types';
import { Fragment, type ReactNode } from 'react';
import {
  clinicWords,
  dayText,
  feeRange,
  feeText,
  sayIn,
  siteWords,
  textIn,
} from '@/lib/clinic-text';
import {
  clockLabel,
  hoursSummary,
  mondayFirst,
  slotsLabel,
  weekdayShort,
} from '@/lib/presentation';
import { customSiteOf, siteHref, sitePages } from '@/lib/site';
import { Drawing, Mandala, PulseLine, SunriseScene } from './drawings';
import { library, usualPhotos } from './library';

/** What every part of a site needs: the data, the language and the booking page. */
export type SiteProps<S extends PublicSite = LiveSite> = {
  site: S;
  lang: SiteLanguage;
  booking: string | null;
};

/** Which basic design draws its extras. A custom site draws its own. */
export const designOf = (site: LiveSite) =>
  customSiteOf(site) ? null : site.content.design;

type Branch = PublicSite['branches'][number];
type Facts = [name: string, value: ReactNode][];
type DaySlots = WeeklyHours[number];

export const telephone = (phone: string) =>
  `tel:${phone.replace(/[^+\d]/g, '')}`;

export const addressText = (branch: Branch, lang: SiteLanguage) => {
  const say = sayIn(lang);
  return [
    say(branch, 'addressLine1'),
    say(branch, 'addressLine2'),
    `${say(branch, 'city')} ${branch.postalCode}`,
  ]
    .filter(Boolean)
    .join(', ');
};

export function FactList({ facts }: { facts: Facts }) {
  const known = facts.filter(([, value]) => value);
  return known.length ? (
    <dl className="facts">
      {known.map(([name, value], index) => (
        <Fragment key={index}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </Fragment>
      ))}
    </dl>
  ) : null;
}

/** A range such as 9:00 AM–1:00 PM never breaks across lines. */
export const Slots = ({ hours }: { hours: string }) => (
  <span className="slots">
    {hours.split(', ').map((slot, index) => (
      <Fragment key={slot}>
        {index > 0 && ' '}
        <span>{slot}</span>
      </Fragment>
    ))}
  </span>
);

/** Where a time falls in the day, as a share of its 24 hours. */
function partOfDay(time: string) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return ((hours + minutes / 60) / 24) * 100;
}

/** The day from midnight to midnight, with the open hours filled in. */
const DayBar = ({ slots }: { slots: DaySlots }) => (
  <span className="day" aria-hidden="true">
    {slots.map(({ open, close }) => (
      <span
        key={open}
        style={{
          insetInlineStart: `${partOfDay(open)}%`,
          width: `${partOfDay(close) - partOfDay(open)}%`,
        }}
      />
    ))}
  </span>
);

const DayScale = () => (
  <p className="day-scale" aria-hidden="true">
    {['06:00', '12:00', '18:00'].map((time) => (
      <span key={time} style={{ insetInlineStart: `${partOfDay(time)}%` }}>
        {clockLabel(time).replace(':00', '')}
      </span>
    ))}
  </p>
);

/** A week's timings. Pulse draws each day as a bar and Arch as an arch. */
function WeekTimings({
  weeklyHours,
  site,
  lang,
  onlyOpen,
}: Omit<SiteProps, 'booking'> & {
  weeklyHours: WeeklyHours;
  /** Leaves out the days off. */
  onlyOpen?: boolean;
}) {
  const design = designOf(site);
  if (design === 'arch')
    return (
      <dl className="week">
        {mondayFirst.map((day) => {
          const slots = weeklyHours[day] ?? [];
          return (
            <div key={day} className={slots.length ? undefined : 'shut'}>
              <dt>{weekdayShort[lang][day]}</dt>
              <dd>
                {slots.map(({ open, close }) => (
                  <span key={open} className="slot">
                    <span>{clockLabel(open)}–</span>{' '}
                    <span>{clockLabel(close)}</span>
                  </span>
                ))}
                {!slots.length && slotsLabel([], lang)}
              </dd>
            </div>
          );
        })}
      </dl>
    );
  return (
    <>
      <FactList facts={hoursFacts(weeklyHours, lang, onlyOpen, design)} />
      {design === 'pulse' && <DayScale />}
    </>
  );
}

export const hoursFacts = (
  weeklyHours: WeeklyHours,
  lang: SiteLanguage,
  onlyOpen?: boolean,
  design?: SiteDesign | null,
): Facts =>
  hoursSummary(weeklyHours, lang)
    .filter(({ slots }) => !onlyOpen || slots.length)
    .map(({ days, hours, slots }) => [
      days,
      <Fragment key={days}>
        <Slots hours={hours} />
        {design === 'pulse' && <DayBar slots={slots} />}
      </Fragment>,
    ]);

/** Where a photo is and what it shows. Null when an uploaded file is gone. */
export function photoOf(
  photo: SitePhoto | SiteLibraryPhoto,
  site: LiveSite,
  lang: SiteLanguage,
) {
  if ('library' in photo) {
    const { image, description } = library[photo.library];
    return { url: image.src, alt: description[lang] };
  }
  const url = site.photos[photo.id];
  return url ? { url, alt: textIn(photo.description, lang) } : null;
}

/** Photos come from the storage domain, which next/image does not list. */
function Photo({
  photo,
  lazy,
}: {
  photo: ReturnType<typeof photoOf>;
  lazy?: boolean;
}) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="photo"
      src={photo.url}
      alt={photo.alt}
      loading={lazy ? 'lazy' : undefined}
    />
  ) : null;
}

export function SiteButtons({
  site,
  lang,
  booking,
  show,
}: SiteProps & { show: ('queue' | 'call' | 'directions')[] }) {
  const only = site.branches.length === 1 ? site.branches[0] : undefined;
  const phone = only?.phone || site.organization.phone;
  const contact = sitePages(site).find(({ id }) => id === 'contact');
  // With several branches the visitor picks one on the Contact page.
  const directions =
    only?.mapsUrl ??
    (!only && contact ? siteHref(lang, contact.slug) : undefined);
  const buttons = [
    show.includes('queue') && booking && site.bookingAvailable && (
      <a key="queue" className="button main" href={booking}>
        {clinicWords[lang].book}
      </a>
    ),
    show.includes('call') && phone && (
      <a key="call" className="button" href={telephone(phone)}>
        {siteWords[lang].call} {phone}
      </a>
    ),
    show.includes('directions') && directions && (
      <a key="directions" className="button" href={directions}>
        {clinicWords[lang].directions}
      </a>
    ),
  ].filter(Boolean);
  return buttons.length ? <p className="buttons">{buttons}</p> : null;
}

/** The usual hours today, and the doctors who sit today, at each branch. */
export function todayAt({ site, lang }: Pick<SiteProps, 'site' | 'lang'>) {
  const { timezone } = site.organization;
  const now = new Date();
  const weekday = (locale: string, length: 'long' | 'short') =>
    new Intl.DateTimeFormat(locale, {
      weekday: length,
      timeZone: timezone,
    }).format(now);
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
    weekday('en-US', 'short'),
  );
  const boards = site.branches
    .map((branch) => ({
      branch,
      doctors: site.doctors.flatMap((doctor) => {
        const slots = doctor.hours.find((at) => at.branch === branch.slug)
          ?.weeklyHours[day];
        return slots?.length ? [{ doctor, slots }] : [];
      }),
    }))
    .filter(({ branch, doctors }) => branch.weeklyHours || doctors.length)
    .map(({ branch, doctors }) => ({
      branch,
      doctors,
      slots: branch.weeklyHours && (branch.weeklyHours[day] ?? []),
    }));
  return {
    day,
    title: siteWords[lang].today(weekday(`${lang}-IN`, 'long')),
    boards,
  };
}

/** The clinic's name board. */
function TodayBoard({ site, lang }: SiteProps) {
  const say = sayIn(lang);
  const bars = designOf(site) === 'pulse';
  const { title, boards } = todayAt({ site, lang });
  if (!boards.length) return null;
  return (
    <aside className="board" aria-labelledby="today">
      <h2 id="today">{title}</h2>
      {boards.map(({ branch, doctors, slots: open }) => (
        <div key={branch.slug} className="board-branch">
          {site.branches.length > 1 && <h3>{say(branch, 'name')}</h3>}
          {open && (
            <p className="board-hours">
              <Slots hours={slotsLabel(open, lang)} />
              {bars && <DayBar slots={open} />}
            </p>
          )}
          <FactList
            facts={doctors.map(({ doctor, slots }) => [
              say(doctor, 'displayName'),
              <Fragment key={doctor.id}>
                <Slots hours={slotsLabel(slots, lang)} />
                {bars && <DayBar slots={slots} />}
              </Fragment>,
            ])}
          />
          {bars && <DayScale />}
        </div>
      ))}
    </aside>
  );
}

export function DoctorHours({
  doctor,
  site,
  lang,
  large,
}: SiteProps & {
  doctor: PublicSiteDoctor;
  /** The timings of the doctor's own page, not a line on a card. */
  large?: boolean;
}) {
  const say = sayIn(lang);
  const rows = site.branches.flatMap((branch) => {
    const at = doctor.hours.find((hours) => hours.branch === branch.slug);
    return at?.weeklyHours.some((slots) => slots.length)
      ? [{ branch, weeklyHours: at.weeklyHours }]
      : [];
  });
  // The days listed are when the doctor sits, so days off are left out.
  return rows.map(({ branch, weeklyHours }) => (
    <div key={branch.slug} className="hours">
      {site.branches.length > 1 && (
        <p className="hours-branch">{say(branch, 'name')}</p>
      )}
      {large ? (
        <WeekTimings
          weeklyHours={weeklyHours}
          site={site}
          lang={lang}
          onlyOpen
        />
      ) : (
        <FactList facts={hoursFacts(weeklyHours, lang, true)} />
      )}
    </div>
  ));
}

export function DoctorFacts({
  doctor,
  lang,
}: {
  doctor: PublicSiteDoctor;
  lang: SiteLanguage;
}) {
  const say = sayIn(lang);
  const speciality = say(doctor, 'specialization');
  return (
    <>
      {speciality && <p className="speciality">{speciality}</p>}
      <FactList
        facts={[
          [siteWords[lang].qualifications, say(doctor, 'qualifications')],
          [
            clinicWords[lang].number,
            doctor.registrationNumber &&
              [doctor.registrationCouncil, doctor.registrationNumber]
                .filter(Boolean)
                .join(' '),
          ],
        ]}
      />
    </>
  );
}

/** The doctor's photo, or a drawing. */
export function DoctorPhoto({
  doctor,
  site,
}: {
  doctor: PublicSiteDoctor;
  site: LiveSite;
}) {
  // The name is next to the photo, so screen readers skip it.
  if (doctor.photoUrl)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="face"
        src={doctor.photoUrl}
        alt=""
        width={96}
        height={96}
      />
    );
  return (
    <Drawing
      pictures={site.content.pictures}
      index={site.doctors.indexOf(doctor)}
      child={/child|pa?ediatr/i.test(doctor.specialization ?? '')}
    />
  );
}

/** What a service costs at each branch, and with a doctor who charges more. */
export function Offers({
  site,
  lang,
  service,
  doctor,
}: Pick<SiteProps, 'site' | 'lang'> & {
  service: PublicSiteService;
  doctor?: PublicSiteDoctor | undefined;
}) {
  const say = sayIn(lang);
  const several = site.branches.length > 1;
  return service.offers.map((offer) => {
    const branch = site.branches.find(({ slug }) => slug === offer.branch);
    const others = doctor
      ? []
      : offer.doctors.flatMap(({ id, feePaise }) => {
          const other = site.doctors.find((item) => item.id === id);
          return other && feePaise !== null ? [{ other, feePaise }] : [];
        });
    return (
      <div key={offer.branch} className="offer">
        <FactList
          facts={[
            ...(several && branch
              ? ([
                  [say(branch, 'name'), feeText(feeAt(offer, doctor), lang)],
                ] as Facts)
              : []),
            ...others.map(({ other, feePaise }): Facts[number] => [
              [
                several && branch && say(branch, 'name'),
                say(other, 'displayName'),
              ]
                .filter(Boolean)
                .join(', '),
              feeText(feePaise, lang),
            ]),
          ]}
        />
        {offer.feeNote && <p className="note">{say(offer, 'feeNote')}</p>}
      </div>
    );
  });
}

/** On a doctor's own page the fee shown is that doctor's. */
const feeAt = (
  { doctors, feePaise }: PublicSiteService['offers'][number],
  doctor?: PublicSiteDoctor,
) => doctors.find(({ id }) => id === doctor?.id)?.feePaise ?? feePaise;

export function Services({
  site,
  lang,
  doctor,
  item: Item,
}: SiteProps & { doctor?: PublicSiteDoctor; item: 'h2' | 'h3' }) {
  const say = sayIn(lang);
  const several = site.branches.length > 1;
  const services = site.services
    .map((service) => ({
      ...service,
      offers: service.offers.filter(
        (offer) => !doctor || offer.doctors.some(({ id }) => id === doctor.id),
      ),
    }))
    .filter(({ offers }) => offers.length);
  const { pictures } = site.content;
  // A short list has room for pictures in Pulse.
  const drawn = designOf(site) === 'pulse' && services.length < 5;
  return (
    <ul className="services">
      {services.map((service, index) => (
        <li key={service.id}>
          {drawn &&
            (/\becg\b/i.test(service.name) ? (
              <PulseLine />
            ) : (
              <Drawing pictures={pictures} index={index} />
            ))}
          <div className="service-name">
            <Item>{say(service, 'name')}</Item>
            {!several && service.offers[0] && (
              <p
                className={
                  feeAt(service.offers[0], doctor) === null ? 'ask' : 'fee'
                }
              >
                {feeText(feeAt(service.offers[0], doctor), lang)}
              </p>
            )}
          </div>
          {service.description && <p>{say(service, 'description')}</p>}
          <Offers site={site} lang={lang} service={service} doctor={doctor} />
        </li>
      ))}
    </ul>
  );
}

export function Contacts({
  site,
  lang,
  item: Item,
}: Omit<SiteProps<PublicSite>, 'booking'> & { item: 'h2' | 'h3' }) {
  const say = sayIn(lang);
  const t = clinicWords[lang];
  const { phone } = site.organization;
  return (
    <div className="branches">
      {!site.branches.length && phone && (
        <p>
          <a href={telephone(phone)}>{phone}</a>
        </p>
      )}
      {site.branches.map((branch) => (
        <div key={branch.slug} className="branch">
          {site.branches.length > 1 && <Item>{say(branch, 'name')}</Item>}
          <address>
            <p>{addressText(branch, lang)}</p>
            {(branch.phone || phone) && (
              <p>
                <a href={telephone(branch.phone || phone)}>
                  {branch.phone || phone}
                </a>
              </p>
            )}
          </address>
          {branch.mapsUrl && (
            <p className="buttons">
              <a className="button" href={branch.mapsUrl}>
                {t.directions}
              </a>
            </p>
          )}
          {site.state === 'LIVE' && branch.registrationNumber && (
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
      ))}
    </div>
  );
}

type Reasons = Extract<SiteSection, { type: 'reasons' }>;

/** Common problems, each with the service for it and what that costs now. */
function ReasonList({
  section,
  site,
  lang,
  item: Item,
}: Omit<SiteProps, 'booking'> & { section: Reasons; item: 'h2' | 'h3' }) {
  const say = sayIn(lang);
  const page = sitePages(site).find(({ id }) => id === 'services');
  const emergency = textIn(section.emergency, lang);
  return (
    <>
      <ul className="reasons">
        {section.items.map(({ id, title, text, serviceId }) => {
          const service = site.services.find((item) => item.id === serviceId);
          const name = service && say(service, 'name');
          return (
            textIn(title, lang) && (
              <li key={id}>
                <Item>{textIn(title, lang)}</Item>
                {textIn(text, lang) && <p>{textIn(text, lang)}</p>}
                {service && (
                  <p className="reason-service">
                    {page ? (
                      <a href={siteHref(lang, page.slug)}>{name}</a>
                    ) : (
                      name
                    )}{' '}
                    <span className="fee">{feeRange(service, lang)}</span>
                  </p>
                )}
              </li>
            )
          );
        })}
      </ul>
      {emergency && <p className="emergency">{emergency}</p>}
    </>
  );
}

export function Paragraphs({ text }: { text: string }) {
  return text
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((paragraph, index) => (
      <p key={index} className="prose">
        {paragraph}
      </p>
    ));
}

export type SectionProps = SiteProps & {
  section: SiteSection;
  /** The intro that names the home page. */
  title: boolean;
  /** The first section under a page title, which already names it. */
  first: boolean;
};

/** What a section is called. Under a page title it needs no name of its own. */
export function headingOf(
  section: SiteSection,
  lang: SiteLanguage,
  first: boolean,
) {
  const t = siteWords[lang];
  const usual = {
    intro: '',
    text: '',
    list: '',
    doctors: clinicWords[lang].doctors,
    services: clinicWords[lang].services,
    timings: t.timings,
    contact: t.contact,
    photos: t.photos,
    questions: t.questions,
    steps: t.steps,
    reasons: t.reasons,
  }[section.type];
  return textIn(section.heading, lang) || (first ? '' : usual);
}

export function Section({ section, title, first, ...props }: SectionProps) {
  const { site, lang } = props;
  const say = sayIn(lang);
  const written = textIn(section.heading, lang);

  if (section.type === 'intro') {
    const Title = title ? 'h1' : 'h2';
    const text = textIn(section.text, lang);
    const name = say(site.organization, 'name');
    const { pictures = 'general' } = site.content;
    const design = designOf(site);
    const own = section.photo && photoOf(section.photo, site, lang);
    // Sunrise opens with a scene, and the other designs always with a photo.
    const scene = design === 'sunrise' && title;
    const photo =
      own ??
      (title && !scene
        ? photoOf(usualPhotos[pictures].intro, site, lang)
        : null);
    return (
      <>
        <section className="intro">
          {scene && (
            <SunriseScene pictures={pictures} photo={photo ?? undefined} />
          )}
          <div className="intro-inner">
            <div className="intro-copy">
              {/* The header need not repeat a name this large (see site.css). */}
              <Title
                data-name={!written || written === name || undefined}
                data-long={(written || name).length > 26 || undefined}
              >
                {written || name}
              </Title>
              {title && design === 'pulse' && <PulseLine />}
              <div className="intro-words">
                {text && <p className="lead">{text}</p>}
                <SiteButtons {...props} show={section.buttons} />
              </div>
            </div>
            {photo && !scene && (
              <div className="picture">
                <Photo photo={photo} />
              </div>
            )}
          </div>
        </section>
        {title && <TodayBoard {...props} />}
      </>
    );
  }

  const heading = headingOf(section, lang, first);
  const Item = heading ? 'h3' : 'h2';
  const doctorsPage = sitePages(site).some(({ id }) => id === 'doctors');
  const { pictures = 'general' } = site.content;
  const design = designOf(site);

  return (
    <section
      className={`section section-${section.type}${heading ? '' : ' untitled'}`}
    >
      {design === 'arch' && section.type === 'services' && <Mandala />}
      {design === 'arch' && section.type === 'contact' && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="backdrop"
          src={library[usualPhotos[pictures].contact.library].image.src}
          alt=""
          loading="lazy"
        />
      )}
      {heading && <h2>{heading}</h2>}
      <div className="section-body">
        {section.type === 'text' && (
          <>
            {section.photo && (
              <Photo photo={photoOf(section.photo, site, lang)} lazy />
            )}
            <div className="words">
              <Paragraphs text={textIn(section.text, lang)} />
            </div>
          </>
        )}
        {section.type === 'list' && (
          <ul className="points">
            {section.items
              .map((item) => textIn(item, lang))
              .filter(Boolean)
              .map((item) => (
                <li key={item}>{item}</li>
              ))}
          </ul>
        )}
        {section.type === 'doctors' && (
          <ul className="doctors">
            {site.doctors.map((doctor) => (
              <li key={doctor.id}>
                <DoctorPhoto doctor={doctor} site={site} />
                <div className="doctor">
                  <Item>
                    {doctorsPage ? (
                      <a href={siteHref(lang, `doctors/${doctor.slug}`)}>
                        {say(doctor, 'displayName')}
                      </a>
                    ) : (
                      say(doctor, 'displayName')
                    )}
                  </Item>
                  <DoctorFacts doctor={doctor} lang={lang} />
                  <DoctorHours {...props} doctor={doctor} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {section.type === 'services' && <Services {...props} item={Item} />}
        {section.type === 'timings' && (
          <div className="branches">
            {site.branches.map(
              (branch) =>
                branch.weeklyHours && (
                  <div key={branch.slug} className="branch">
                    {site.branches.length > 1 && (
                      <Item>{say(branch, 'name')}</Item>
                    )}
                    <WeekTimings
                      weeklyHours={branch.weeklyHours}
                      site={site}
                      lang={lang}
                    />
                  </div>
                ),
            )}
          </div>
        )}
        {section.type === 'contact' && (
          <Contacts site={site} lang={lang} item={Item} />
        )}
        {section.type === 'photos' && (
          <ul className="photos">
            {section.photos.map(
              (photo) =>
                site.photos[photo.id] && (
                  <li key={photo.id}>
                    <Photo photo={photoOf(photo, site, lang)} lazy />
                  </li>
                ),
            )}
          </ul>
        )}
        {section.type === 'steps' && (
          <ol className="steps">
            {section.items
              .filter(({ title }) => textIn(title, lang))
              .map(({ title, text }, index) => (
                <li key={index}>
                  <Item>{textIn(title, lang)}</Item>
                  {textIn(text, lang) && <p>{textIn(text, lang)}</p>}
                </li>
              ))}
          </ol>
        )}
        {section.type === 'reasons' && (
          <ReasonList section={section} site={site} lang={lang} item={Item} />
        )}
        {section.type === 'questions' &&
          section.items.map(({ question, answer }, index) => (
            <details key={index} className="question">
              <summary>{textIn(question, lang)}</summary>
              <Paragraphs text={textIn(answer, lang)} />
            </details>
          ))}
      </div>
    </section>
  );
}
