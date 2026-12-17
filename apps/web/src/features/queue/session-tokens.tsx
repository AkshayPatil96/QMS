'use client';

import type {
  QueueSession,
  QueueTokenAction,
  QueueTokenStatus,
} from '@qms/types';
import { ListOrdered, PanelRightOpen } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { CheckInBadge } from '@/features/sample/badges';
import type { Terms } from '@/lib/presentation';
import { accessLost, useQueueProviders, useQueueTokens } from './queue-data';
import {
  LiveTokenBadge,
  QueuePager,
  QueueStale,
  queueTime,
  tokenQuickActions,
} from './queue-ui';

const filters = [
  ['WAITING', 'Waiting'],
  ['CALLED', 'Called'],
  ['IN_SERVICE', 'In service'],
  ['SKIPPED', 'Skipped'],
  ['COMPLETED', 'Completed'],
  ['CANCELLED', 'Cancelled'],
  ['NO_SHOW', 'No-show'],
  ['', 'All'],
] satisfies [QueueTokenStatus | '', string][];

export function SessionTokens({
  session,
  terms,
  onToken,
  onAction,
  actionDisabled,
  providerOptions,
}: {
  session: QueueSession;
  terms: Terms;
  onToken: (id: string) => void;
  // Only live sessions pass this; history rows stay read-only.
  onAction?: (id: string, action: QueueTokenAction) => void;
  actionDisabled?: boolean;
  // Live sessions pass the queue's own providers; history falls back to all.
  providerOptions?: { id: string; displayName: string }[];
}) {
  const [status, setStatus] = useState<QueueTokenStatus | ''>(
    session.status === 'CLOSED' ? '' : 'WAITING',
  );
  const [provider, setProvider] = useState('');
  const [page, setPage] = useState(1);
  const providers = useQueueProviders(session.organizationId);
  const tokens = useQueueTokens(
    session.organizationId,
    session.id,
    page,
    status || undefined,
    provider || undefined,
    session.status !== 'CLOSED',
  );
  const providerNames = new Map(
    providers.data?.map(({ id, displayName }) => [id, displayName]),
  );
  const position = status === 'WAITING' && !provider;
  return (
    <section className="card" aria-label="Session tokens">
      <header className="card-header queue-table-top">
        <h2>Session tokens</h2>
        <label className="field queue-provider-filter">
          <span>{terms.provider}</span>
          <select
            className="input"
            value={provider}
            onChange={(event) => {
              setProvider(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All {terms.providers.toLowerCase()}</option>
            {(providerOptions ?? providers.data)?.map(({ id, displayName }) => (
              <option key={id} value={id}>
                {displayName}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="tabs queue-tabs" role="group" aria-label="Token status">
        {filters.map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tokens.isPending ? (
        <LoadingState label="Loading tokens…" />
      ) : accessLost(tokens.error) || !tokens.data ? (
        <ErrorState error={tokens.error} retry={() => void tokens.refetch()} />
      ) : (
        <>
          <QueueStale
            error={tokens.error}
            retry={() => void tokens.refetch()}
          />
          {tokens.data.items.length === 0 ? (
            <EmptyState
              icon={ListOrdered}
              title={
                status === 'WAITING'
                  ? 'No one is waiting'
                  : 'No matching tokens'
              }
            />
          ) : (
            <div
              className="table-scroll"
              role="region"
              aria-label="Queue token list"
              tabIndex={0}
            >
              <table className="data-table queue-token-table">
                <thead>
                  <tr>
                    {position && (
                      <th scope="col" className="hide-sm">
                        Position
                      </th>
                    )}
                    <th scope="col">Token</th>
                    <th scope="col">{terms.customer}</th>
                    <th scope="col" className="hide-sm">
                      {terms.provider}
                    </th>
                    <th scope="col">Status</th>
                    <th scope="col" className="hide-lg">
                      Issued
                    </th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tokens.data.items.map((token, index) => (
                    <tr key={token.id}>
                      {position && (
                        <td className="hide-sm muted num">
                          {(page - 1) * tokens.data.limit + index + 1}
                        </td>
                      )}
                      <td className="num strong">{token.displayLabel}</td>
                      <td>
                        {token.customerName}
                        {token.source === 'ONLINE_BOOKING' && (
                          <small className="queue-subtext">
                            {token.entryChannel === 'QR'
                              ? 'Online booking · QR'
                              : 'Online booking'}
                          </small>
                        )}
                        {token.maskedPhone && (
                          <small className="queue-subtext">
                            {token.maskedPhone}
                          </small>
                        )}
                      </td>
                      <td className="hide-sm">
                        {token.providerId
                          ? (providerNames.get(token.providerId) ?? 'Assigned')
                          : 'Unassigned'}
                      </td>
                      <td>
                        <div className="row">
                          <LiveTokenBadge status={token.status} />
                          {token.checkedInAt && token.status === 'WAITING' && (
                            <span className="hide-lg">
                              <CheckInBadge checkedIn />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="hide-lg muted num">
                        {queueTime(token.createdAt, session.timezone)}
                      </td>
                      <td>
                        <div className="row queue-row-actions">
                          {onAction &&
                            tokenQuickActions(token).map(
                              ([action, label, Icon]) => (
                                <button
                                  key={action}
                                  type="button"
                                  className="btn btn-icon"
                                  aria-label={`${label} ${token.displayLabel}`}
                                  disabled={actionDisabled}
                                  onClick={() => onAction(token.id, action)}
                                >
                                  <Icon aria-hidden="true" />
                                </button>
                              ),
                            )}
                          <button
                            type="button"
                            className="btn btn-icon"
                            aria-label={`View ${token.displayLabel}`}
                            onClick={() => onToken(token.id)}
                          >
                            <PanelRightOpen aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <QueuePager
            page={page}
            total={tokens.data.total}
            limit={tokens.data.limit}
            onPage={setPage}
          />
        </>
      )}
    </section>
  );
}
