import { CustomerHome } from '@/features/public/portal';

export const metadata = { title: 'Join the queue' };

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <CustomerHome slug={slug} />;
}
