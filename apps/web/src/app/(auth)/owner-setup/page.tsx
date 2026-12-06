import type { Metadata } from 'next';
import { OwnerSetupScreen } from '@/features/auth/auth-screens';

export const metadata: Metadata = {
  title: 'Set up your account',
  referrer: 'no-referrer',
};
export default function OwnerSetupPage() {
  return <OwnerSetupScreen />;
}
