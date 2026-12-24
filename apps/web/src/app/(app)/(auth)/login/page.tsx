import type { Metadata } from 'next';
import { LoginScreen } from '@/features/auth/auth-screens';

export const metadata: Metadata = { title: 'Sign in' };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string; reset?: string }>;
}) {
  const { setup, reset } = await searchParams;
  return (
    <LoginScreen
      setupComplete={setup === 'complete'}
      resetComplete={reset === 'complete'}
    />
  );
}
