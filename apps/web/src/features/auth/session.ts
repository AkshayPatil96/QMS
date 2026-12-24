'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';
import type { SessionMembership, StaffUser } from '@qms/types';
import { api, ApiError } from '@/lib/api';

export const sessionKey = ['session'] as const;
export type Session = {
  user: StaffUser;
  memberships: SessionMembership[];
  suspended: SessionMembership[];
};

export const sessionOptions = queryOptions({
  queryKey: sessionKey,
  staleTime: 30_000,
  queryFn: async ({ signal }): Promise<Session | null> => {
    try {
      const [user, all] = await Promise.all([
        api<StaffUser>('/auth/me', { signal }),
        api<SessionMembership[]>('/auth/memberships', { signal }),
      ]);
      return {
        user,
        memberships: all.filter((m) => m.organization.status === 'ACTIVE'),
        suspended: all.filter((m) => m.organization.status !== 'ACTIVE'),
      };
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export function useSession() {
  // A front desk screen stays open all day, so a paused or renewed plan has to
  // reach it without a reload.
  return useQuery({ ...sessionOptions, refetchInterval: 5 * 60_000 });
}

export function defaultWorkspace({ user, memberships }: Session) {
  if (user.platformRole === 'SUPER_ADMIN') return '/admin/dashboard';
  const [membership] = memberships;
  return memberships.length === 1 && membership
    ? `/dashboard/${membership.organization.id}`
    : '/organizations';
}
