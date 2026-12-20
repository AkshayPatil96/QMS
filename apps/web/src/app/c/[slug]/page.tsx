import { CustomerBooking } from '@/features/public/customer-booking';

export const metadata = { title: 'Join the queue' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    queue?: string | string[];
    branch?: string | string[];
    via?: string | string[];
  }>;
}) {
  const [{ slug }, { queue, branch, via }] = await Promise.all([
    params,
    searchParams,
  ]);
  return (
    <CustomerBooking
      key={`${slug}:${queue}:${branch}`}
      slug={slug}
      preferredQueue={typeof queue === 'string' ? queue : undefined}
      branch={typeof branch === 'string' ? branch : undefined}
      fromQr={via === 'qr'}
    />
  );
}
