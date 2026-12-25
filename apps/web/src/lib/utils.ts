import { clsx, type ClassValue } from 'clsx';
import type { CSSProperties } from 'react';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const isColor = (color?: string | null): color is string =>
  /^#[0-9a-f]{6}$/i.test(color ?? '');

function luminance(color: string) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const textOn = (color: string, dark: string) =>
  luminance(color) > 0.179 ? dark : '#ffffff';

// Recolour customer pages with the business's colour, choosing dark or light
// text by relative luminance so buttons and the header stay readable.
export function brandStyle(color?: string | null) {
  if (!isColor(color)) return undefined;
  return {
    '--primary': color,
    '--primary-foreground': textOn(color, '#0f172a'),
  } as CSSProperties;
}

/** A clinic site's colours. Any brand colour stays readable as text on white. */
export function siteColors(color: string | null, fallback: string) {
  const brand = isColor(color) ? color : fallback;
  let ink = brand;
  // 0.12 keeps 4.5:1 even on the light tints of the same colour.
  while (luminance(ink) > 0.12)
    ink = `#${[1, 3, 5]
      .map((start) =>
        Math.floor(parseInt(ink.slice(start, start + 2), 16) * 0.94)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  return {
    '--brand': brand,
    // Mid greys need full black to reach 4.5:1.
    '--on-brand': textOn(brand, '#000000'),
    '--ink': ink,
  } as CSSProperties;
}
