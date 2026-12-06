import type { Metadata } from 'next';
import { LoginScreen } from '@/features/auth/auth-screens';

export const metadata: Metadata = { title: 'Sign in' };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string }>;
}) {
  return (
    <LoginScreen setupComplete={(await searchParams).setup === 'complete'} />
  );
}
