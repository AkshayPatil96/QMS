import { z } from 'zod';
import { emailSchema } from '@qms/validation';
import type { Field, FormValues, Option } from '@/components/record-form';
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
  {
    name: 'timezone',
    label: 'Branch timezone',
    validation: timeZone,
    options: timeZoneOptions,
    hint: 'Leave as None to use the organization timezone.',
  },
];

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
  return Object.fromEntries(
    fields.map(({ name }) => [name, String(entries.get(name) ?? '')]),
  );
}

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

export function branchPayload({
  country,
  timezone,
  addressLine2,
  phone,
  establishmentType,
  ...fields
}: FormValues) {
  return {
    ...fields,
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
