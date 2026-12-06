import type { ReactNode } from 'react';
import { ProtectedWorkspace } from '@/features/auth/workspace';

export default async function BusinessLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ organizationId: string }>;
}) {
  return (
    <ProtectedWorkspace organizationId={(await params).organizationId}>
      {children}
    </ProtectedWorkspace>
  );
}
