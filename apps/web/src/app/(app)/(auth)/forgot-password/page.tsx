import type { Metadata } from 'next';
import { ForgotPasswordScreen } from '@/features/auth/auth-screens';

export const metadata: Metadata = { title: 'Reset your password' };
export default function ForgotPasswordPage() {
  return <ForgotPasswordScreen />;
}
