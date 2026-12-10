'use client';

import { Check, Coffee, Lock, Play } from 'lucide-react';
import { useState } from 'react';
import { PreviewNotice, SampleBadge, Timeline } from '@/components/kit';
import { Avatar } from '@/components/ui';
import { useToast } from '@/providers/query-provider';
import { CheckInBadge } from './badges';
import type { Token } from './data';
import {
  ServingPanel,
  TokenDrawer,
  useQueueActions,
  useTenantQueue,
} from './queue-preview';

export function ProviderWorkspaceScreen() {
  const { queue, terms } = useTenantQueue();
  const { actions, dialog } = useQueueActions(queue);
  const toast = useToast();
  const [open, setOpen] = useState<Token>();
  const provider = queue.providers[0];
  const up = queue.waitingFor(provider.id);
  const done = queue.tokens.filter(
    (t) => t.status === 'completed' && t.providerId === provider.id,
  );
  return (
    <>
      <PreviewNotice />
      <header className="page-heading">
        <div className="cell-person">
          <Avatar name={provider.name} />
          <div>
            <h1>{provider.name}</h1>
            <p>{provider.room} · Morning session</p>
          </div>
        </div>
        <div className="row">
          <SampleBadge />
          {provider.onBreak ? (
            <span className="badge badge-warning">
              <Coffee />
              On break
            </span>
          ) : (
            <span className="badge badge-success">
              <Check />
              Available
            </span>
          )}
          <button
            type="button"
            className="btn btn-large"
            onClick={() => {
              queue.update((s) => ({
                ...s,
                breaks: { ...s.breaks, [provider.id]: !provider.onBreak },
              }));
              toast(
                provider.onBreak
                  ? 'You’re available again.'
                  : 'Availability paused.',
              );
            }}
          >
            {provider.onBreak ? <Play /> : <Coffee />}
            {provider.onBreak ? 'Resume availability' : 'Pause availability'}
          </button>
        </div>
      </header>
      {provider.onBreak && (
        <div className="alert alert-warning">
          <Coffee />
          <div>
            <strong>You’re on a break</strong>
            <p>
              Your {terms.customers.toLowerCase()} were told about a short
              delay. New tokens go to other {terms.providers.toLowerCase()} if
              the queue uses a shared pool.
            </p>
          </div>
        </div>
      )}
      <div className="grid-main">
        <div className="stack">
          <ServingPanel
            queue={queue}
            actions={actions}
            providerId={provider.id}
            onOpen={setOpen}
          />
          <section className="card">
            <header className="card-header">
              <h2>Up next</h2>
              <span className="small muted">{up.length} waiting</span>
            </header>
            {up[0] && (
              <div
                className="card-body row"
                style={{ gap: 16, borderBottom: '1px solid var(--border)' }}
              >
                <span className="token-no md">{up[0].no}</span>
                <div className="grow">
                  <strong>{up[0].name}</strong>
                  <div className="small muted">{up[0].service}</div>
                </div>
                <CheckInBadge checkedIn={up[0].checkedIn} />
              </div>
            )}
            <div className="table-scroll">
              <table className="data-table">
                <tbody>
                  {up.slice(1, 8).map((t) => (
                    <tr
                      key={t.no}
                      className="clickable"
                      onClick={() => setOpen(t)}
                    >
                      <td>
                        <strong className="num">{t.no}</strong>
                      </td>
                      <td>{t.name}</td>
                      <td className="hide-sm">{t.service}</td>
                      <td>
                        <CheckInBadge checkedIn={t.checkedIn} />
                      </td>
                    </tr>
                  ))}
                  {up.length <= 1 && (
                    <tr>
                      <td className="muted">No one else waiting.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <section className="card">
          <header className="card-header">
            <h2>Completed today</h2>
            <span className="badge badge-success num">{done.length}</span>
          </header>
          <div className="card-body">
            {done.length ? (
              <Timeline
                items={done.map((t) => ({
                  icon: Check,
                  label: <strong className="num">{t.no}</strong>,
                  detail: t.service,
                  time: t.doneAt ?? '',
                }))}
              />
            ) : (
              <p className="small muted">None yet</p>
            )}
          </div>
          <footer className="card-footer">
            <p className="xsmall muted row">
              <Lock aria-hidden="true" />
              The workspace doesn’t store medical notes, prescriptions or
              diagnoses.
            </p>
          </footer>
        </section>
      </div>
      {open && (
        <TokenDrawer
          queue={queue}
          actions={actions}
          token={open}
          onClose={() => setOpen(undefined)}
        />
      )}
      {dialog}
    </>
  );
}
