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

export function dateLabel(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
