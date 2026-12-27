import type {
  BusinessCategory,
  EstablishmentType,
  FeatureKey,
  OrganizationRole,
  PaymentMethod,
  WebsiteTier,
} from '@qms/types';

export const establishmentLabels: Record<EstablishmentType, string> = {
  CLINIC: 'Clinic',
  DENTAL_CLINIC: 'Dental clinic',
  PHYSIOTHERAPY: 'Physiotherapy centre',
  AYUSH: 'Ayurveda or homoeopathy clinic',
  DIAGNOSTIC_LAB: 'Pathology or diagnostic lab',
  IMAGING_CENTRE: 'Radiology or imaging centre',
  DAY_CARE: 'Day-care centre',
  NURSING_HOME: 'Nursing or maternity home',
  HOSPITAL: 'Hospital',
};

// Customer, provider and service labels suggested for each establishment.
export const establishmentTerms: Record<
  EstablishmentType,
  [string, string, string]
> = {
  CLINIC: ['Patient', 'Doctor', 'Consultation'],
  DENTAL_CLINIC: ['Patient', 'Dentist', 'Treatment'],
  PHYSIOTHERAPY: ['Patient', 'Physiotherapist', 'Session'],
  AYUSH: ['Patient', 'Doctor', 'Consultation'],
  DIAGNOSTIC_LAB: ['Patient', 'Technician', 'Test'],
  IMAGING_CENTRE: ['Patient', 'Radiologist', 'Scan'],
  DAY_CARE: ['Patient', 'Doctor', 'Procedure'],
  NURSING_HOME: ['Patient', 'Doctor', 'Consultation'],
  HOSPITAL: ['Patient', 'Doctor', 'Consultation'],
};

export function categoryForEstablishment(
  type: EstablishmentType,
): BusinessCategory {
  return type === 'DIAGNOSTIC_LAB' || type === 'IMAGING_CENTRE'
    ? 'DIAGNOSTICS'
    : 'HEALTHCARE';
}

export const categoryLabels: Record<BusinessCategory, string> = {
  HEALTHCARE: 'Healthcare',
  BEAUTY_AND_WELLNESS: 'Beauty and wellness',
  DIAGNOSTICS: 'Diagnostics',
  AUTOMOTIVE: 'Automotive',
  RESTAURANT: 'Restaurant',
  RETAIL: 'Retail',
  OTHER: 'Other',
};
export const featureLabels: Record<FeatureKey, string> = {
  TOKENS: 'Tokens',
  APPOINTMENTS: 'Appointments',
  WHATSAPP: 'WhatsApp',
  WEBSITE: 'Website',
};
export const websiteTierLabels: Record<WebsiteTier, string> = {
  HOME: 'Home page',
  FULL: 'Full website',
  CUSTOM: 'Custom website',
};
/** A bought feature's name, with the size of a website. */
export const featureName = ({
  feature,
  websiteTier,
}: {
  feature: FeatureKey;
  websiteTier?: WebsiteTier | null;
}) =>
  websiteTier
    ? `${featureLabels[feature]} (${websiteTierLabels[websiteTier].toLowerCase()})`
    : featureLabels[feature];
export const paymentMethodLabels: Record<PaymentMethod, string> = {
  UPI: 'UPI',
  BANK: 'Bank transfer',
  CASH: 'Cash',
  OTHER: 'Other',
};
// Pages by path and settings by tab.
const queueScreens = [
  'my-queue',
  'workspace',
  'queue',
  'tokens',
  'queue-settings',
  'displays',
  'analytics',
  'booking',
  'qr',
];

/** Whether a page or settings tab belongs to the plan; the rest is always on. */
export function planShows(
  features: FeatureKey[],
  screen: string,
  sessionOpen = false,
) {
  if (screen === 'notifications') return features.includes('WHATSAPP');
  if (screen === 'website') return features.includes('WEBSITE');
  return (
    !queueScreens.includes(screen) ||
    features.includes('TOKENS') ||
    features.includes('APPOINTMENTS') ||
    // Patients already in line can be served after the feature is turned off.
    sessionOpen
  );
}

/** Reminders start 7 days before the last paid day. */
export const endsSoon = (activeUntil: string, now = Date.now()) =>
  Date.parse(activeUntil) - now <= 7 * 86_400_000;

const supportContact = process.env.NEXT_PUBLIC_SUPPORT_CONTACT;
export const contactUs = (purpose: string) =>
  `Contact us${supportContact ? ` at ${supportContact}` : ''} ${purpose}.`;

export const roleLabels: Record<OrganizationRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Administrator',
  RECEPTIONIST: 'Receptionist',
  SERVICE_PROVIDER: 'Service provider',
};
export const canManage = (role: OrganizationRole) =>
  role === 'OWNER' || role === 'ADMIN';

export const roleDescriptions: Record<OrganizationRole, string> = {
  OWNER: 'Full control, including staff, settings and other owners.',
  ADMIN:
    'Sets up branches, services, providers and staff. Can’t manage owners.',
  RECEPTIONIST:
    'Runs the front desk: adds walk-ins, checks people in, calls tokens.',
  SERVICE_PROVIDER:
    'Sees their own queue and calls, starts and completes their own tokens.',
};

// ponytail: English-only pluralization; swap for Intl-aware labels when locales beyond en ship.
export function plural(word: string) {
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  return `${word}s`;
}

/** "1 token", "2 tokens". */
export function count(value: number, word: string) {
  return `${value} ${value === 1 ? word : plural(word)}`;
}

export type Terms = {
  customer: string;
  customers: string;
  provider: string;
  providers: string;
  service: string;
  services: string;
};

