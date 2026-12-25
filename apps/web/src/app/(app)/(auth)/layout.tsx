import type { ReactNode } from 'react';
import { LockKeyhole } from 'lucide-react';
import { Brand } from '@/components/ui';

export default function AuthenticationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="auth-layout">
      <aside className="auth-side">
        <Brand />
        <div className="auth-message">
          <p className="auth-statement">Less waiting. Better service.</p>
          <p>Manage your locations, services and staff in one workspace.</p>
        </div>
        <p className="auth-security">
          <LockKeyhole />
          Secure staff access
        </p>
      </aside>
      <main id="main-content" className="auth-main" tabIndex={-1}>
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        {children}
      </main>
    </div>
  );
}
