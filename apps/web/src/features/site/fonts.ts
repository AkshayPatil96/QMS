import { Baloo_2, Biryani, Mukta, Rozha_One } from 'next/font/google';

// Each family has Latin and Devanagari. A design uses one or two of them, so
// none is preloaded and the browser only fetches those.
const mukta = Mukta({
  preload: false,
  weight: ['400', '600', '800'],
  variable: '--font-mukta',
});
const baloo = Baloo_2({ preload: false, variable: '--font-baloo' });
const biryani = Biryani({
  preload: false,
  weight: ['400', '700', '900'],
  variable: '--font-biryani',
});
const rozha = Rozha_One({
  preload: false,
  weight: '400',
  variable: '--font-rozha',
});

export const siteFonts = [mukta, baloo, biryani, rozha]
  .map(({ variable }) => variable)
  .join(' ');
