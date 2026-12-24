import { PlatformOrganizationDetail } from '@/features/platform/organizations';

export const metadata = { title: 'Organization details' };

export default async function OrganizationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <PlatformOrganizationDetail id={(await params).id} />;
}
