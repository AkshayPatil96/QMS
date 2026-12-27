import { z } from 'zod';

export const siteLanguages = ['en', 'mr', 'hi'] as const;
export const siteDesigns = ['sunrise', 'pulse', 'arch'] as const;

/** Colours, of which each design has four. Brand is the clinic's own colour. */
export const sitePalettes = [
  'teal',
  'blue',
  'plum',
  'marigold',
  'indigo',
  'green',
  'brand',
] as const;
/** Sets of drawings, by the kind of clinic they suit. */
export const sitePictures = [
  'general',
  'dental',
  'physiotherapy',
  'ayurveda',
  'laboratory',
] as const;
/**
 * Photos that every clinic can use for a general picture, never for a branch,
 * a doctor or the gallery. The web app has the files.
 */
export const libraryPhotos = [
  'blood-pressure',
  'stethoscope',
  'doctor-typing',
  'vegetables',
  'toothpaste',
  'toothbrush',
  'bamboo-toothbrushes',
  'stairs',
  'stretching',
  'running',
  'mortar-and-herbs',
  'turmeric',
  'spices',
  'ferns',
  'leaves',
  'green-leaves',
  'maple',
  'test-tubes',
  'microscope',
  'old-microscope',
] as const;
/**
 * Websites designed for one clinic, each by the name of its folder in the web
 * app. A demo shows clinics what we can make and belongs to an invented one.
 */
export const customSites = {
  'pearl-dental': { label: 'Pearl Dental', demo: true },
  movewell: { label: 'MoveWell', demo: true },
} as const satisfies Record<string, { label: string; demo: boolean }>;
export type CustomSiteName = keyof typeof customSites;

/** Limits of a request for a custom website. */
export const requestLimits = { links: 5, link: 500, wishes: 2000 } as const;

/**
 * The address of a website a clinic likes, from what someone typed or pasted.
 * Null when it is not one. Only shown as text and as a link, never opened by us.
 */
export function referenceLink(input: string) {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  return !url.username &&
    !url.password &&
    url.hostname.includes('.') &&
    url.href.length <= requestLimits.link
    ? url.href
    : null;
}
export const siteButtons = ['queue', 'call', 'directions'] as const;

// Every site has these pages. Their path is their id, except Home.
export const fixedSitePages = [
  'home',
  'about',
  'doctors',
  'services',
  'gallery',
  'faq',
  'contact',
  'terms',
  'privacy',
] as const;
/** The Home page tier has only these, and none of them can be hidden. */
export const homeTierPages: readonly string[] = ['home', 'terms', 'privacy'];

// Clinics can't take names that we use or that visitors would trust as ours.
const reservedAddresses = new Set([
  'admin',
  'api',
  'app',
  'assets',
  'auth',
  'billing',
  'blog',
  'cdn',
  'dashboard',
  'demo',
  'dev',
  'docs',
  'files',
  'ftp',
  'help',
  'imap',
  'login',
  'mail',
  'media',
  'ns1',
  'ns2',
  'pop',
  'site',
  'sites',
  'smtp',
  'staging',
  'static',
  'status',
  'support',
  'test',
  'web',
  'webmail',
  'www',
]);
const addressPattern = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

/** Whether a clinic can have this as its free address. */
export const isSiteAddress = (address: string) =>
  addressPattern.test(address) &&
  !address.startsWith('xn--') &&
  !reservedAddresses.has(address);

/** The clinic's free address in a host such as city-care.example.in, or null. */
export function siteAddressOf(host: string, sitesDomain: string | undefined) {
  if (!sitesDomain || !host.endsWith(`.${sitesDomain}`)) return null;
  const address = host.slice(0, -sitesDomain.length - 1);
  return isSiteAddress(address) ? address : null;
}

const domainPattern =
  /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/**
 * The domain in what someone typed or pasted, such as https://www.citycare.in/.
 * It never starts with www. Null when there is no domain in it.
 */
