import { Suspense } from 'react';
import { TokenTracking } from '@/features/public/portal';

export const metadata = { title: 'Track your token' };

export default async function Page() {
  return (
    <Suspense>
      <TokenTracking />
    </Suspense>
  );
}
