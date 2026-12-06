import { notFound } from 'next/navigation';
import {
  BranchesScreen,
  ProvidersScreen,
  ServicesScreen,
  SettingsScreen,
  StaffScreen,
} from '@/features/management/business';

const screens = {
  branches: BranchesScreen,
  services: ServicesScreen,
  providers: ProvidersScreen,
  staff: StaffScreen,
  settings: SettingsScreen,
};

const titles = {
  branches: 'Branches',
  services: 'Services',
  providers: 'Providers',
  staff: 'Staff',
  settings: 'Organization settings',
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
}: {
  params: Promise<{ resource: string }>;
}) {
  const { resource } = await params;
  if (!Object.hasOwn(screens, resource)) notFound();
  const Screen = screens[resource as keyof typeof screens];
  return <Screen />;
}
