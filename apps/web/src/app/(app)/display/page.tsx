import { ReceptionDisplay } from '@/features/public/reception-display';

export const metadata = {
  title: 'Queue display',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Page() {
  return <ReceptionDisplay />;
}
