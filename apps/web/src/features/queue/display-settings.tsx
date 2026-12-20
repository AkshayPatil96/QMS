'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import {
  ErrorNotice,
  ErrorState,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import {
  LinkField,
  useBrowserLocation,
} from '@/features/public/public-queue-ui';
import { api } from '@/lib/api';
import { canManage } from '@/lib/presentation';
import { queueApi } from './queue-data';
import { useBranchQueues } from '@/features/auth/branch-scope';

export function DisplaysScreen() {
  const { membership } = useWorkspace();
  const canConfigure = canManage(membership.role);
  const organizationId = membership.organization.id;
  const queues = useBranchQueues(canConfigure ? organizationId : undefined);
  const [picked, setPicked] = useState('');
  // A branch link shows all of the branch's queues; a queue link shows one.
  const branches = [
    ...Map.groupBy(queues.data ?? [], ({ branch }) => branch.id).values(),
  ];
  const targets = branches.flatMap((group) => [
    {
      value: `branches/${group[0]?.branch.id}`,
      label: `All queues at ${group[0]?.branch.name}`,
    },
    ...group.map(({ id, name, branch }) => ({
      value: `queues/${id}`,
      label: `${name} · ${branch.name}`,
    })),
  ]);
  const selected = targets.find(({ value }) => value === picked) ?? targets[0];
  return (
    <>
      <PageHeading
        title="Display screens"
        description="Show token calls on a reception TV. Create a private display link for a whole branch or a single queue."
      />
      <section className="card card-body stack">
        {!canConfigure ? (
          <p>Ask an owner or administrator to set up the reception display.</p>
        ) : queues.isPending ? (
          <LoadingState label="Loading queues…" />
        ) : queues.isError ? (
          <ErrorState
            error={queues.error}
            retry={() => void queues.refetch()}
          />
        ) : selected ? (
          <>
            <label className="field">
              <span>Show on the screen</span>
              <select
                className="input"
                value={selected.value}
                onChange={(event) => setPicked(event.target.value)}
              >
                {targets.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <DisplayLink
              key={selected.value}
              path={`${queueApi(organizationId)}/${selected.value}/display`}
            />
          </>
        ) : (
          <p>Create a queue in Queue settings to set up a display.</p>
        )}
      </section>
    </>
  );
}

function DisplayLink({ path }: { path: string }) {
  const location = useBrowserLocation();
  const client = useQueryClient();
  const queryKey = ['data', path];
  const [credential, setCredential] = useState<string>();
  const [confirmation, setConfirmation] = useState<'replace' | 'revoke'>();
  const status = useQuery({
    queryKey,
    queryFn: ({ signal }) => api<{ enabled: boolean }>(path, { signal }),
  });
  const change = useMutation({
    mutationFn: async (action: 'issue' | 'revoke') => {
      if (action === 'revoke') {
        await api<void>(path, { method: 'DELETE' });
        return undefined;
      }
      return (await api<{ credential: string }>(path, { method: 'POST' }))
        .credential;
    },
    onMutate() {
      setCredential(undefined);
    },
    onSuccess(key) {
      setCredential(key);
      client.setQueryData(queryKey, { enabled: Boolean(key) });
    },
    onSettled() {
      return client.invalidateQueries({ queryKey, exact: true });
    },
  });

  if (status.isPending) return <LoadingState label="Loading display status…" />;
  if (status.isError)
    return (
      <ErrorState error={status.error} retry={() => void status.refetch()} />
    );
  const enabled = status.data.enabled;
  const href = credential ? `/display#key=${credential}` : undefined;
  return (
    <div className="stack">
      <div className="row">
        <h2>Reception display</h2>
        <span className={`badge ${enabled ? 'badge-success' : ''}`}>
          {enabled ? 'Link active' : 'Off'}
        </span>
      </div>
      {href && location ? (
        <>
          <LinkField
            label="Private display link"
            value={new URL(href, location).href}
          />
          <p className="muted">
            Save this link and open it in the TV’s browser. Use full-screen mode
            on the TV.
          </p>
          <a className="btn" href={href} target="_blank" rel="noreferrer">
            Open display
          </a>
        </>
      ) : enabled ? (
        <p className="muted">
          Use the link you already saved, or replace it to get a new one.
        </p>
      ) : null}
      {change.error && <ErrorNotice error={change.error} />}
      <div className="row wrap">
        <button
          className="btn btn-primary"
          type="button"
          disabled={change.isPending}
          onClick={() =>
            enabled ? setConfirmation('replace') : change.mutate('issue')
          }
        >
          {enabled ? 'Replace display link' : 'Create display link'}
        </button>
        {enabled && (
          <button
            className="btn btn-danger-outline"
            type="button"
            disabled={change.isPending}
            onClick={() => setConfirmation('revoke')}
          >
            Revoke display link
          </button>
        )}
      </div>
      {confirmation && (
        <ConfirmDialog
          title={
            confirmation === 'replace'
              ? 'Replace display link?'
              : 'Revoke display link?'
          }
          text="The existing TV link will stop working."
          confirm={confirmation === 'replace' ? 'Replace link' : 'Revoke link'}
          danger
          onClose={() => setConfirmation(undefined)}
          onConfirm={() => {
            change.mutate(confirmation === 'replace' ? 'issue' : 'revoke');
            setConfirmation(undefined);
          }}
        />
      )}
    </div>
  );
}
