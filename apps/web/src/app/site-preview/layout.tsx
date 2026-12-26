import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { siteFonts } from '@/features/site/fonts';
import '@/features/site/site.css';
import '@/features/site/sunrise.css';
import '@/features/site/pulse.css';
import '@/features/site/arch.css';

export const metadata: Metadata = {
  title: 'Website preview',
  robots: { index: false, follow: false },
};

// The editor shows this page in a frame, so a clinic site keeps its own styles
// and its phone layout follows the width of the frame.
export default function PreviewLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={siteFonts}>
      <body>{children}</body>
    </html>
  );
}
