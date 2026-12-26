import type { SiteContent, SiteDesign, SitePalette } from '@qms/types';
import type { CSSProperties } from 'react';
import { isColor, luminance } from './utils.ts';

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

/** A brand colour, dark enough to be read as text. */
function inkOf(color: string) {
  let ink = color;
  // 0.12 keeps 4.5:1 on white and on the light tints of the same colour.
  while (luminance(ink) > 0.12) ink = mix(ink, 0.94, 0);
  return ink;
}

/**
 * Ink is for links and buttons, text for words. Sky and ground lie behind them,
 * and the rest colours the drawings.
 */
type Palette = Record<
  'ink' | 'text' | 'sky' | 'ground' | 'hill' | 'tree' | 'sun' | 'roof',
  string
>;

/** The colours to choose from. The first of each design is its usual one. */
export const designPalettes: Record<
  SiteDesign,
  Partial<Record<SitePalette, Palette>>
> = {
  sunrise: {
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
  },
  pulse: {
    indigo: {
      ink: '#45419a',
      text: '#2a2760',
      sky: '#f2f3fa',
      ground: '#e5e7f5',
      hill: '#dadcef',
      tree: '#a5a3d4',
      sun: '#eeb552',
      roof: '#cd6f7a',
    },
    teal: {
      ink: '#1b686a',
      text: '#123f42',
      sky: '#eff7f7',
      ground: '#dceeed',
      hill: '#c4e0de',
      tree: '#8cc0bb',
      sun: '#ef9b7d',
      roof: '#d9a441',
    },
    plum: {
      ink: '#7a3a78',
      text: '#41203f',
      sky: '#faf3f9',
      ground: '#f1e2ef',
      hill: '#e4cbe1',
      tree: '#bf97ba',
      sun: '#f0a37f',
      roof: '#d0667f',
    },
    marigold: {
      ink: '#7a4a10',
      text: '#43290c',
      sky: '#fff8e8',
      ground: '#fcedca',
      hill: '#f5dda4',
      tree: '#93bfa9',
      sun: '#f0aa2e',
      roof: '#5fa596',
    },
  },
  arch: {
    green: {
      ink: '#3c6a4a',
      text: '#23452f',
      sky: '#f7faf3',
      ground: '#e8f1e1',
      hill: '#d3e4ca',
      tree: '#a3c293',
      sun: '#e6cf9c',
      roof: '#cf8f6b',
    },
    blue: {
      ink: '#2f5878',
      text: '#1e3a50',
      sky: '#f5f9fc',
      ground: '#e4eef5',
      hill: '#c9dcea',
      tree: '#98b9d0',
      sun: '#e8d3a6',
      roof: '#d99a80',
    },
    plum: {
      ink: '#6f4468',
      text: '#42283e',
      sky: '#fbf6f9',
      ground: '#f2e6ef',
      hill: '#e3cddd',
      tree: '#c19db8',
      sun: '#ebcf9f',
      roof: '#d98f86',
    },
    marigold: {
      ink: '#80500f',
      text: '#472b0c',
      sky: '#fffaec',
      ground: '#faefcf',
      hill: '#f3dda0',
      tree: '#a8b56e',
      sun: '#f0c65f',
      roof: '#d9784f',
    },
  },
};

/** How much of its two accents a design puts behind words. */
const softer: Record<SiteDesign, { sun: number; roof: number }> = {
  sunrise: { sun: 0.58, roof: 0.36 },
  pulse: { sun: 0.25, roof: 0.17 },
  arch: { sun: 0.4, roof: 0.22 },
};

/** The palette a site shows: the first when it can't have the chosen one. */
export function sitePalette(
  { design, palette }: Pick<SiteContent, 'design' | 'palette'>,
  brandColor: string | null,
): { name: SitePalette; colors: Palette } {
  const choices = designPalettes[design];
  const first = Object.keys(choices)[0] as SitePalette;
  if (palette === 'brand' && isColor(brandColor)) {
    const ink = inkOf(brandColor);
    return {
      name: palette,
      // The same picture in shades of the clinic's own colour.
      colors: {
        ...choices[first]!,
        ink,
        text: mix(ink, 0.6, 0),
        sky: tint(brandColor, 0.09),
        ground: tint(brandColor, 0.12),
        hill: tint(brandColor, 0.32),
        tree: tint(brandColor, 0.52),
      },
    };
  }
  const name = palette && choices[palette] ? palette : first;
  return { name, colors: choices[name]! };
}

/** A design's colours as CSS variables. */
export function siteLook(
  content: Pick<SiteContent, 'design' | 'palette'>,
  brandColor: string | null,
) {
  const { colors } = sitePalette(content, brandColor);
  const { sun, roof, ink } = colors;
  const soft = softer[content.design];
  return {
    ...Object.fromEntries(
      Object.entries(colors).map(([name, value]) => [`--${name}`, value]),
    ),
    '--door': tint(ink, 0.76),
    '--sun-soft': tint(sun, soft.sun),
    '--roof-soft': tint(roof, soft.roof),
    '--roof-mid': tint(roof, 0.64),
  } as CSSProperties;
}
