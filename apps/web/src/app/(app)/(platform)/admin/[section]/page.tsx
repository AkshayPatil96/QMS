import { notFound } from 'next/navigation';
import { previewAdminSections, showPreviews } from '@/lib/presentation';
import {
  AccountSecurity,
  Audit,
  Categories,
  Health,
  Notifications,
  Settings,
  Usage,
  Users_,
} from '@/features/platform/admin-pages';
import { Subscriptions } from '@/features/platform/subscriptions';
import { WebsiteRequests } from '@/features/platform/website-requests';

// The map lives in this server file: a map imported from a 'use client'
// module is only a client reference here, so its keys can't be checked.
const adminSections = {
  subscriptions: [Subscriptions, 'Subscriptions'],
  'website-requests': [WebsiteRequests, 'Website requests'],
  users: [Users_, 'Platform users'],
  categories: [Categories, 'Business categories'],
  usage: [Usage, 'Usage'],
  notifications: [Notifications, 'Notifications'],
  audit: [Audit, 'Audit logs'],
  health: [Health, 'System health'],
  settings: [Settings, 'Platform settings'],
  account: [AccountSecurity, 'Password and sessions'],
} as const;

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
  if (
    !Object.hasOwn(adminSections, section) ||
    (!showPreviews && previewAdminSections.includes(section))
  )
    notFound();
  const [Screen] = adminSections[section as keyof typeof adminSections];
  return <Screen />;
}