export function termsFrom(labels: {
  customerLabel: string;
  providerLabel: string;
  serviceLabel: string;
}): Terms {
  return {
    customer: labels.customerLabel,
    customers: plural(labels.customerLabel),
    provider: labels.providerLabel,
    providers: plural(labels.providerLabel),
    service: labels.serviceLabel,
    services: plural(labels.serviceLabel),
  };
}

export function dateLabel(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** A calendar day (YYYY-MM-DD), the same in every timezone. */
export function calendarDateLabel(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// Session dates are calendar days (YYYY-MM-DD); format in UTC so no offset shifts the day.
export function serviceDateLabel(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

// en-CA formats as YYYY-MM-DD, matching session service dates.
export function isPastServiceDay(serviceDate: string, timeZone: string) {
  return (
    serviceDate.slice(0, 10) <
    new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())
  );
}

// Month names avoid the 12/11 vs 11/12 ambiguity of numeric dates.
export function dateTimeLabel(value: string) {
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const toSlug = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// Chromium still reports some legacy IANA ids; stored data uses the current names.
const legacyZones: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Godthab': 'America/Nuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
};
const zones =
  typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('timeZone').map(
        (zone) => legacyZones[zone] ?? zone,
      )
    : [];
const commonZones = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'UTC'];
export const timeZoneOptions = [
  ...new Set([...commonZones, ...zones.sort()]),
].map((value) => ({
  value,
  label: value.replaceAll('_', ' '),
}));

// Screens that still show example data stay hidden unless this is set, so a
// client demo never lands on made-up numbers.
export const showPreviews = process.env.NEXT_PUBLIC_SHOW_PREVIEWS === 'true';
export const previewAdminSections = [
  'users',
  'usage',
  'audit',
  'health',
  'settings',
];
export const previewResources = ['workspace'];
/** The operator's page and the API list it shows. */
export const websiteRequestsPath = '/admin/website-requests';

// Spell the prefix so a TV reads "GC1-012" as "G C 1, 12" rather than a word.
const spell = (text: string) => text.split('').join(' ');
export function tokenAnnouncement(label: string, counter: string | null) {
  const dash = label.lastIndexOf('-');
  const tail = label.slice(dash + 1);
  const spoken =
    dash < 0
      ? spell(label)
      : `${spell(label.slice(0, dash))}, ${/^\d+$/.test(tail) ? Number(tail) : spell(tail)}`;
  return `Token ${spoken}. Please go to ${counter ?? 'reception'}.`;
}

export const weekdayShort = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  mr: ['रवि', 'सोम', 'मंगळ', 'बुध', 'गुरु', 'शुक्र', 'शनि'],
  hi: ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'],
};
const closedWord = { en: 'Closed', mr: 'बंद', hi: 'बंद' };
export const weekdayNames = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
// Indian business weeks read Monday first.
export const mondayFirst = [1, 2, 3, 4, 5, 6, 0];

export function clockLabel(time: string) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

export function slotsLabel(
  slots: { open: string; close: string }[],
  lang: RateCardLanguage = 'en',
) {
  return (
    slots
      .map(({ open, close }) => `${clockLabel(open)}–${clockLabel(close)}`)
      .join(', ') || closedWord[lang]
  );
}

/** Consecutive days with the same hours share a row: Mon–Fri, Sat, Sun. */
export function hoursSummary(
  weeklyHours: { open: string; close: string }[][],
  lang: RateCardLanguage = 'en',
) {
  const names = weekdayShort[lang];
  const rows: {
    days: string;
    hours: string;
    slots: { open: string; close: string }[];
  }[] = [];
  let first = mondayFirst[0]!;
  let last = first;
  const hours = (day: number) => slotsLabel(weeklyHours[day] ?? [], lang);
  for (const day of [...mondayFirst.slice(1), undefined]) {
    if (day !== undefined && hours(day) === hours(last)) {
      last = day;
      continue;
    }
    rows.push({
      days: first === last ? names[first]! : `${names[first]}–${names[last]}`,
      hours: hours(last),
      slots: weeklyHours[last] ?? [],
    });
    if (day !== undefined) first = last = day;
  }
  return rows;
}

/** "Today", "Tomorrow" or a short date for a YYYY-MM-DD day in the zone. */
export function dayLabel(date: string, timeZone: string, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return serviceDateLabel(date);
}

export function openingLabel(
  instant: string,
  timeZone: string,
  now = new Date(),
) {
  const at = new Date(instant);
  const day = (time: Date) =>
    Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone }).format(time));
  const days = Math.round((day(at) - day(now)) / 86_400_000);
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(at);
  if (days === 0) return `today at ${time}`;
  if (days === 1) return `tomorrow at ${time}`;
  const date = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(at);
  return `${date} at ${time}`;
}

// Whole rupees drop the decimals; anything else shows both paise digits.
const rupees = (digits: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const wholeRupees = rupees(0);
const exactRupees = rupees(2);
export const formatFee = (paise: number | null) =>
  paise === null
    ? null
    : paise === 0
      ? 'Free'
      : (paise % 100 ? exactRupees : wholeRupees).format(paise / 100);

export const rateCardLanguages = ['en', 'mr', 'hi'] as const;
export type RateCardLanguage = (typeof rateCardLanguages)[number];

export function rateCardHref(
  slug: string,
  { branch, lang }: { branch?: string; lang?: RateCardLanguage },
) {
  const params = new URLSearchParams();
  if (branch) params.set('branch', branch);
  if (lang && lang !== 'en') params.set('lang', lang);
  const query = params.size ? `?${params}` : '';
  return `/c/${encodeURIComponent(slug)}/rates${query}`;
}
