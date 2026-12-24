import { z } from 'zod';
import {
  emailSchema,
  mapsUrlHint,
  mapsUrlMax,
  mapsUrlPattern,
  type TranslatableEntity,
  translatableFields,
  translationLocales,
} from '@qms/validation';
import type { Branch, Provider, WeeklyHours } from '@qms/types';
import type { Field, FormValues, Option } from '@/components/record-form';
import { weeklyHoursError, type HoursSource } from '@/components/weekly-hours';
import {
  categoryLabels,
  establishmentLabels,
  roleLabels,
  timeZoneOptions,
  toSlug,
} from '@/lib/presentation';

export const statusOptions: Option[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];
export const categoryOptions = Object.entries(categoryLabels).map(
  ([value, label]) => ({ value, label }),
);
export const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({
  value,
  label,
}));

const slug = z
  .string()
  .trim()
  .max(80)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Use lowercase letters, numbers and hyphens',
  );
const brandColor = z
  .string()
  .trim()
  .refine(
    (value) => !value || /^#[0-9a-f]{6}$/i.test(value),
    'Enter a hex color such as #0F766E',
  );
const timeZone = z
  .string()
  .trim()
  .refine((value) => {
    if (!value) return true;
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Enter an IANA timezone, such as Asia/Kolkata');

export const profileFields: Field[] = [
  { name: 'name', label: 'Organization name', required: true },
  {
    name: 'slug',
    label: 'Organization slug',
    required: true,
    validation: slug,
    hint: 'Part of your booking link. Changing it breaks links and QR codes you have already shared.',
  },
  {
    name: 'businessCategory',
    label: 'Business category',
    required: true,
    options: categoryOptions,
  },
  {
    name: 'timezone',
    label: 'Timezone',
    validation: timeZone,
    options: timeZoneOptions,
  },
  {
    name: 'email',
    label: 'Organization email',
    required: true,
    type: 'email',
    validation: emailSchema,
  },
  {
    name: 'phone',
    label: 'Organization phone',
    required: true,
    type: 'tel',
    hint: '7–15 digits. Spaces and dashes are fine.',
  },
];

// Businesses edit these on the Branding tab; platform admins see them with the profile.
export const brandingFields: Field[] = [
  { name: 'logoUrl', label: 'Logo URL', type: 'url', full: true },
  {
    name: 'brandColor',
    label: 'Brand color',
    validation: brandColor,
    hint: 'Hex code such as #0F766E. Used on the booking and tracking pages.',
  },
];

export const branchFields: Field[] = [
  { name: 'name', label: 'Branch name', required: true },
  {
    name: 'slug',
    label: 'Branch slug',
    required: true,
    validation: slug,
    derivedFrom: { field: 'name', transform: toSlug },
    hint: 'Filled from the branch name. Lowercase letters, numbers and hyphens.',
  },
  {
    name: 'establishmentType',
    label: 'Establishment type',
    options: Object.entries(establishmentLabels).map(([value, label]) => ({
      value,
      label,
    })),
    hint: 'Used for registration details and disclosures.',
  },
  { name: 'addressLine1', label: 'Address line 1', required: true },
  { name: 'addressLine2', label: 'Address line 2' },
  { name: 'city', label: 'City', required: true },
  { name: 'state', label: 'State or region', required: true },
  { name: 'postalCode', label: 'Postal code', required: true },
  { name: 'country', label: 'Country' },
  { name: 'phone', label: 'Branch phone', type: 'tel' },
  ...registrationFields(),
  {
    name: 'timezone',
    label: 'Branch timezone',
    validation: timeZone,
    options: timeZoneOptions,
    hint: 'Leave as None to use the organization timezone.',
  },
];

function registrationFields(): Field[] {
  const group = 'Registration';
  return [
    {
      name: 'registrationNumber',
      label: 'Registration number',
      group,
      validation: z.string().trim().max(60),
    },
    {
      name: 'registrationAuthority',
      label: 'Issuing authority',
      group,
      validation: z.string().trim().max(160),
      hint: 'For example, the municipal corporation or district authority.',
    },
    {
      name: 'registrationValidUntil',
      label: 'Valid until',
      type: 'date',
      group,
    },
  ];
}

export const hoursField = (
  label: string,
  hint: string,
  copyFrom: HoursSource[],
): Field => ({
  name: 'weeklyHours',
  label,
  type: 'hours',
  full: true,
  hint,
  copyFrom,
  validation: z.string().superRefine((value, context) => {
    const hours = hoursValue(value);
    const message = hours && weeklyHoursError(hours);
    if (message) context.addIssue({ code: 'custom', message });
  }),
});
export const hoursValue = (value = '') =>
  value ? (JSON.parse(value) as WeeklyHours) : null;

/** What patients need to visit: not asked while onboarding an organization. */
export const visitFields = (copyFrom: HoursSource[]): Field[] =>
  [
    {
      name: 'mapsUrl',
      label: 'Google Maps link',
      full: true,
      validation: z
        .string()
        .trim()
        .max(mapsUrlMax)
        .refine((value) => !value || mapsUrlPattern.test(value), mapsUrlHint),
      hint: 'In Google Maps, open the clinic, choose Share and copy the link. Patients get a Directions button.',
    },
    hoursField(
      'Opening hours',
      'Shown to patients on your public pages. Queues keep their own hours. With no hours on any day, nothing is shown.',
      copyFrom,
    ),
  ].map((field) => ({ ...field, group: 'Directions and opening hours' }));

export function certificateField(
  organizationId: string,
  branch: Branch | null,
): Field {
  return {
    name: 'registrationCertificateId',
    label: 'Registration certificate',
    type: 'file',
    group: 'Registration',
    full: true,
    hint: 'PDF or image up to 10 MB. Only your staff can open it.',
    media: {
      kind: 'REGISTRATION_CERTIFICATE',
      organizationId,
      preview: branch?.registrationCertificate && {
        url: null,
        fileName: branch.registrationCertificate.fileName,
      },
    },
  };
}

export function photoField(
  organizationId: string,
  provider: Provider | null,
): Field {
  return {
    name: 'photoId',
    label: 'Photo',
    type: 'file',
    full: true,
    hint: 'JPEG, PNG or WEBP up to 5 MB. Patients see it only when Settings, Branding shows doctor photos.',
    media: {
      kind: 'PROVIDER_PHOTO',
      organizationId,
      preview: provider?.photoUrl
        ? { url: provider.photoUrl, fileName: 'Photo' }
        : null,
    },
  };
}

export const credentialFields: Field[] = [
  {
    name: 'qualifications',
    label: 'Qualifications',
    validation: z.string().trim().max(200),
    hint: 'For example, MBBS, MD (Medicine).',
  },
  {
    name: 'registrationCouncil',
    label: 'Registration council',
    validation: z.string().trim().max(160),
    hint: 'For example, Maharashtra Medical Council.',
  },
  {
    name: 'registrationNumber',
    label: 'Registration number',
    validation: z.string().trim().max(60),
  },
];

const languageNames = {
  mr: { group: 'Marathi (मराठी)', label: 'Marathi' },
  hi: { group: 'Hindi (हिंदी)', label: 'Hindi' },
};
const separator = '__';

// Marathi and Hindi boxes for an entity's translatable fields, named like
// mr__name. Empty boxes fall back to English on public pages.
export function translationFields<E extends TranslatableEntity>(
  entity: E,
  labels: Record<keyof (typeof translatableFields)[E], string>,
): Field[] {
  const limits: Record<string, number> = translatableFields[entity];
  const names = labels as Record<string, string>;
  return translationLocales.flatMap((lang) =>
    Object.keys(limits).map((field) => ({
      name: `${lang}${separator}${field}`,
      label: `${names[field] ?? field} in ${languageNames[lang].label}`,
      lang,
      group: languageNames[lang].group,
      type: field === 'description' ? ('textarea' as const) : undefined,
      full: field === 'description',
      validation: z
        .string()
        .trim()
        .max(limits[field] ?? 0),
    })),
  );
}

export const terminologyFields: Field[] = [
  {
    name: 'customerLabel',
    label: 'Customer label',
    required: true,
    hint: 'Singular, such as Patient or Guest.',
  },
  {
    name: 'providerLabel',
    label: 'Provider label',
    required: true,
    hint: 'Singular, such as Doctor or Dentist.',
  },
  {
    name: 'serviceLabel',
    label: 'Service label',
    required: true,
    hint: 'Singular, such as Consultation. Used in navigation and booking.',
  },
  {
    name: 'defaultLocale',
    label: 'Default locale',
    required: true,
    hint: 'For example, en-IN',
  },
];

export function initialValues(fields: Field[], source: object): FormValues {
  const entries = new Map<string, unknown>(Object.entries(source));
  const translations = (entries.get('translations') ?? {}) as Record<
    string,
    Record<string, string> | undefined
  >;
  return Object.fromEntries(
    fields.map(({ name, type }) => {
      const [lang, field] = name.split(separator);
      const value = field
        ? translations[lang ?? '']?.[field]
        : entries.get(name);
      const text =
        type === 'hours' && value ? JSON.stringify(value) : String(value ?? '');
      // Dates arrive as midnight UTC timestamps; the input wants the date.
      return [name, type === 'date' ? text.slice(0, 10) : text];
    }),
  );
}

// Moves mr__name style values into a translations object. Returns undefined
// when the form had no translation fields, so the saved value is untouched.
export function splitTranslations(values: FormValues) {
  const rest: FormValues = {};
  const translations: Record<string, Record<string, string>> = {};
  let present = false;
  for (const [name, value] of Object.entries(values)) {
    const [lang, field] = name.split(separator);
    if (!field || !lang) {
      rest[name] = value;
      continue;
    }
    present = true;
    if (value.trim()) (translations[lang] ??= {})[field] = value.trim();
  }
  return {
    rest,
    translations: present
      ? Object.keys(translations).length
        ? translations
        : null
      : undefined,
  };
}

// Optional text the API stores as null when cleared.
export const orNull = (value: string | undefined) => value?.trim() || null;

// Empty branding clears it; branding left out of the form stays as it is.
export function profilePayload({ timezone, ...fields }: FormValues) {
  const payload: Record<string, string | null | undefined> = {
    ...fields,
    timezone: timezone || undefined,
  };
  for (const key of ['logoUrl', 'brandColor'])
    if (key in fields) payload[key] = fields[key] || null;
  return payload;
}

export function branchPayload(values: FormValues) {
  const {
    rest: {
      country,
      timezone,
      addressLine2,
      phone,
      establishmentType,
      registrationNumber,
      registrationAuthority,
      registrationValidUntil,
      registrationCertificateId,
      mapsUrl,
      weeklyHours,
      ...fields
    },
    translations,
  } = splitTranslations(values);
  return {
    ...fields,
    translations,
    // Absent when the form has no upload field, which leaves the file as it is.
    registrationCertificateId:
      registrationCertificateId === undefined
        ? undefined
        : registrationCertificateId || null,
    mapsUrl: mapsUrl === undefined ? undefined : orNull(mapsUrl),
    weeklyHours:
      weeklyHours === undefined ? undefined : hoursValue(weeklyHours),
    registrationNumber: orNull(registrationNumber),
    registrationAuthority: orNull(registrationAuthority),
    registrationValidUntil: registrationValidUntil || null,
    country: country || undefined,
    timezone: timezone || undefined,
    addressLine2: addressLine2 || null,
    phone: phone || null,
    establishmentType: establishmentType || null,
  };
}

export const statusField: Field = {
  name: 'status',
  label: 'Status',
  required: true,
  options: statusOptions,
};