export function siteDomain(input: string) {
  const [host = ''] = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split(/[/?#:]/, 1);
  const domain = host.replace(/^www\./, '').replace(/\.$/, '');
  return domainPattern.test(domain) ? domain : null;
}

export const siteLimits = {
  pages: 20,
  sections: 20,
  photos: 40,
  items: 40,
  steps: 8,
  reasons: 12,
  text: 5000,
  bytes: 500 * 1024,
} as const;

// Plain text in up to three languages. Blank text is the same as none.
function siteText(max: number) {
  const text = z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || undefined)
    .optional();
  return z.strictObject({ en: text, mr: text, hi: text });
}

const id = z.string().regex(/^[a-z0-9-]{1,40}$/);
const photo = z.strictObject({
  id: z.uuid(),
  description: siteText(300).optional(),
});
const anyPhoto = z.union([
  photo,
  z.strictObject({ library: z.enum(libraryPhotos) }),
]);
const section = {
  id,
  hidden: z.boolean().optional(),
  heading: siteText(160).optional(),
};
const different = (values: string[]) => new Set(values).size === values.length;

const siteSectionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...section,
    type: z.literal('intro'),
    text: siteText(1000).optional(),
    photo: anyPhoto.nullable(),
    buttons: z
      .array(z.enum(siteButtons))
      .refine(different, 'Use a button once'),
  }),
  z.strictObject({
    ...section,
    type: z.literal('text'),
    text: siteText(siteLimits.text).optional(),
    photo: anyPhoto.nullable(),
  }),
  z.strictObject({
    ...section,
    type: z.literal('list'),
    items: z.array(siteText(300)).max(siteLimits.items),
  }),
  z.strictObject({ ...section, type: z.literal('doctors') }),
  z.strictObject({ ...section, type: z.literal('services') }),
  z.strictObject({ ...section, type: z.literal('timings') }),
  z.strictObject({ ...section, type: z.literal('contact') }),
  z.strictObject({
    ...section,
    type: z.literal('photos'),
    photos: z.array(photo).max(siteLimits.photos),
  }),
  z.strictObject({
    ...section,
    type: z.literal('questions'),
    items: z
      .array(
        z.strictObject({ question: siteText(300), answer: siteText(2000) }),
      )
      .max(siteLimits.items),
  }),
  z.strictObject({
    ...section,
    type: z.literal('steps'),
    items: z
      .array(z.strictObject({ title: siteText(120), text: siteText(500) }))
      .max(siteLimits.steps),
  }),
  z.strictObject({
    ...section,
    type: z.literal('reasons'),
    items: z
      .array(
        z.strictObject({
          id,
          title: siteText(120),
          text: siteText(500),
          // Not checked: a service can also be removed later. Then no fee shows.
          serviceId: z.uuid().optional(),
        }),
      )
      .max(siteLimits.reasons)
      .refine(
        (items) => different(items.map((item) => item.id)),
        'Reason ids must be different',
      ),
    emergency: siteText(500).optional(),
  }),
]);

const fixedPages: readonly string[] = fixedSitePages;
// Paths that mean something else on a site.
const reservedSlugs: readonly string[] = [...siteLanguages, ...fixedPages];

const sitePageSchema = z
  .strictObject({
    id,
    slug: z
      .string()
      .max(60)
      .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, 'Use small letters, digits and -'),
    title: siteText(80).refine(({ en }) => !!en, 'Enter a title in English'),
    description: siteText(300).optional(),
    hidden: z.boolean().optional(),
    sections: z
      .array(siteSectionSchema)
      .max(siteLimits.sections)
      .refine(
        (sections) => different(sections.map((item) => item.id)),
        'Section ids must be different',
      ),
  })
  .refine(
    ({ id, slug }) =>
      fixedPages.includes(id)
        ? slug === (id === 'home' ? '' : id)
        : slug && !reservedSlugs.includes(slug),
    { path: ['slug'], message: 'Choose another address for this page' },
  )
  .refine(({ id, hidden }) => !hidden || !homeTierPages.includes(id), {
    path: ['hidden'],
    message: 'This page can’t be hidden',
  });

// Old published versions are read with this schema for as long as they exist,
// so a new field must be optional, and a section type, a palette or a library
// photo can never be dropped. A design can, once another one takes its name.
export const siteContentSchema = z
  .strictObject({
    design: z
      .enum([...siteDesigns, 'courtyard', 'signboard', 'letterhead'])
      .transform((name) => {
        if (name === 'courtyard') return 'sunrise';
        if (name === 'signboard') return 'pulse';
        return name === 'letterhead' ? 'arch' : name;
      }),
    palette: z.enum(sitePalettes).optional(),
    pictures: z.enum(sitePictures).optional(),
    languages: z
      .array(z.enum(siteLanguages))
      .refine(
        (languages) => languages.includes('en') && different(languages),
        'English is always on, and each language is listed once',
      ),
    pages: z
      .array(sitePageSchema)
      .max(siteLimits.pages)
      .refine(
        (pages) =>
          different(pages.map((page) => page.id)) &&
          different(pages.map((page) => page.slug)),
        'Each page needs its own address',
      )
      .refine(
        (pages) =>
          homeTierPages.every((id) => pages.some((page) => page.id === id)),
        'Home, Terms and Privacy are required',
      ),
  })
  .refine(
    (content) =>
      new TextEncoder().encode(JSON.stringify(content)).length <=
      siteLimits.bytes,
    'The website has too much text',
  );

type Content = z.output<typeof siteContentSchema>;

/** What visitors get: no hidden pages or sections, and only what the tier has. */
export function visibleSite(content: Content, tier: 'HOME' | 'FULL'): Content {
  return {
    ...content,
    pages: content.pages
      .filter(
        ({ id, hidden }) =>
          !hidden && (tier === 'FULL' || homeTierPages.includes(id)),
      )
      .map((page) => ({
        ...page,
        sections: page.sections.filter(({ hidden }) => !hidden),
      })),
  };
}

/** The first address like the clinic's slug that nobody has yet. */
export function freeSiteAddress(slug: string, taken: readonly string[]) {
  // Room for "-clinic" or a number within 63 characters.
  const name = slug.slice(0, 54).replace(/-+$/, '');
  const base = isSiteAddress(name) ? name : `${name}-clinic`;
  let address = base;
  for (let next = 2; taken.includes(address); next += 1)
    address = `${base}-${next}`;
  return address;
}

/**
 * What the website should cost next to Tokens, Appointments and WhatsApp. The
 * operator still sets the price.
 */
export function websiteOffer(otherFeatures: number) {
  if (otherFeatures >= 3) return 'FULL_FREE';
  return otherFeatures === 2 ? 'HOME_FREE' : 'CHARGED';
}
