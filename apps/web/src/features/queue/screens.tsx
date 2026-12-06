'use client';

import {
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Coffee,
  Download,
  Lock,
  Pause,
  Play,
  Plus,
  Search,
  Settings2,
} from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { SampleBadge, Switch, Timeline } from '@/components/kit';
import { Avatar, PageHeading } from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import {
  CheckInBadge,
  SessionBadge,
  TokenBadge,
} from '@/features/sample/badges';
import {
  sources,
  tokenStatus,
  type SessionStatus,
  type Token,
} from '@/features/sample/data';
import { useToast } from '@/providers/query-provider';
import {
  ServingPanel,
  TokenDrawer,
  useQueueActions,
  useTenantQueue,
} from './live-queue';

export function TokenHistoryScreen() {
  const { queue, terms } = useTenantQueue();
  const { actions, dialog } = useQueueActions(queue);
  const toast = useToast();
  const [open, setOpen] = useState<Token>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const term = search.trim().toLowerCase();
  const list = [...queue.tokens]
    .reverse()
    .filter(
      (t) =>
        (!status || t.status === status) &&
        (!term ||
          t.no.toLowerCase().includes(term) ||
          t.name.toLowerCase().includes(term)),
    );
  function exportCsv() {
    const rows = [
      [
        'Token',
        terms.customer,
        terms.service,
        terms.provider,
        'Booked',
        'Status',
      ],
      ...list.map((t) => [
        t.no,
        t.name,
        t.service,
        queue.providerOf(t)?.name ?? '',
        t.created,
        tokenStatus[t.status][0],
      ]),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const link = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })),
      download: 'tokens.csv',
    });
    link.click();
    URL.revokeObjectURL(link.href);
    toast('CSV downloaded.');
  }
  return (
    <>
      <PageHeading
        title="Token history"
        description="Every token issued across your branches."
        action={
          <div className="row">
            <SampleBadge />
            <button type="button" className="btn" onClick={exportCsv}>
              <Download />
              Export CSV
            </button>
          </div>
        }
      />
      <section className="card">
        <div className="table-toolbar">
          <div className="toolbar grow">
            <div className="search grow" style={{ minWidth: 200 }}>
              <Search aria-hidden="true" />
              <input
                className="input"
                type="search"
                placeholder="Token or name"
                aria-label="Search tokens"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="input-group">
              <input
                className="input"
                type="date"
                defaultValue="2026-11-30"
                aria-label="From date"
              />
              <input
                className="input"
                type="date"
                defaultValue="2026-12-06"
                aria-label="To date"
              />
            </div>
            <select
              className="input"
              aria-label={terms.provider}
              defaultValue=""
            >
              <option value="">All {terms.providers.toLowerCase()}</option>
              {queue.providers.map((p) => (
                <option key={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              className="input"
              aria-label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {Object.entries(tokenStatus).map(([key, [label]]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select className="input" aria-label="Source" defaultValue="">
              <option value="">All sources</option>
              {Object.entries(sources).map(([key, [label]]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Token history table"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Token</th>
                <th scope="col">{terms.customer}</th>
                <th scope="col" className="hide-sm">
                  {terms.service}
                </th>
                <th scope="col" className="hide-lg">
                  {terms.provider}
                </th>
                <th scope="col" className="hide-sm">
                  Booked
                </th>
                <th scope="col" className="hide-lg">
                  Waited
                </th>
                <th scope="col" className="hide-lg">
                  Service time
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((t, i) => (
                <tr key={t.no} className="clickable" onClick={() => setOpen(t)}>
                  <td>
                    <strong className="num">{t.no}</strong>
                  </td>
                  <td>
                    {t.name}
                    <small>{t.phone}</small>
                  </td>
                  <td className="hide-sm">{t.service}</td>
                  <td className="hide-lg">{queue.providerOf(t)?.name}</td>
                  <td className="num hide-sm">6 Dec, {t.created}</td>
                  <td className="num hide-lg">
                    {t.calledAt ? `${30 + (i % 15)} min` : '—'}
                  </td>
                  <td className="num hide-lg">
                    {t.doneAt ? `${6 + (i % 9)} min` : '—'}
                  </td>
                  <td>
                    <TokenBadge status={t.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <footer className="table-footer">
          <span>Showing 1–{list.length} of 312</span>
          <div className="row">
            <button type="button" className="btn btn-sm" disabled>
              <ChevronLeft />
              Previous
            </button>
            <span className="num">Page 1 of 13</span>
            <button type="button" className="btn btn-sm">
              Next
              <ChevronRight />
            </button>
          </div>
        </footer>
      </section>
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

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="card">
      <header className="card-header">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      <div className="card-body form-grid">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  children,
  full,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
  full?: boolean;
}) {
  const id = useId();
  return (
    <div className={`field ${full ? 'field-full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

function Unit({
  id,
  value,
  unit,
}: {
  id: string;
  value: number;
  unit: string;
}) {
  return (
    <div className="input-group">
      <input
        className="input"
        id={id}
        type="number"
        min={1}
        defaultValue={value}
      />
      <span className="addon">{unit}</span>
    </div>
  );
}

export {
  Field as SettingsField,
  Section as SettingsSection,
  Unit as UnitInput,
};

export function QueueSettingsScreen() {
  const { queue, terms, base } = useTenantQueue();
  const { actions, dialog } = useQueueActions(queue);
  const toast = useToast();
  const session = (
    name: string,
    hours: string,
    status: SessionStatus,
    live: boolean,
  ) => (
    <div className="card card-body row" style={{ gap: 12 }}>
      <div className="grow">
        <div className="row strong">
          {name}
          <SessionBadge status={status} />
        </div>
        <div className="small muted">{hours}</div>
      </div>
      {live && (
        <div className="row">
          {status === 'open' ? (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  actions.session('paused', terms.customers.toLowerCase())
                }
              >
                <Pause />
                Pause
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger-outline"
                onClick={() =>
                  actions.session('closed', terms.customers.toLowerCase())
                }
              >
                Close
              </button>
            </>
          ) : status === 'paused' ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                actions.session('open', terms.customers.toLowerCase())
              }
            >
              <Play />
              Resume
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() =>
                actions.session('open', terms.customers.toLowerCase())
              }
            >
              <CirclePlay />
              Open now
            </button>
          )}
        </div>
      )}
      {!live && (
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() =>
            toast('The evening session opens automatically at 17:00.')
          }
        >
          <CirclePlay />
          Open now
        </button>
      )}
    </div>
  );
  return (
    <>
      <PageHeading
        title="Queue settings"
        description={`Morning session · ${queue.org.branch}`}
        back={{ href: `${base}/queue`, label: 'Live queue' }}
        action={
          <div className="row">
            <SampleBadge />
            <Link className="btn" href={`${base}/queue`}>
              Cancel
            </Link>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => toast('Changes saved.')}
            >
              Save changes
            </button>
          </div>
        }
      />
      <section className="stack-small" aria-labelledby="sessions">
        <h2 id="sessions">Today’s sessions</h2>
        <div className="grid-2">
          {session(
            'Morning session',
            '09:00–13:00 · Opens automatically',
            queue.session,
            true,
          )}
          {session(
            'Evening session',
            '17:00–21:00 · Opens automatically',
            'closed',
            false,
          )}
        </div>
      </section>
      <Section title="Basics" description="What this queue serves">
        <Field label="Queue name">
          {(id) => (
            <input className="input" id={id} defaultValue="Morning session" />
          )}
        </Field>
        <Field label="Branch">
          {(id) => (
            <select className="input" id={id}>
              <option>{queue.org.branch}</option>
            </select>
          )}
        </Field>
        <Field label={terms.service}>
          {(id) => (
            <select className="input" id={id}>
              <option>All {terms.services.toLowerCase()}</option>
              {queue.org.services.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field
          label={terms.providers}
          hint={`A shared pool sends each ${terms.customer.toLowerCase()} to the next free ${terms.provider.toLowerCase()}.`}
        >
          {(id) => (
            <select className="input" id={id}>
              <option>Shared pool (first available)</option>
              {queue.providers.map((p) => (
                <option key={p.id}>{p.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field
          label="Token prefix"
          hint={`Tokens look like ${queue.org.prefix}-001.`}
        >
          {(id) => (
            <input
              className="input mono"
              id={id}
              maxLength={3}
              defaultValue={queue.org.prefix}
            />
          )}
        </Field>
        <Field label="Maximum tokens per session">
          {(id) => (
            <input
              className="input"
              id={id}
              type="number"
              min={1}
              defaultValue={60}
            />
          )}
        </Field>
      </Section>
      <Section
        title="Hours and timing"
        description="Used for opening and wait estimates"
      >
        <Field label="Opens at">
          {(id) => (
            <input className="input" id={id} type="time" defaultValue="09:00" />
          )}
        </Field>
        <Field label="Closes at">
          {(id) => (
            <input className="input" id={id} type="time" defaultValue="13:00" />
          )}
        </Field>
        <Field
          label="Default service duration"
          hint="Estimates switch to measured averages after 20 tokens."
        >
          {(id) => <Unit id={id} value={10} unit="minutes" />}
        </Field>
        <div className="field">
          <span className="strong small">Sessions</span>
          <p className="field-hint">
            Add a second session for businesses that close at lunch.
          </p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => toast('Session added.')}
          >
            <Plus />
            Add session
          </button>
        </div>
      </Section>
      <Section
        title="Booking"
        description={`How ${terms.customers.toLowerCase()} join`}
      >
        <div className="stack-small">
          <Switch label="Online and QR booking" defaultChecked />
          <Switch label="Walk-ins at reception" defaultChecked />
          <Switch label="Require check-in on arrival" defaultChecked />
        </div>
        <Field
          label="Remote booking capacity"
          hint="Tokens kept for online bookings. The rest are for walk-ins."
        >
          {(id) => (
            <input className="input" id={id} type="number" defaultValue={40} />
          )}
        </Field>
        <Field label="Queue visibility">
          {(id) => (
            <select className="input" id={id}>
              <option>Public: shown on booking page and TV</option>
              <option>Unlisted: link and QR only</option>
              <option>Staff only</option>
            </select>
          )}
        </Field>
      </Section>
      <Section
        title="No-shows and skips"
        description="What happens when someone isn’t there"
      >
        <Field label="Grace period after being called">
          {(id) => (
            <select className="input" id={id} defaultValue="10 minutes">
              <option>5 minutes</option>
              <option>10 minutes</option>
              <option>15 minutes</option>
            </select>
          )}
        </Field>
        <Field label="When grace period ends">
          {(id) => (
            <select className="input" id={id}>
              <option>Mark as skipped</option>
              <option>Mark as no-show</option>
              <option>Do nothing</option>
            </select>
          )}
        </Field>
        <Field label="Skipped tokens">
          {(id) => (
            <select className="input" id={id}>
              <option>Can be recalled until the session closes</option>
              <option>Recall once, then no-show</option>
              <option>Can’t be recalled</option>
            </select>
          )}
        </Field>
      </Section>
      <Section title="Notifications" description="When WhatsApp alerts go out">
        <Field label="First alert when">
          {(id) => (
            <Unit
              id={id}
              value={5}
              unit={`${terms.customers.toLowerCase()} ahead`}
            />
          )}
        </Field>
        <Field label="Second alert when">
          {(id) => (
            <Unit
              id={id}
              value={3}
              unit={`${terms.customers.toLowerCase()} ahead`}
            />
          )}
        </Field>
        <Link className="btn btn-sm" href={`${base}/notifications?tab=rules`}>
          <Settings2 />
          All notification rules
        </Link>
      </Section>
      {dialog}
    </>
  );
}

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

export function useIsProvider() {
  return useWorkspace().membership.role === 'SERVICE_PROVIDER';
}
