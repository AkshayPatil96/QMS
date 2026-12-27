'use client';

import type { CustomSiteName } from '@qms/validation';
import dynamic from 'next/dynamic';
import type { ComponentType, ReactNode } from 'react';

type SkinProps = { children: ReactNode };

// A client component, so a visitor downloads the styles and fonts of one site.
const skins: Record<CustomSiteName | 'basic', ComponentType<SkinProps>> = {
  basic: dynamic(() => import('@/features/site/basic-skin')),
  'pearl-dental': dynamic(() => import('./pearl-dental/skin')),
  movewell: dynamic(() => import('./movewell/skin')),
};

export function Skin({
  name,
  children,
}: SkinProps & { name: CustomSiteName | null }) {
  const Look = skins[name ?? 'basic'];
  return <Look>{children}</Look>;
}
