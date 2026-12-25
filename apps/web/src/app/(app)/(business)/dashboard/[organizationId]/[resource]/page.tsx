import { notFound } from 'next/navigation';
import { previewResources, showPreviews } from '@/lib/presentation';
import {
  BranchesScreen,
  ProvidersScreen,
  ServicesScreen,
  SettingsScreen,
  StaffScreen,
} from '@/features/management/business';
import { AnalyticsScreen } from '@/features/queue/insights';
import { NotificationsScreen } from '@/features/queue/notifications-demo';
import { DisplaysScreen } from '@/features/queue/display-settings';
import { LiveQueueScreen } from '@/features/queue/live-queue';
import { MyQueueScreen } from '@/features/queue/my-queue';
import { QueueSettingsScreen } from '@/features/queue/queue-settings';
import { TokenHistoryScreen } from '@/features/queue/token-history';
import { ProviderWorkspaceScreen } from '@/features/sample/provider-workspace';
import { WebsiteScreen } from '@/features/website/website';

const screens = {
  branches: BranchesScreen,
  services: ServicesScreen,
  providers: ProvidersScreen,
  staff: StaffScreen,
  settings: SettingsScreen,
  queue: LiveQueueScreen,
  'queue-settings': QueueSettingsScreen,
  tokens: TokenHistoryScreen,
  workspace: ProviderWorkspaceScreen,
  'my-queue': MyQueueScreen,
  displays: DisplaysScreen,
  notifications: NotificationsScreen,
  analytics: AnalyticsScreen,
  website: WebsiteScreen,
};

const titles = {
  branches: 'Branches',
  services: 'Services',
  providers: 'Providers',
  staff: 'Staff',
  settings: 'Organization settings',
  queue: 'Live queue',
  'queue-settings': 'Queue settings',
  tokens: 'Token history',
  workspace: 'My workspace',
  'my-queue': 'My queue',
  displays: 'Display screens',
  notifications: 'Notifications',
  analytics: 'Analytics',
  website: 'Website',
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ resource: string }>;
}) {
  const { resource } = await params;
  return {
    title: Object.hasOwn(titles, resource)
      ? titles[resource as keyof typeof titles]
      : 'Workspace',
  };
}

export default async function ResourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ resource: string }>;
  searchParams: Promise<{ queue?: string | string[] }>;
}) {
  const { resource } = await params;
  if (
    !Object.hasOwn(screens, resource) ||
    (!showPreviews && previewResources.includes(resource))
  )
    notFound();
  const Screen = screens[resource as keyof typeof screens];
  if (
    resource === 'queue' ||
    resource === 'queue-settings' ||
    resource === 'tokens'
  ) {
    const { queue } = await searchParams;
    const QueueScreen = screens[resource];
    const initialQueue = typeof queue === 'string' ? queue : undefined;
    return <QueueScreen key={initialQueue} initialQueue={initialQueue} />;
  }
  return <Screen />;
}
