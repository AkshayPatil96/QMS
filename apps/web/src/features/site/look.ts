import type { SiteDesign } from '@qms/types';
import { siteColors } from '@/lib/utils';

const designColors: Record<SiteDesign, string> = {
  signboard: '#0a4da2',
  letterhead: '#1f5a4c',
  courtyard: '#a3386c',
};

/** A design in the clinic's own colour, or in its usual one. */
export const siteLook = (design: SiteDesign, brandColor: string | null) =>
  siteColors(brandColor, designColors[design]);
