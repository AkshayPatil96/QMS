import type { CustomSiteName } from '@qms/validation';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { SiteProps } from '@/features/site/sections';
import type { SiteView } from '@/lib/site';

// Websites made for one clinic. Each has a folder here with everything of its
// own: site.tsx draws every page, skin.tsx has its styles and fonts, and
// content.ts the text it starts with. site.tsx must not import styles or client
// components, because Next.js would then send them to visitors of every clinic.
export type CustomSiteProps = SiteProps & {
  view: Extract<SiteView, { kind: 'page' | 'doctor' | 'missing' }>;
};

const sites: Record<CustomSiteName, ComponentType<CustomSiteProps>> = {
  'pearl-dental': dynamic(() => import('./pearl-dental/site')),
  movewell: dynamic(() => import('./movewell/site')),
};

export function CustomSite({
  name,
  ...props
}: CustomSiteProps & { name: CustomSiteName }) {
  const Site = sites[name];
  return <Site {...props} />;
}
