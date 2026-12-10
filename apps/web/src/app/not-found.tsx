import Link from 'next/link';
import { Brand, EmptyState } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="standalone-state" id="main-content" tabIndex={-1}>
      <Brand />
      <EmptyState
        title="Page not found"
        description="Check the address or return to your workspace."
      />
      {/* Sign-in sends each user to their own workspace, admin or tenant. */}
      <Link className="btn btn-primary" href="/login">
        Go to your workspace
      </Link>
    </main>
  );
}
