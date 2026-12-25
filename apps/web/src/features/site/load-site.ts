import type { MovedSite, PublicSite } from '@qms/types';
import { cache } from 'react';
import { ApiError, publicApi } from '@/lib/api';

/** One request per page view. Null is a site that visitors can't open. */
export const loadSite = cache((host: string) =>
  publicApi<PublicSite | MovedSite>(
    `/public/sites/${encodeURIComponent(host)}`,
    { signal: AbortSignal.timeout(8000) },
  ).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }),
);
