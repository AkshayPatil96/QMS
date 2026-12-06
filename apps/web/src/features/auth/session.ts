'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';
import type { SessionMembership, StaffUser } from '@qms/types';
import { api, ApiError } from '@/lib/api';

export const sessionKey = ['session'] as const;
export type Session = { user: StaffUser; memberships: SessionMembership[] };

export const sessionOptions = queryOptions({
  queryKey: sessionKey,
  staleTime: 30_000,
  queryFn: async ({ signal }): Promise<Session | null> => {
    try {
      const [user, memberships] = await Promise.all([
        api<StaffUser>('/auth/me', { signal }),
        api<SessionMembership[]>('/auth/memberships', { signal }),
      ]);
      return { user, memberships };
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export function useSession() {
  return useQuery(sessionOptions);
}

export function defaultWorkspace({ user, memberships }: Session) {
  if (user.platformRole === 'SUPER_ADMIN') return '/admin/dashboard';
  const [membership] = memberships;
  return memberships.length === 1 && membership
    ? `/dashboard/${membership.organization.id}`
    : '/organizations';
}
