import type { Metadata } from 'next';
import { OwnerSetupScreen } from '@/features/auth/auth-screens';

export const metadata: Metadata = {
  title: 'Choose a new password',
  referrer: 'no-referrer',
};
export default function ResetPasswordPage() {
  return <OwnerSetupScreen mode="reset" />;
}
