import { notFound } from 'next/navigation';
import {
  BranchOfferingsScreen,
  ProviderAssignmentsScreen,
} from '@/features/management/assignments';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ relationship: string }>;
}) {
  return {
    title:
      (await params).relationship === 'services'
        ? 'Branch services'
        : 'Provider assignments',
  };
}

export default async function RelationshipPage({
  params,
}: {
  params: Promise<{ resource: string; recordId: string; relationship: string }>;
}) {
  const { resource, recordId, relationship } = await params;
  if (resource === 'branches' && relationship === 'services')
    return <BranchOfferingsScreen branchId={recordId} />;
  if (resource === 'providers' && relationship === 'assignments')
    return <ProviderAssignmentsScreen providerId={recordId} />;
  notFound();
}
