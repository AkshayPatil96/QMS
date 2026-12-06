import type { Metadata } from 'next';
import { OrganizationPicker } from '@/features/auth/auth-screens';

export const metadata: Metadata = { title: 'Choose an organization' };
export default function OrganizationsPage() {
  return <OrganizationPicker />;
}
