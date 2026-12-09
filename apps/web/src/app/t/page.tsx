import { LiveTracking } from '@/features/public/live-tracking';

export const metadata = {
  title: 'Track your token',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Page() {
  return <LiveTracking />;
}
