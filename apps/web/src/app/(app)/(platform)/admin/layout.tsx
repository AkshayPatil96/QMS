import type { ReactNode } from 'react';
import { ProtectedWorkspace } from '@/features/auth/workspace';

export default function PlatformLayout({ children }: { children: ReactNode }) {
  return <ProtectedWorkspace>{children}</ProtectedWorkspace>;
}
