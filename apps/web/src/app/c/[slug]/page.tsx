import { CustomerBooking } from '@/features/public/customer-booking';

export const metadata = { title: 'Join the queue' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ queue?: string | string[]; via?: string | string[] }>;
}) {
  const [{ slug }, { queue, via }] = await Promise.all([params, searchParams]);
  return (
    <CustomerBooking
      key={`${slug}:${queue}`}
      slug={slug}
      preferredQueue={typeof queue === 'string' ? queue : undefined}
      fromQr={via === 'qr'}
    />
  );
}
