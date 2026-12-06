import { notFound } from 'next/navigation';
import { adminSections } from '@/features/platform/admin-pages';

type Props = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return {
    title: Object.hasOwn(adminSections, section)
      ? adminSections[section as keyof typeof adminSections][1]
      : 'Platform',
  };
}

export default async function AdminSectionPage({ params }: Props) {
  const { section } = await params;
  if (!Object.hasOwn(adminSections, section)) notFound();
  const [Screen] = adminSections[section as keyof typeof adminSections];
  return <Screen />;
}
