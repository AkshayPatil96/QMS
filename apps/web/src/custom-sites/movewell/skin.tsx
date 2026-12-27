import { Mona_Sans, Poppins } from 'next/font/google';
import type { ReactNode } from 'react';
import '@/features/site/site.css';
import './movewell.css';

const latin = Mona_Sans({
  axes: ['wdth'],
  subsets: ['latin'],
  preload: false,
  variable: '--font-mona-sans',
});
const devanagari = Poppins({
  subsets: ['devanagari'],
  weight: ['400', '600'],
  preload: false,
  variable: '--font-poppins',
});

export default function MoveWellSkin({ children }: { children: ReactNode }) {
  return (
    <div className={`movewell ${latin.variable} ${devanagari.variable}`}>
      {children}
    </div>
  );
}
