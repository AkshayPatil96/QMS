'use client';

import type { PublicTrackingSnapshot } from '@qms/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { LiveTokenBadge } from '@/features/queue/queue-ui';
import { ApiError, publicApi } from '@/lib/api';
import {
  CustomerShell,
  unusableLink,
  usePublicSnapshot,
} from './public-queue-ui';

export function LiveTracking() {
  const { snapshot, credential, enabled, ready } =
    usePublicSnapshot<PublicTrackingSnapshot>('tracking');
  const client = useQueryClient();
  const [confirmation, setConfirmation] = useState<string>();
  const cancel = useMutation({
    mutationFn: (key: string) =>
      publicApi<PublicTrackingSnapshot>('/public/tracking/cancel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}` },
      }),
    async onSuccess(data, key) {
      const queryKey = ['public', 'tracking', key];
      if (!client.getQueryState(queryKey)) return;
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, data);
      await client.invalidateQueries({ queryKey, exact: true });
    },
    onError(_, key) {
      void client.invalidateQueries({
        queryKey: ['public', 'tracking', key],
        exact: true,
      });
    },
  });
  const data = snapshot.data;
  const expired =
    snapshot.error instanceof ApiError && snapshot.error.status === 410;
  const unavailable = ready && (!enabled || unusableLink(snapshot.error));
  const stale = snapshot.isError || snapshot.fetchStatus === 'paused';

  return (
    <CustomerShell
      organization={data?.organization}
      pending={!ready || (enabled && snapshot.isPending)}
    >
      <section className="stack">
        <h1>Track your token</h1>
        {unavailable ? (
          <p role="status">
            {expired
              ? 'This tracking link has expired.'
              : 'Open the private tracking link from your booking confirmation.'}
          </p>
        ) : !ready ||
          (snapshot.isPending && snapshot.fetchStatus !== 'paused') ? (
          <LoadingState label="Loading your token…" />
        ) : !data ? (
          <ErrorState
            error={snapshot.error}
            retry={() => void snapshot.refetch()}
          />
        ) : (
          <>
            {stale && (
              <div className="alert alert-warning" role="status">
                Connection interrupted. Showing the last update.
              </div>
            )}
            {data.sessionStatus === 'PAUSED' && (
              <div className="alert alert-warning" role="status">
                The queue is paused.
              </div>
            )}
            <div className="token-card" aria-live="polite">
              <LiveTokenBadge status={data.status} />
              <strong className="token-no md">{data.displayLabel}</strong>
              <span>
                {data.branch.name} · {data.service.name}
              </span>
              {data.providerLabel && <span>{data.providerLabel}</span>}
              {data.status === 'WAITING' &&
                (data.requiresCheckIn && !data.checkedIn ? (
                  <>
                    <strong>Check in at reception when you arrive.</strong>
                    {data.ahead !== null && (
                      <span>
                        {data.ahead === 0
                          ? 'No one is checked in ahead of you yet.'
                          : `${data.ahead} checked in ahead of you right now.`}
                      </span>
                    )}
                    {!!data.estimatedWaitMinutes && (
                      <span>
                        About {data.estimatedWaitMinutes} min wait if you check
                        in now
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    {data.checkedIn && <span>Checked in</span>}
                    {data.ahead !== null && (
                      <strong>
                        {data.ahead === 0
                          ? 'You’re next'
                          : `${data.ahead} ahead of you`}
                      </strong>
                    )}
                    {!!data.estimatedWaitMinutes && (
                      <span>About {data.estimatedWaitMinutes} min wait</span>
                    )}
                  </>
                ))}
              {data.status === 'CALLED' && (
                <strong>
                  Please proceed to {data.providerLabel ?? 'reception'}.
                </strong>
              )}
            </div>
            <p className="small muted">
              Updated{' '}
              {new Date(snapshot.dataUpdatedAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </p>
            {cancel.variables === credential && cancel.error && (
              <ErrorNotice error={cancel.error} />
            )}
            <div className="row">
              <button
                type="button"
                className="btn"
                onClick={() => void snapshot.refetch()}
                disabled={snapshot.isFetching}
              >
                Refresh status
              </button>
              {['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(data.status) && (
                <Link
                  className="btn btn-primary"
                  href={`/c/${data.organization.slug}?branch=${data.branch.slug}`}
                >
                  Book again
                </Link>
              )}
              {data.status === 'WAITING' && credential && (
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  disabled={stale || cancel.isPending}
                  onClick={() => setConfirmation(credential)}
                >
                  Cancel token
                </button>
              )}
            </div>
            {confirmation && confirmation === credential && (
              <ConfirmDialog
                title="Cancel your token?"
                text="This will release your place in the queue."
                confirm="Cancel token"
                dismiss="Keep my token"
                danger
                onClose={() => setConfirmation(undefined)}
                onConfirm={() => {
                  setConfirmation(undefined);
                  cancel.mutate(credential);
                }}
              />
            )}
          </>
        )}
      </section>
    </CustomerShell>
  );
}
