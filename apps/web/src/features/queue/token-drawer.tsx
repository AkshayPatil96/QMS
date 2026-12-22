'use client';

import type {
  QueueSession,
  QueueSessionSnapshot,
  QueueToken,
  QueueTokenAction,
  QueueTokenEvent,
  QueueTokenResolutionReason,
} from '@qms/types';
import { CircleCheck, History, Ticket } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Timeline } from '@/components/kit';
import { ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { CheckInBadge } from '@/features/sample/badges';
import { api } from '@/lib/api';
import type { Terms } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import {
  accessLost,
  sessionApi,
  useQueueMutation,
  useQueueProviders,
  useQueueToken,
} from './queue-data';
import {
  LiveTokenBadge,
  QueueStale,
  queueTime,
  tokenQuickActions,
} from './queue-ui';

const eventLabels: Record<QueueTokenEvent['action'], string> = {
  ISSUED: 'Token issued',
  CHECKED_IN: 'Checked in',
  ASSIGNED: 'Assignment updated',
  CALLED: 'Called',
  RECALLED: 'Recalled',
  STARTED: 'Service started',
  COMPLETED: 'Completed',
  SKIPPED: 'Skipped',
  REQUEUED: 'Returned to queue',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'Marked no-show',
};
const reasons: Record<QueueTokenResolutionReason, string> = {
  CUSTOMER_REQUEST: 'Customer request',
  DUPLICATE: 'Duplicate token',
  LEFT: 'Customer left',
  NO_RESPONSE: 'No response',
  OTHER: 'Other',
};
type Action = {
  action: QueueTokenAction;
  providerId?: string | null;
  reason?: QueueTokenResolutionReason;
};

export function TokenDrawer({
  session,
  tokenId,
  terms,
  eligibleProviders,
  onClose,
}: {
  session: QueueSession;
  tokenId: string;
  terms: Terms;
  eligibleProviders?: QueueSessionSnapshot['eligibleProviders'];
  onClose: () => void;
}) {
  const [resolution, setResolution] = useState<'CANCEL' | 'NO_SHOW'>();
  const [reason, setReason] =
    useState<QueueTokenResolutionReason>('CUSTOMER_REQUEST');
  const [choice, setChoice] = useState<string>();
  const toast = useToast();
  const query = useQueueToken(
    session.organizationId,
    session.id,
    tokenId,
    session.status !== 'CLOSED',
  );
  const providers = useQueueProviders(session.organizationId);
  const mutation = useQueueMutation(session.organizationId, (body: Action) =>
    api<QueueToken>(
      `${sessionApi(session.organizationId, session.id)}/tokens/${tokenId}/actions`,
      { method: 'POST', body },
    ),
  );
  const token = accessLost(query.error) ? undefined : query.data;
  const canAct =
    session.status !== 'CLOSED' &&
    eligibleProviders !== undefined &&
    !query.isError;
  const actions = tokenQuickActions(token);
  const canCancel =
    !!token && ['WAITING', 'CALLED', 'SKIPPED'].includes(token.status);
  const canNoShow = token?.status === 'CALLED' || token?.status === 'SKIPPED';
  const assigned = choice ?? token?.providerId ?? '';
  const providerName = providers.data?.find(
    ({ id }) => id === token?.providerId,
  )?.displayName;
  const providerUnavailable =
    !!token?.providerId &&
    !eligibleProviders?.some(({ id }) => id === token.providerId);

  return (
    <Dialog
      drawer
      title={token ? `Token ${token.displayLabel}` : 'Token details'}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {query.isPending ? (
        <LoadingState label="Loading token…" />
      ) : !token ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : (
        <div className="stack">
          <QueueStale error={query.error} retry={() => void query.refetch()} />
          <div className="row wrap">
            <strong className="token-no md">{token.displayLabel}</strong>
            <LiveTokenBadge status={token.status} />
          </div>
          <dl className="details detail-grid">
            <div>
              <dt>{terms.customer}</dt>
              <dd>{token.customerName}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{token.maskedPhone ?? '—'}</dd>
            </div>
            <div>
              <dt>{terms.provider}</dt>
              <dd>
                {providerName ?? (token.providerId ? 'Assigned' : 'Unassigned')}
              </dd>
            </div>
            <div>
              <dt>Arrival</dt>
              <dd>
                <CheckInBadge checkedIn={!!token.checkedInAt} />
              </dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd>
                {token.source === 'ONLINE_BOOKING'
                  ? token.entryChannel === 'QR'
                    ? 'Online booking · QR'
                    : 'Online booking'
                  : 'Walk-in'}
              </dd>
            </div>
          </dl>
          {mutation.error && <ErrorNotice error={mutation.error} />}
          {canAct && (
            <>
              <div className="row wrap">
                {actions.map(([action, label], index) => (
                  <button
                    className={index === 0 ? 'btn btn-primary' : 'btn'}
                    type="button"
                    key={action}
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate(
                        { action },
                        {
                          onSuccess: (updated) =>
                            action === 'RECALL' &&
                            toast(`${updated.displayLabel} called again`),
                        },
                      )
                    }
                  >
                    {label}
                  </button>
                ))}
                {canCancel && (
                  <button
                    className="btn btn-danger-outline"
                    type="button"
                    disabled={mutation.isPending}
                    onClick={() => {
                      setResolution('CANCEL');
                      setReason('CUSTOMER_REQUEST');
                    }}
                  >
                    Cancel token
                  </button>
                )}
                {canNoShow && (
                  <button
                    className="btn btn-danger-outline"
                    type="button"
                    disabled={mutation.isPending}
                    onClick={() => {
                      setResolution('NO_SHOW');
                      setReason('NO_RESPONSE');
                    }}
                  >
                    Mark no-show
                  </button>
                )}
              </div>
              {resolution &&
                (resolution === 'CANCEL' ? canCancel : canNoShow) && (
                  <form
                    className="card card-body stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      mutation.mutate(
                        { action: resolution, reason },
                        { onSuccess: () => setResolution(undefined) },
                      );
                    }}
                  >
                    <label className="field">
                      <span>Reason</span>
                      <select
                        className="input"
                        value={reason}
                        disabled={mutation.isPending}
                        onChange={(event) =>
                          setReason(
                            event.target.value as QueueTokenResolutionReason,
                          )
                        }
                      >
                        {Object.entries(reasons)
                          // A no-show is about absence, not a request or duplicate.
                          .filter(
                            ([key]) =>
                              resolution === 'CANCEL' ||
                              !['CUSTOMER_REQUEST', 'DUPLICATE'].includes(key),
                          )
                          .map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                      </select>
                    </label>
                    <div className="form-actions">
                      <button
                        type="button"
                        className="btn"
                        disabled={mutation.isPending}
                        onClick={() => setResolution(undefined)}
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        className="btn btn-danger-outline"
                        disabled={mutation.isPending}
                      >
                        {resolution === 'CANCEL'
                          ? 'Confirm cancellation'
                          : 'Confirm no-show'}
                      </button>
                    </div>
                  </form>
                )}
              {token.status === 'WAITING' && (
                <form
                  className="stack-small"
                  onSubmit={(event) => {
                    event.preventDefault();
                    mutation.mutate(
                      { action: 'ASSIGN', providerId: assigned || null },
                      { onSuccess: () => setChoice(undefined) },
                    );
                  }}
                >
                  <label className="field">
                    <span>Assign {terms.provider.toLowerCase()}</span>
                    <select
                      className="input"
                      value={assigned}
                      disabled={mutation.isPending}
                      onChange={(event) => setChoice(event.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {providerUnavailable && token.providerId && (
                        <option value={token.providerId} disabled>
                          {providerName ?? 'Assigned'} (unavailable)
                        </option>
                      )}
                      {eligibleProviders.map(({ id, displayName }) => (
                        <option value={id} key={id}>
                          {displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="btn"
                    disabled={
                      mutation.isPending ||
                      assigned === (token.providerId ?? '')
                    }
                    type="submit"
                  >
                    Save assignment
                  </button>
                </form>
              )}
            </>
          )}
          <section className="stack-small" aria-label="Token activity">
            <h3>Activity</h3>
            <Timeline
              items={token.events.map((event) => ({
                icon:
                  event.action === 'COMPLETED'
                    ? CircleCheck
                    : event.action === 'ISSUED'
                      ? Ticket
                      : History,
                label: eventLabels[event.action],
                detail: event.reason
                  ? (reasons[event.reason as QueueTokenResolutionReason] ??
                    (event.reason === 'DAY_ENDED'
                      ? event.actorType === 'SYSTEM'
                        ? 'Day ended automatically'
                        : 'Day ended'
                      : event.reason))
                  : undefined,
                time: queueTime(event.createdAt, session.timezone),
              }))}
            />
          </section>
        </div>
      )}
    </Dialog>
  );
}
