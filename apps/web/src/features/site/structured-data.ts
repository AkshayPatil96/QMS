import type { PublicSite, SiteLanguage } from '@qms/types';
import { sayIn, textIn } from '@/lib/clinic-text';
import { weekdayNames } from '@/lib/presentation';
import { siteHref, type SiteView } from '@/lib/site';

type Shown = Exclude<SiteView, { kind: 'redirect' | 'missing' }>;

const schemaTypes: Record<string, string> = {
  DENTAL_CLINIC: 'Dentist',
  DIAGNOSTIC_LAB: 'DiagnosticLab',
  HOSPITAL: 'Hospital',
  NURSING_HOME: 'Hospital',
};

const cities = (site: PublicSite, lang: SiteLanguage) => [
  ...new Set(site.branches.map((branch) => sayIn(lang)(branch, 'city'))),
];

/** The title, description and address path of a page. */
export function pageSummary(site: PublicSite, view: Shown, lang: SiteLanguage) {
  const say = sayIn(lang);
  const name = say(site.organization, 'name');
  const place = [name, ...cities(site, lang)].join(', ');
  if (view.kind === 'doctor') {
    const { doctor } = view;
    const known = [
      say(doctor, 'displayName'),
      say(doctor, 'specialization'),
      say(doctor, 'qualifications'),
    ].filter(Boolean);
    return {
      path: `doctors/${doctor.slug}`,
      title: `${known[0]} | ${name}`,
      description: `${known.join(', ')}. ${place}.`,
    };
  }
  if (view.kind === 'paused' || view.page.id === 'home')
    return {
      path: '',
      title: place,
      description:
        (view.kind === 'page' && textIn(view.page.description, lang)) ||
        `${place}.`,
    };
  const title = textIn(view.page.title, lang);
  return {
    path: view.page.slug,
    title: `${title} | ${name}`,
    description: textIn(view.page.description, lang) || `${title}. ${place}.`,
  };
}

/** Facts for search engines: the clinic at each branch, or one doctor. */
export function structuredData(
  site: PublicSite,
  view: Shown,
  lang: SiteLanguage,
  origin: string,
) {
  const say = sayIn(lang);
  const { organization, branches } = site;
  const clinics = branches.map((branch) => ({
    '@type': schemaTypes[branch.establishmentType ?? ''] ?? 'MedicalClinic',
    '@id': `${origin}/#${branch.slug}`,
    name:
      branches.length > 1
        ? `${say(organization, 'name')}, ${say(branch, 'name')}`
        : say(organization, 'name'),
    url: origin + siteHref(lang),
    telephone: branch.phone || organization.phone || undefined,
    logo: organization.logoUrl ?? undefined,
    hasMap: branch.mapsUrl ?? undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: [say(branch, 'addressLine1'), say(branch, 'addressLine2')]
        .filter(Boolean)
        .join(', '),
      addressLocality: say(branch, 'city'),
      addressRegion: branch.state,
      postalCode: branch.postalCode,
      addressCountry: 'IN',
    },
    openingHoursSpecification: branch.weeklyHours?.flatMap((slots, day) =>
      slots.map(({ open, close }) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: weekdayNames[day],
        opens: open,
        closes: close,
      })),
    ),
  }));
  if (
    view.kind === 'paused' ||
    (view.kind === 'page' && view.page.id === 'home')
  )
    return { '@context': 'https://schema.org', '@graph': clinics };
  if (view.kind !== 'doctor') return null;
  const { doctor } = view;
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: say(doctor, 'displayName'),
    url: origin + siteHref(lang, `doctors/${doctor.slug}`),
    jobTitle: say(doctor, 'specialization') || undefined,
    image: doctor.photoUrl ?? undefined,
    identifier: doctor.registrationNumber
      ? {
          '@type': 'PropertyValue',
          propertyID: doctor.registrationCouncil ?? 'Medical registration',
          value: doctor.registrationNumber,
        }
      : undefined,
    worksFor: clinics.filter((_, index) =>
      site.state === 'LIVE'
        ? site.services.some(({ offers }) =>
            offers.some(
              ({ branch, doctors }) =>
                branch === branches[index]?.slug &&
                doctors.some(({ id }) => id === doctor.id),
            ),
          )
        : false,
    ),
  };
}
