import type { LiveSite, SiteContent } from '@qms/types';
import type { CustomSiteName } from '@qms/validation';

type Fill = (
  content: SiteContent,
  services: LiveSite['services'],
) => SiteContent;

/** The pages and text each design was made with, for the clinic's draft. */
export const customContent: Record<CustomSiteName, () => Promise<Fill>> = {
  'pearl-dental': () =>
    import('./pearl-dental/content').then(
      ({ pearlDentalContent }) => pearlDentalContent,
    ),
  movewell: () =>
    import('./movewell/content').then(({ movewellContent }) => movewellContent),
};
