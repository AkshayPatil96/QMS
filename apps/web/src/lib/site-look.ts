import type { SiteContent, SiteDesign, SitePalette } from '@qms/types';
import type { CSSProperties } from 'react';
import { isColor, luminance, textOn } from './utils.ts';

/** Part of a colour, with white (255) or black (0) for the rest. */
const mix = (color: string, share: number, rest: 0 | 255) =>
  `#${[1, 3, 5]
    .map((start) =>
      Math.floor(
        parseInt(color.slice(start, start + 2), 16) * share +
          rest * (1 - share),
      )
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const tint = (color: string, share: number) => mix(color, share, 255);

/** A clinic's colour. Any brand colour stays readable as text on white. */
export function siteColors(color: string | null, fallback: string) {
  const brand = isColor(color) ? color : fallback;
  let ink = brand;
  // 0.12 keeps 4.5:1 even on the light tints of the same colour.
  while (luminance(ink) > 0.12) ink = mix(ink, 0.94, 0);
  return {
    '--brand': brand,
    // Mid greys need full black to reach 4.5:1.
    '--on-brand': textOn(brand, '#000000'),
    '--ink': ink,
  };
}

/** Ink is for links and buttons, text for words. The rest colours the scene. */
type Palette = Record<
  'ink' | 'text' | 'sky' | 'ground' | 'hill' | 'tree' | 'sun' | 'roof',
  string
>;

const sunrise: Record<Exclude<SitePalette, 'brand'>, Palette> = {
  teal: {
    ink: '#2a6f67',
    text: '#1f4644',
    sky: '#e6f3f8',
    ground: '#dfeee9',
    hill: '#b9ddd1',
    tree: '#86bbae',
    sun: '#fbe3aa',
    roof: '#edb1a0',
  },
  blue: {
    ink: '#2b5c8c',
    text: '#1c3550',
    sky: '#eaf3fb',
    ground: '#dde9f4',
    hill: '#b9d2ea',
    tree: '#8fb2d3',
    sun: '#fde2a2',
    roof: '#f2b29c',
  },
  plum: {
    ink: '#74437e',
    text: '#43284a',
    sky: '#f7eef7',
    ground: '#eee1ef',
    hill: '#dcc3df',
    tree: '#b592bb',
    sun: '#fcdcab',
    roof: '#f0aaa6',
  },
  marigold: {
    ink: '#8a4a1c',
    text: '#4a2a14',
    sky: '#fff5de',
    ground: '#f3efd6',
    hill: '#d9dfae',
    tree: '#a3b877',
    sun: '#fccf72',
    roof: '#ec9f7b',
  },
};

/** The same scene in shades of the clinic's own colour. */
function brandPalette(color: string): Palette {
  const { '--ink': ink } = siteColors(color, color);
  return {
    ...sunrise.teal,
    ink,
    text: mix(ink, 0.6, 0),
    sky: tint(color, 0.09),
    ground: tint(color, 0.12),
    hill: tint(color, 0.32),
    tree: tint(color, 0.52),
  };
}

/** The colours to choose from. Designs without any use the clinic's own. */
export const designPalettes: Partial<
  Record<SiteDesign, Record<Exclude<SitePalette, 'brand'>, Palette>>
> = { sunrise };

/** A design's colours as CSS variables. */
export function siteLook(
  { design, palette }: Pick<SiteContent, 'design' | 'palette'>,
  brandColor: string | null,
) {
  const choices = designPalettes[design];
  if (!choices)
    return siteColors(
      brandColor,
      design === 'signboard' ? '#0a4da2' : '#1f5a4c',
    ) as CSSProperties;
  const colors =
    palette === 'brand' && isColor(brandColor)
      ? brandPalette(brandColor)
      : choices[palette && palette !== 'brand' ? palette : 'teal'];
  const { sun, roof, ink } = colors;
  return {
    ...Object.fromEntries(
      Object.entries(colors).map(([name, value]) => [`--${name}`, value]),
    ),
    '--door': tint(ink, 0.76),
    '--sun-soft': tint(sun, 0.58),
    '--roof-soft': tint(roof, 0.36),
    '--roof-mid': tint(roof, 0.64),
  } as CSSProperties;
}
