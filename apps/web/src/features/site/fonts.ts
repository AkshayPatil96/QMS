import {
  Anek_Devanagari,
  Baloo_2,
  Martel,
  Martel_Sans,
  Mukta,
} from 'next/font/google';

// Each family has Latin and Devanagari. A design uses one or two of them, so
// none is preloaded and the browser only fetches those.
const anek = Anek_Devanagari({ preload: false, variable: '--font-anek' });
const martel = Martel({
  preload: false,
  weight: ['400', '700'],
  variable: '--font-martel',
});
const martelSans = Martel_Sans({
  preload: false,
  weight: ['400', '700'],
  variable: '--font-martel-sans',
});
const baloo = Baloo_2({ preload: false, variable: '--font-baloo' });
const mukta = Mukta({
  preload: false,
  weight: ['400', '600'],
  variable: '--font-mukta',
});

export const siteFonts = [anek, martel, martelSans, baloo, mukta]
  .map(({ variable }) => variable)
  .join(' ');
