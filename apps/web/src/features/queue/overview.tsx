'use client';

import {
  Activity,
  Check,
  ChevronRight,
  CircleCheck,
  CirclePlay,
  CircleX,
  Coffee,
  Layers,
  ListOrdered,
  MapPinCheck,
  Megaphone,
  Plus,
  QrCode,
  Ticket,
  Timer,
  Tv,
  UserPlus,
  UserRoundPlus,
  Users,
  UsersRound,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BarChart, Kpi, SampleBadge, Timeline } from '@/components/kit';
import { useCount } from '@/components/record-table';
import {
  Avatar,
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { SessionBadge, TokenBadge } from '@/features/sample/badges';
import {
  dailyTokens,
  days14,
  hours,
  peakHours,
  type SessionStatus,
  type Token,
} from '@/features/sample/data';
import { eta } from '@/features/sample/queue-store';
import { displayHref } from './insights';
import {
  TokenDrawer,
  useQueueActions,
  useTenantQueue,
  WalkInDrawer,
} from './live-queue';

export function BusinessOverview() {
  const { membership } = useWorkspace();
  const api = `/organizations/${membership.organization.id}`;
  const services = useCount(`${api}/services`);
  const providers = useCount(`${api}/providers`);
  if (services.isPending || providers.isPending)
    return <LoadingState label="Loading your business…" />;
  const error = services.error ?? providers.error;
  if (error) return <ErrorNotice error={error} />;
  if (!services.data || !providers.data)
    return (
      <SetupChecklist
        services={services.data ?? 0}
        providers={providers.data ?? 0}
      />
    );
  return <TodayDashboard />;
}

function SetupChecklist({
  services,
  providers,
}: {
  services: number;
  providers: number;
}) {
  const { base, terms } = useTenantQueue();
  const { membership } = useWorkspace();
  const steps: [string, LucideIcon, boolean, string][] = [
    [
      `Add your ${terms.services.toLowerCase()}`,
      Layers,
      services > 0,
      `${base}/services`,
    ],
    [
      `Add your ${terms.providers.toLowerCase()}`,
      UsersRound,
      providers > 0,
      `${base}/providers`,
    ],
    ['Create your first queue', ListOrdered, false, `${base}/queue-settings`],
    ['Print the QR code poster', QrCode, false, `${base}/settings?tab=qr`],
    ['Connect a reception display', Tv, false, `${base}/displays`],
  ];
  const done = steps.filter((s) => s[2]).length;
  return (
    <>
      <PageHeading
        title={`Welcome to QMS, ${membership.organization.name}`}
        description="Finish these steps to issue your first token. Most businesses are ready in about 15 minutes."
      />
      <div className="grid-3">
        <section className="card" style={{ gridColumn: 'span 2' }}>
          <header className="card-header">
            <h2>Set up your business</h2>
            <span className="small muted">
              {done} of {steps.length} done
            </span>
          </header>
          <div className="card-body stack">
            <div
              className="progress"
              role="progressbar"
              aria-label="Setup progress"
              aria-valuenow={(done / steps.length) * 100}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${(done / steps.length) * 100}%` }} />
            </div>
            {steps.map(([label, Icon, complete, href]) => (
              <Link
                key={label}
                href={href}
                className="card card-body row"
                style={{ textDecoration: 'none' }}
              >
                <span
                  className={`badge ${complete ? 'badge-success' : 'badge-neutral'}`}
                >
                  {complete ? (
                    <Check aria-hidden="true" />
                  ) : (
                    <Icon aria-hidden="true" />
                  )}
                </span>
                <span
                  className={`grow ${complete ? 'muted' : 'strong'}`}
                  style={
                    complete ? { textDecoration: 'line-through' } : undefined
                  }
                >
                  {label}
                </span>
                {!complete && <ChevronRight aria-hidden="true" />}
              </Link>
            ))}
          </div>
        </section>
        <section className="card">
          <EmptyState
            icon={ListOrdered}
            title="No queue activity yet"
            description={`Once your first queue opens, today’s ${terms.customers.toLowerCase()}, wait times and ${terms.providers.toLowerCase()} appear here.`}
            action={
              <Link className="btn btn-primary" href={`${base}/queue-settings`}>
                <Plus />
                Create first queue
              </Link>
            }
          />
        </section>
      </div>
    </>
  );
}

function TodayDashboard() {
  const { queue, terms, base } = useTenantQueue();
  const { membership } = useWorkspace();
  const { actions, dialog } = useQueueActions(queue);
  const [walkIn, setWalkIn] = useState(false);
  const [open, setOpen] = useState<Token>();
  const org = membership.organization;
  const tv = displayHref(org.id, 'single', org.name, org.businessCategory);
  const waiting = queue.waitingFor();
  const count = (status: Token['status']) =>
    queue.tokens.filter((t) => t.status === status).length;
  const t = queue.tokens;
  const recent = [
    {
      icon: Megaphone,
      label: `${t[7]?.no} called to ${queue.providers[0].room}`,
      time: '2 min ago',
    },
    {
      icon: UserPlus,
      label: `Walk-in ${t.at(-1)?.no} added at reception`,
      time: '5 min ago',
    },
    { icon: MapPinCheck, label: `${t[9]?.no} checked in`, time: '7 min ago' },
    {
      icon: CircleCheck,
      label: `${t[4]?.no} completed with ${queue.providers[0].short}`,
      time: '11 min ago',
    },
    {
      icon: CircleX,
      label: `${t[3]?.no} cancelled from tracking link`,
      time: '18 min ago',
    },
  ];
  const sessions: [string, SessionStatus, number, string][] = [
    ['Morning session', queue.session, waiting.length, '09:00–13:00'],
    ['Evening session', 'closed', 0, '17:00–21:00'],
  ];
  const quick: [LucideIcon, string, string | (() => void)][] = [
    [UserPlus, 'Add walk-in', () => setWalkIn(true)],
    [CirclePlay, 'Open queue', `${base}/queue-settings`],
    [ListOrdered, 'Manage queue', `${base}/queue`],
    [QrCode, 'Booking QR code', `${base}/settings?tab=qr`],
    [Tv, 'Open TV display', tv],
    [UserRoundPlus, `Add ${terms.provider.toLowerCase()}`, `${base}/providers`],
  ];
  return (
    <>
      <PageHeading
        title={`Today at ${queue.org.branch}`}
        description="Morning session open since 09:00."
        action={
          <div className="row">
            <SampleBadge />
            <a className="btn" href={tv} target="_blank" rel="noreferrer">
              <Tv />
              Open TV display
            </a>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setWalkIn(true)}
            >
              <UserPlus />
              Add walk-in
            </button>
          </div>
        }
      />
      <div className="grid-6">
        <Kpi
          label="Total tokens today"
          value={t.length}
          note="+4 vs last Sunday"
          icon={Ticket}
        />
        <Kpi
          label="Currently waiting"
          value={waiting.length}
          note={`${waiting.filter((x) => x.checkedIn).length} checked in`}
          icon={Users}
        />
        <Kpi
          label={`${terms.customers} served`}
          value={count('completed')}
          note="Since 09:00"
          icon={CircleCheck}
        />
        <Kpi
          label="Average wait"
          value="18 min"
          note="Measured, completed tokens"
          icon={Timer}
        />
        <Kpi
          label="Average service"
          value="9 min"
          note="Measured"
          icon={Activity}
        />
        <Kpi
          label="No-shows"
          value={count('no_show')}
          note="Today"
          icon={UserX}
        />
      </div>
      <div className="grid-3">
        <section className="card" style={{ gridColumn: 'span 2' }}>
          <header className="card-header">
            <div>
              <h2>Currently serving</h2>
              <p>{terms.providers} on duty right now</p>
            </div>
            <Link className="btn btn-sm" href={`${base}/queue`}>
              Manage queue
            </Link>
          </header>
          <div
            className="card-body grid-3"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            }}
          >
            {queue.providers.map((p) => {
              const s = queue.serving(p.id);
              return (
                <div className="token-card" key={p.id}>
                  <div className="row" style={{ width: '100%' }}>
                    <Avatar name={p.name} />
                    <div className="grow">
                      <div className="small strong">{p.name}</div>
                      <div className="xsmall muted">{p.room}</div>
                    </div>
                  </div>
                  {p.onBreak ? (
                    <>
                      <span className="token-no md muted">—</span>
                      <span className="badge badge-warning">
                        <Coffee aria-hidden="true" />
                        On break
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="token-no md">{s?.no ?? '—'}</span>
                      {s ? (
                        <TokenBadge status={s.status} />
                      ) : (
                        <span className="badge badge-neutral">Idle</span>
                      )}
                    </>
                  )}
                  <span className="xsmall muted">
                    {queue.waitingFor(p.id).length} waiting
                  </span>
                </div>
              );
            })}
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>Quick actions</h2>
          </header>
          <div
            className="card-body grid-2"
            style={{ gap: 8, gridTemplateColumns: '1fr 1fr' }}
          >
            {quick.map(([Icon, label, to]) => {
              const style = {
                height: 'auto',
                width: '100%',
                padding: 12,
                flexDirection: 'column' as const,
                gap: 6,
                whiteSpace: 'normal' as const,
              };
              return typeof to === 'string' ? (
                <Link
                  key={label}
                  className="btn"
                  style={style}
                  href={to}
                  target={to === tv ? '_blank' : undefined}
                >
                  <Icon aria-hidden="true" />
                  <span className="small">{label}</span>
                </Link>
              ) : (
                <button
                  key={label}
                  type="button"
                  className="btn"
                  style={style}
                  onClick={to}
                >
                  <Icon aria-hidden="true" />
                  <span className="small">{label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
      <div className="grid-3">
        <section className="card">
          <header className="card-header">
            <h2>Queues</h2>
            <Link
              className="btn btn-sm btn-ghost"
              href={`${base}/queue-settings`}
            >
              Settings
            </Link>
          </header>
          <div className="card-body stack-small">
            {sessions.map(([name, status, n, time]) => (
              <div className="row between" key={name}>
                <div>
                  <div className="small strong">{name}</div>
                  <div className="xsmall muted">
                    {time} · {n} waiting
                  </div>
                </div>
                <SessionBadge status={status} />
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>Up next</h2>
            <span className="xsmall muted">Estimated</span>
          </header>
          <div className="table-scroll">
            <table className="data-table">
              <tbody>
                {waiting.slice(0, 5).map((x) => (
                  <tr
                    key={x.no}
                    className="clickable"
                    onClick={() => setOpen(x)}
                  >
                    <td className="strong num">{x.no}</td>
                    <td>
                      {x.name}
                      <small>{x.service}</small>
                    </td>
                    <td className="muted num">{eta(queue.position(x))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>Recent activity</h2>
          </header>
          <div className="card-body">
            <Timeline items={recent} />
          </div>
        </section>
      </div>
      <div className="grid-2">
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Daily {terms.customer.toLowerCase()} volume</h2>
              <p>Tokens issued, last 14 days</p>
            </div>
          </header>
          <div className="card-body">
            <BarChart
              values={[...dailyTokens.slice(0, 13), t.length]}
              labels={days14}
              highlight={13}
              label="Daily tokens"
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Peak hours</h2>
              <p>Average tokens per hour, last 4 weeks</p>
            </div>
          </header>
          <div className="card-body">
            <BarChart
              values={peakHours}
              labels={hours}
              highlight={2}
              label="Tokens by hour"
            />
          </div>
        </section>
      </div>
      {walkIn && (
        <WalkInDrawer
          queue={queue}
          actions={actions}
          onClose={() => setWalkIn(false)}
        />
      )}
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
