import { Suspense } from 'react';
import { TvDisplay } from '@/features/public/tv';

export const metadata = { title: 'Queue display' };

export default async function DisplayPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return (
    <Suspense>
      <TvDisplay organizationId={organizationId} />
    </Suspense>
  );
}
