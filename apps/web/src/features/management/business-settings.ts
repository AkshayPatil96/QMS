'use client';

import { useQuery } from '@tanstack/react-query';
import type { BusinessSettings } from '@qms/types';
import { api, ApiError } from '@/lib/api';

const defaults: BusinessSettings = {
  customerLabel: 'Customer',
  providerLabel: 'Provider',
  serviceLabel: 'Service',
  defaultLocale: 'en-IN',
};

export function useBusinessSettings(organizationPath: string) {
  const path = `${organizationPath}/settings`;
  const query = useQuery({
    queryKey: ['data', path],
    queryFn: async ({ signal }) => {
      try {
        return await api<BusinessSettings>(path, { signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return defaults;
        throw error;
      }
    },
  });
  return { query, terminology: query.data ?? defaults };
}
