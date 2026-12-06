import { Suspense } from 'react';
import { TokenConfirmed } from '@/features/public/portal';

export const metadata = { title: 'Token confirmed' };

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense>
      <TokenConfirmed slug={slug} />
    </Suspense>
  );
}
