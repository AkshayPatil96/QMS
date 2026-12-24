'use client';

import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  OrganizationRole,
  Page,
  Provider,
  QueueSession,
  QueueSessionSnapshot,
  QueueSummary,
  QueueToken,
  QueueTokenDetail,
  QueueTokenStatus,
} from '@qms/types';
import type { HoursSource } from '@/components/weekly-hours';
import { api, ApiError, listOptions } from '@/lib/api';
import { canManage } from '@/lib/presentation';

const refreshInterval = 5_000;
const live = {
  staleTime: 0,
  refetchInterval: refreshInterval,
  refetchOnWindowFocus: 'always',
} as const;
const key = (organizationId?: string) =>
  ['data', 'queues', organizationId] as const;
export const queueApi = (organizationId: string) =>
  `/organizations/${organizationId}`;
export const sessionApi = (organizationId: string, sessionId: string) =>
  `${queueApi(organizationId)}/queue-sessions/${sessionId}`;

export function canOperateQueue(role: OrganizationRole) {
  return canManage(role) || role === 'RECEPTIONIST';
}

export function queueAcceptsIntake(queue: QueueSummary) {
  return (
    queue.status === 'ACTIVE' &&
    queue.branch.status === 'ACTIVE' &&
    queue.service.status === 'ACTIVE' &&
    queue.offeringStatus === 'ACTIVE'
  );
}

const queueList = (organizationId?: string) =>
  queryOptions({
    queryKey: [...key(organizationId), 'list'],
    enabled: !!organizationId,
    queryFn: ({ signal }) =>
      listOptions<QueueSummary>(
        `${queueApi(organizationId!)}/queues?sortBy=name&sortOrder=asc`,
        signal,
      ),
  });

export function useQueues(organizationId?: string) {
  return useQuery({ ...queueList(organizationId), ...live });
}

/** Queue hours at a branch, to fill other hours from. Not refreshed live. */
export function useQueueHours(organizationId?: string) {
  const { data = [] } = useQuery(queueList(organizationId));
  return (branchId?: string): HoursSource[] =>
    data
      .filter(
        (queue) =>
          queue.branchId === branchId &&
          queue.weeklyHours.some((slots) => slots.length),
      )
      .map(({ name, weeklyHours }) => ({ label: name, hours: weeklyHours }));
}

export function useQueueProviders(organizationId: string) {
  return useQuery({
    queryKey: [...key(organizationId), 'providers'],
    queryFn: ({ signal }) =>
      listOptions<Provider>(
        `${queueApi(organizationId)}/providers?sortBy=displayName&sortOrder=asc`,
        signal,
      ),
  });
}

export function useQueueHistory(
  organizationId: string,
  queueId: string,
  page: number,
) {
  return useQuery({
    queryKey: [...key(organizationId), 'history', queueId, page],
    queryFn: ({ signal }) =>
      api<Page<QueueSession>>(
        `${queueApi(organizationId)}/queues/${queueId}/sessions?page=${page}`,
        { signal },
      ),
  });
}

export function useQueueSession(organizationId: string, sessionId: string) {
  return useQuery({
    ...live,
    queryKey: [...key(organizationId), 'session', sessionId],
    queryFn: ({ signal }) =>
      api<QueueSessionSnapshot>(sessionApi(organizationId, sessionId), {
        signal,
      }),
  });
}

export function useQueueTokens(
  organizationId: string,
  sessionId: string,
  page: number,
  status?: QueueTokenStatus,
  providerId?: string,
  poll = true,
) {
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set('status', status);
  if (providerId) params.set('providerId', providerId);
  return useQuery({
    ...live,
    refetchInterval: poll ? refreshInterval : false,
    queryKey: [
      ...key(organizationId),
      'session',
      sessionId,
      'tokens',
      page,
      status,
      providerId,
    ],
    queryFn: ({ signal }) =>
      api<Page<QueueToken>>(
        `${sessionApi(organizationId, sessionId)}/tokens?${params}`,
        { signal },
      ),
  });
}

export function useQueueToken(
  organizationId: string,
  sessionId: string,
  tokenId: string,
  poll: boolean,
) {
  return useQuery({
    ...live,
    refetchInterval: poll ? refreshInterval : false,
    queryKey: [...key(organizationId), 'session', sessionId, 'token', tokenId],
    queryFn: ({ signal }) =>
      api<QueueTokenDetail>(
        `${sessionApi(organizationId, sessionId)}/tokens/${tokenId}`,
        { signal },
      ),
  });
}

export function useQueueMutation<T, Input>(
  organizationId: string,
  mutationFn: (input: Input) => Promise<T>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      client.invalidateQueries({ queryKey: key(organizationId) }),
  });
}

export function accessLost(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403 || error.status === 404)
  );
}
