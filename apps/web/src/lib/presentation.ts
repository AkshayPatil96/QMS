import type { BusinessCategory, OrganizationRole } from '@qms/types';

export const categoryLabels: Record<BusinessCategory, string> = {
  HEALTHCARE: 'Healthcare',
  BEAUTY_AND_WELLNESS: 'Beauty and wellness',
  DIAGNOSTICS: 'Diagnostics',
  AUTOMOTIVE: 'Automotive',
  RESTAURANT: 'Restaurant',
  RETAIL: 'Retail',
  OTHER: 'Other',
};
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

const zones =
  typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('timeZone')
    : ['Asia/Kolkata'];
export const timeZoneOptions = [...new Set(['UTC', ...zones])].map((value) => ({
  value,
  label: value.replaceAll('_', ' '),
}));
