import { clsx, type ClassValue } from 'clsx';
import type { CSSProperties } from 'react';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Recolour customer pages with the business's colour, choosing dark or light
// text by relative luminance so buttons and the header stay readable.
export function brandStyle(color?: string | null) {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return undefined;
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
  return {
    '--primary': color,
    '--primary-foreground': light ? '#0f172a' : '#ffffff',
  } as CSSProperties;
}
