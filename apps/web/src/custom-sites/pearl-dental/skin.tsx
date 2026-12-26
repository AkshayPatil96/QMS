import { Anek_Devanagari, Anek_Latin } from 'next/font/google';
import type { ReactNode } from 'react';
import '@/features/site/site.css';
import './pearl.css';

const latin = Anek_Latin({
  axes: ['wdth'],
  preload: false,
  variable: '--font-anek-latin',
});
// Without its widths, which make the file three times as large and hold up a
// phone for a second.
const devanagari = Anek_Devanagari({
  preload: false,
  variable: '--font-anek-devanagari',
});

export default function PearlSkin({ children }: { children: ReactNode }) {
  return (
    <div className={`pearl-dental ${latin.variable} ${devanagari.variable}`}>
      {children}
    </div>
  );
}
