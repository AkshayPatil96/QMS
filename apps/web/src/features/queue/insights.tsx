'use client';

import {
  Activity,
  CircleCheck,
  CircleX,
  Download,
  ExternalLink,
  Eye,
  Hourglass,
  Info,
  LayoutTemplate,
  Link2,
  Maximize,
  Pencil,
  Plus,
  QrCode as QrIcon,
  RotateCw,
  Search,
  Send,
  Settings2,
  Ticket,
  Timer,
  TriangleAlert,
  UserX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import {
  BarChart,
  Kpi,
  LineChart,
  LinkTabs,
  SampleBadge,
  Switch,
  Timeline,
} from '@/components/kit';
import { PageHeading } from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { NotificationBadge } from '@/features/sample/badges';
import {
  dailyTokens,
  days14,
  hours,
  notificationRules,
  notificationStatus,
  peakHours,
  type NotificationStatus,
  type Token,
} from '@/features/sample/data';
import type { SampleQueue } from '@/features/sample/queue-store';
import { useToast } from '@/providers/query-provider';
import { useTenantQueue } from '@/features/sample/queue-preview';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export function WhatsAppPreview({
  name,
  brand,
  title,
  text,
  buttons = ['Track token'],
  time = '10:42',
}: {
  name: string;
  brand: string;
  title: string;
  text: string;
  buttons?: string[];
  time?: string;
}) {
  return (
    <div className="wa">
      <div className="wa-top">
        <span className="avatar" style={{ color: brand }}>
          {initials(name)}
        </span>
        <div>
          <strong>{name}</strong>
          <div className="xsmall" style={{ opacity: 0.8 }}>
            Business account
          </div>
        </div>
      </div>
      <div className="wa-body">
        <span className="wa-day">{title}</span>
        <div className="wa-msg">
          <p>{text}</p>
          <time>{time}</time>
          {buttons.map((b) => (
            <div className="wa-btn" key={b}>
              {b.startsWith('Track') ? (
                <ExternalLink aria-hidden="true" />
              ) : (
                <X aria-hidden="true" />
              )}
              {b}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function messages(queue: SampleQueue, customers: string, provider: string) {
  const token = `${queue.org.prefix}-024`;
  return [
    {
      title: 'Token confirmation',
      text: `Hello Rahul, your token ${token} has been confirmed. Track your live queue status using the link below.`,
      buttons: ['Track token', 'Cancel token'],
      time: '09:58',
    },
    {
      title: 'Turn approaching',
      text: `Your turn is approaching. There are 5 ${customers} waiting ahead of you. Estimated wait: 25–35 minutes.`,
      time: '10:21',
    },
    {
      title: 'Next in line',
      text: 'You are next in the queue. Please check in at the reception.',
      time: '10:44',
    },
    {
      title: 'Token called',
      text: `Your token ${token} has been called. Please proceed to ${queue.org.providers[0].room}.`,
      buttons: [],
      time: '10:52',
    },
    {
      title: 'Queue delayed',
      text: 'The queue is temporarily delayed. Your estimated waiting time has been updated.',
      time: '10:30',
    },
    {
      title: 'Queue paused',
      text: `The ${provider} is temporarily unavailable. We will notify you when the queue resumes.`,
      buttons: ['Track token', 'Cancel token'],
      time: '10:33',
    },
  ];
}

export function displayHref(
  organizationId: string,
  layout: 'single' | 'multi',
  name: string,
  category: string,
) {
  return `/display/${organizationId}?${new URLSearchParams({ layout, name, category })}`;
}

export function DisplaysScreen() {
  const { queue, terms } = useTenantQueue();
  const { membership } = useWorkspace();
  const org = membership.organization;
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const screens = [
    {
      name: 'Reception TV',
      scope: 'Morning session',
      layout: 'single' as const,
      label: `Single ${terms.provider.toLowerCase()}`,
      status: 'Online, 2 min ago',
      online: true,
    },
    {
      name: 'Waiting hall',
      scope: 'All queues',
      layout: 'multi' as const,
      label: `All ${terms.providers.toLowerCase()}`,
      status: 'Offline since 08:40',
      online: false,
    },
  ];
  return (
    <>
      <PageHeading
        title="Display screens"
        description="TVs and monitors that show who’s being called. Open a display link on any browser and press F11."
        action={
          <div className="row">
            <SampleBadge />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setEditing('')}
            >
              <Plus />
              Add display
            </button>
          </div>
        }
      />
      <div className="grid-2">
        {screens.map((s) => {
          const href = displayHref(
            org.id,
            s.layout,
            org.name,
            org.businessCategory,
          );
          return (
            <section className="card" key={s.name}>
              <header className="card-header">
                <div>
                  <h2>{s.name}</h2>
                  <p>
                    {queue.org.branch} · {s.scope}
                  </p>
                </div>
                {s.online ? (
                  <span className="badge badge-success">
                    <Wifi aria-hidden="true" />
                    Online
                  </span>
                ) : (
                  <span className="badge badge-neutral">
                    <WifiOff aria-hidden="true" />
                    Offline
                  </span>
                )}
              </header>
              <div className="card-body stack-small">
                <div className="display-preview">
                  <iframe
                    src={href}
                    title={`${s.name} preview`}
                    tabIndex={-1}
                  />
                </div>
                <div className="row xsmall muted" style={{ flexWrap: 'wrap' }}>
                  <LayoutTemplate aria-hidden="true" />
                  {s.label}
                  <QrIcon aria-hidden="true" />
                  QR shown
                  <span>{s.status}</span>
                </div>
              </div>
              <footer className="card-footer row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      new URL(href, window.location.origin).toString(),
                    );
                    toast('Display link copied');
                  }}
                >
                  <Link2 />
                  Copy link
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setEditing(s.name)}
                >
                  <Pencil />
                  Edit
                </button>
                <a
                  className="btn btn-sm btn-primary"
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Maximize />
                  Open fullscreen
                </a>
              </footer>
            </section>
          );
        })}
      </div>
      {editing !== null && (
        <Dialog
          drawer
          title={editing ? 'Edit display' : 'Add display'}
          onClose={() => setEditing(null)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              setEditing(null);
              toast('Display saved. Open screens update within a few seconds.');
            }}
          >
            <div className="field">
              <label htmlFor="d-name">Display name</label>
              <input
                className="input"
                id="d-name"
                defaultValue={editing || 'Reception TV'}
                required
              />
            </div>
            <fieldset
              className="field"
              style={{ border: 0, padding: 0, margin: 0 }}
            >
              <legend className="strong small">Queues shown</legend>
              <label className="check">
                <input type="checkbox" defaultChecked />
                Morning session
              </label>
              <label className="check">
                <input type="checkbox" />
                Evening session
              </label>
            </fieldset>
            <div className="field">
              <label htmlFor="d-layout">Layout</label>
              <select className="input" id="d-layout">
                <option>
                  Single {terms.provider.toLowerCase()}: one big token
                </option>
                <option>
                  All {terms.providers.toLowerCase()}: grid of{' '}
                  {queue.org.room.toLowerCase()}s
                </option>
              </select>
            </div>
            <div className="stack-small">
              <Switch label="Show QR code to join the queue" defaultChecked />
              <Switch label="Voice announcement when a token is called" />
            </div>
            <div className="field">
              <label htmlFor="d-ticker">Announcement text</label>
              <textarea
                className="input"
                id="d-ticker"
                rows={3}
                defaultValue="Please keep your phone on silent. Masks are available at reception."
              />
              <p className="field-hint">
                Scrolls along the bottom. Leave empty to hide.
              </p>
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button className="btn btn-primary">Save</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

const historyTypes = [
  'Confirmation',
  '5 ahead',
  '3 ahead',
  'You’re next',
  'Token called',
  'Queue paused',
];
const historyStatuses: NotificationStatus[] = [
  'read',
  'delivered',
  'delivered',
  'sent',
  'failed',
  'read',
  'processing',
  'pending',
  'delivered',
  'failed',
];

export function NotificationsScreen() {
  const { queue, terms, base } = useTenantQueue();
  const { membership } = useWorkspace();
  const tab = useSearchParams().get('tab') ?? 'setup';
  const toast = useToast();
  const name = membership.organization.name;
  const msgs = messages(
    queue,
    terms.customers.toLowerCase(),
    terms.provider.toLowerCase(),
  );
  const [preview, setPreview] = useState<number>();
  const [row, setRow] = useState<{
    t: Token;
    type: string;
    status: NotificationStatus;
  }>();
  const tabs = [
    ['setup', 'WhatsApp setup'],
    ['rules', 'Rules'],
    ['templates', 'Message previews'],
    ['history', 'History'],
  ].map(([key, label]) => ({
    key: key ?? '',
    label: label ?? '',
    href: `${base}/notifications?tab=${key}`,
  }));
  const rows = queue.tokens.slice(4, 18).map((t, i) => ({
    t,
    type: historyTypes[i % 6] ?? '',
    status: historyStatuses[i % 10] ?? 'sent',
  }));

  return (
    <>
      <PageHeading
        title="Notifications"
        description={`WhatsApp updates sent to ${terms.customers.toLowerCase()} as the queue moves.`}
        action={
          <div className="row">
            <SampleBadge />
            <Switch label="Notifications on" defaultChecked />
          </div>
        }
      />
      <LinkTabs label="Notifications" tabs={tabs} active={tab} />
      {tab === 'setup' && (
        <>
          <div className="grid-4">
            <Kpi
              label="Connection"
              value={
                <span className="badge badge-success">
                  <CircleCheck aria-hidden="true" />
                  Connected
                </span>
              }
              note="Since 2 Nov 2026"
            />
            <Kpi
              label="Messages this month"
              value="1,284"
              note="of 2,000 included"
            />
            <Kpi
              label="Delivery rate"
              value="97.6%"
              note="Last 7 days, measured"
            />
            <Kpi
              label="Last successful message"
              value="2 min ago"
              note={`${queue.org.prefix}-021 · 5 ahead`}
            />
          </div>
          <div className="grid-2">
            <section className="card">
              <header className="card-header">
                <h2>Sender</h2>
                <button type="button" className="btn btn-sm">
                  <Settings2 />
                  Configure
                </button>
              </header>
              <div className="card-body stack">
                <dl className="grid-2 review-list">
                  <div>
                    <dt>Business number</dt>
                    <dd>{queue.org.phone}</dd>
                  </div>
                  <div>
                    <dt>Display name</dt>
                    <dd>{name}</dd>
                  </div>
                  <div>
                    <dt>Sender status</dt>
                    <dd>
                      <span className="badge badge-success">
                        <CircleCheck aria-hidden="true" />
                        Verified
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Access token</dt>
                    <dd className="mono">••••••••3f9a</dd>
                  </div>
                </dl>
                <form
                  className="row"
                  style={{ alignItems: 'end' }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    toast(
                      'Test message sent. Check the phone in a few seconds.',
                    );
                  }}
                >
                  <div className="field grow">
                    <label htmlFor="wa-test">Send a test to</label>
                    <div className="input-group">
                      <span className="addon">+91</span>
                      <input
                        className="input"
                        id="wa-test"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9 ]{10,11}"
                        required
                        placeholder="98765 43210"
                      />
                    </div>
                  </div>
                  <button className="btn">
                    <Send />
                    Send test
                  </button>
                </form>
              </div>
            </section>
            <section className="card">
              <header className="card-header">
                <h2>Message templates</h2>
                <Link
                  className="btn btn-sm btn-ghost"
                  href={`${base}/notifications?tab=templates`}
                >
                  Preview
                </Link>
              </header>
              <div className="table-scroll">
                <table className="data-table">
                  <tbody>
                    {[
                      'token_confirmation',
                      'turn_approaching',
                      'you_are_next',
                      'token_called',
                      'queue_delayed',
                      'queue_paused',
                    ].map((t, i) => (
                      <tr key={t}>
                        <td className="mono">{t}</td>
                        <td>
                          {i < 5 ? (
                            <span className="badge badge-success">
                              <CircleCheck aria-hidden="true" />
                              Approved
                            </span>
                          ) : (
                            <span className="badge badge-warning">
                              <Hourglass aria-hidden="true" />
                              Pending review
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="card span-all">
              <div className="card-body">
                <div className="alert alert-danger">
                  <TriangleAlert aria-hidden="true" />
                  <div>
                    <strong>2 messages failed today</strong>
                    <p>
                      The numbers aren’t on WhatsApp. Those{' '}
                      {terms.customers.toLowerCase()} can still track with their
                      link.{' '}
                      <Link
                        className="text-link"
                        href={`${base}/notifications?tab=history`}
                      >
                        View history
                      </Link>
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
      {tab === 'rules' && (
        <section className="card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">On</th>
                  <th scope="col">Update</th>
                  <th scope="col" className="hide-sm">
                    Trigger
                  </th>
                  <th scope="col" className="hide-lg">
                    Template
                  </th>
                  <th scope="col">
                    <span className="sr-only">Preview</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {notificationRules.map(([rule, trigger, template, on], i) => (
                  <tr key={rule}>
                    <td>
                      <Switch label={rule} hideLabel defaultChecked={on} />
                    </td>
                    <td className="strong">{rule}</td>
                    <td className="hide-sm">
                      {trigger
                        .replace('customers', terms.customers.toLowerCase())
                        .replace('customer', terms.customer.toLowerCase())}
                    </td>
                    <td className="hide-lg mono xsmall">{template}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() =>
                          setPreview([0, 1, 1, 1, 2, 3, 5, 5, 4, 4, 0, 0][i])
                        }
                      >
                        <Eye />
                        Preview
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="card-footer">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => toast('Rules saved.')}
            >
              Save rules
            </button>
          </footer>
        </section>
      )}
      {tab === 'templates' && (
        <>
          <p className="small muted">
            Transactional updates only. No promotions are sent from QMS.
          </p>
          <div className="grid-3">
            {msgs.map((m) => (
              <WhatsAppPreview
                key={m.title}
                name={name}
                brand={queue.org.brand}
                {...m}
              />
            ))}
          </div>
        </>
      )}
      {tab === 'history' && (
        <section className="card">
          <div className="table-toolbar">
            <div className="toolbar grow">
              <div className="search grow">
                <Search aria-hidden="true" />
                <input
                  className="input"
                  type="search"
                  placeholder="Token or phone"
                  aria-label="Search"
                />
              </div>
              <select className="input" aria-label="Type" defaultValue="">
                <option value="">All types</option>
                {historyTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <select className="input" aria-label="Status" defaultValue="">
                <option value="">All statuses</option>
                {Object.values(notificationStatus).map(([label]) => (
                  <option key={label}>{label}</option>
                ))}
              </select>
              <input
                className="input"
                type="date"
                defaultValue="2026-12-06"
                aria-label="Date"
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Recipient</th>
                  <th scope="col">Token</th>
                  <th scope="col" className="hide-sm">
                    Type
                  </th>
                  <th scope="col" className="hide-lg">
                    Triggered
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col" className="hide-lg">
                    Failure reason
                  </th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.t.no}
                    className="clickable"
                    onClick={() => setRow(r)}
                  >
                    <td className="num">{r.t.phone}</td>
                    <td className="strong num">{r.t.no}</td>
                    <td className="hide-sm">{r.type}</td>
                    <td className="num hide-lg">{r.t.created}</td>
                    <td>
                      <NotificationBadge status={r.status} />
                    </td>
                    <td className="hide-lg muted">
                      {r.status === 'failed' ? 'Number not on WhatsApp' : '—'}
                    </td>
                    <td>
                      {r.status === 'failed' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            toast('Retry queued.');
                          }}
                        >
                          <RotateCw />
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="table-footer">
            <span>Showing 1–{rows.length} of 1,284</span>
            <div className="row">
              <button type="button" className="btn btn-sm" disabled>
                Previous
              </button>
              <button type="button" className="btn btn-sm">
                Next
              </button>
            </div>
          </footer>
        </section>
      )}
      {preview !== undefined && msgs[preview] && (
        <Dialog
          drawer
          title={`${msgs[preview].title} preview`}
          onClose={() => setPreview(undefined)}
        >
          <div className="stack">
            <WhatsAppPreview
              name={name}
              brand={queue.org.brand}
              {...msgs[preview]}
            />
            <p className="small muted">
              Variables like name, token and wait are filled in from the token.
            </p>
          </div>
        </Dialog>
      )}
      {row && (
        <Dialog
          drawer
          title={`${row.type} · ${row.t.no}`}
          onClose={() => setRow(undefined)}
        >
          <div className="stack">
            <div className="row">
              <NotificationBadge status={row.status} />
              <span className="small muted">WhatsApp · {row.t.phone}</span>
            </div>
            {row.status === 'failed' && (
              <div className="alert alert-danger">
                <TriangleAlert aria-hidden="true" />
                <div>
                  <strong>Number not on WhatsApp</strong>
                  <p>
                    Provider error 131026. Retrying won’t help unless the number
                    changes.
                  </p>
                </div>
              </div>
            )}
            <Timeline
              items={[
                { icon: Hourglass, label: 'Queued', time: row.t.created },
                { icon: Send, label: 'Sent', time: row.t.created },
                ...(['delivered', 'read'].includes(row.status)
                  ? [
                      {
                        icon: CircleCheck,
                        label: 'Delivered',
                        time: row.t.created,
                      },
                    ]
                  : []),
                ...(row.status === 'read'
                  ? [{ icon: Eye, label: 'Read', time: row.t.created }]
                  : []),
              ]}
            />
            {msgs[0] && (
              <WhatsAppPreview
                name={name}
                brand={queue.org.brand}
                {...msgs[0]}
                title={row.type}
              />
            )}
            <p className="xsmall muted">
              Message payloads are kept for 30 days. Access tokens are never
              shown.
            </p>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function AnalyticsScreen() {
  const { queue, terms } = useTenantQueue();
  const toast = useToast();
  const weeks = ['2 Nov', '9 Nov', '16 Nov', '23 Nov', '30 Nov'];
  const shares = [58, 27, 15, 9];
  return (
    <>
      <PageHeading
        title="Analytics"
        description={`${queue.org.branch} · Last 14 days`}
        action={
          <div className="row">
            <SampleBadge />
            <button
              type="button"
              className="btn"
              onClick={() =>
                toast('Report export starts when analytics is live.')
              }
            >
              <Download />
              Export report
            </button>
          </div>
        }
      />
      <section className="card card-body toolbar">
        <select
          className="input"
          aria-label="Date range"
          defaultValue="Last 14 days"
        >
          <option>Last 7 days</option>
          <option>Last 14 days</option>
          <option>Last 30 days</option>
        </select>
        <select className="input" aria-label={terms.service} defaultValue="">
          <option value="">All {terms.services.toLowerCase()}</option>
          {queue.org.services.map((s) => (
            <option key={s.name}>{s.name}</option>
          ))}
        </select>
        <select className="input" aria-label={terms.provider} defaultValue="">
          <option value="">All {terms.providers.toLowerCase()}</option>
          {queue.providers.map((p) => (
            <option key={p.id}>{p.name}</option>
          ))}
        </select>
        <span className="xsmall muted row" style={{ marginLeft: 'auto' }}>
          <Info aria-hidden="true" />
          Values marked <span className="est">Est.</span> are estimates; all
          others are measured.
        </span>
      </section>
      <div className="grid-6">
        <Kpi
          label="Total tokens"
          value="575"
          note="+8% vs previous 14 days"
          icon={Ticket}
        />
        <Kpi
          label={`${terms.customers} served`}
          value="521"
          note="90.6% of tokens"
          icon={CircleCheck}
        />
        <Kpi
          label="Average wait"
          value="19 min"
          note="Called minus created"
          icon={Timer}
        />
        <Kpi
          label="Average service"
          value="10 min"
          note="Completed minus started"
          icon={Activity}
        />
        <Kpi
          label="Cancellation rate"
          value="4.2%"
          note="24 tokens"
          icon={CircleX}
        />
        <Kpi label="No-show rate" value="3.1%" note="18 tokens" icon={UserX} />
      </div>
      <div className="grid-2">
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Daily volume</h2>
              <p>Tokens per day</p>
            </div>
          </header>
          <div className="card-body">
            <LineChart
              series={[{ name: 'Tokens', values: dailyTokens }]}
              labels={days14}
              label="Daily tokens"
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Online vs walk-in</h2>
              <p>Tokens per day by how they were booked</p>
            </div>
          </header>
          <div className="card-body">
            <LineChart
              series={[
                {
                  name: 'Online and QR',
                  values: dailyTokens.map((v) => Math.round(v * 0.62)),
                },
                {
                  name: 'Walk-in',
                  values: dailyTokens.map((v) => Math.round(v * 0.38)),
                },
              ]}
              labels={days14}
              label="Online versus walk-in"
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Peak hours</h2>
              <p>Average tokens per hour</p>
            </div>
          </header>
          <div className="card-body">
            <BarChart
              values={peakHours}
              labels={hours}
              highlight={2}
              label="Peak hours"
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Weekly volume</h2>
              <p>Tokens per week</p>
            </div>
          </header>
          <div className="card-body">
            <BarChart
              values={[262, 281, 270, 288, 287]}
              labels={weeks}
              highlight={4}
              label="Weekly tokens"
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <div>
              <h2>By {terms.service.toLowerCase()}</h2>
              <p>Share of tokens</p>
            </div>
          </header>
          <div className="card-body stack-small">
            {queue.org.services.map((s, i) => (
              <div key={s.name}>
                <div className="row between small">
                  <span>{s.name}</span>
                  <span className="num muted">{shares[i]}%</span>
                </div>
                <div className="progress">
                  <span style={{ width: `${shares[i]}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>{terms.provider} performance</h2>
          </header>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{terms.provider}</th>
                  <th scope="col">Served</th>
                  <th scope="col">Avg service</th>
                  <th scope="col">Avg wait</th>
                  <th scope="col">No-show</th>
                </tr>
              </thead>
              <tbody>
                {queue.providers.map((p, i) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="num">{[214, 168, 139][i]}</td>
                    <td className="num">{[9, 18, 8][i]} min</td>
                    <td className="num">{[17, 24, 15][i]} min</td>
                    <td className="num">{[3, 2, 4][i]}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card span-all">
          <header className="card-header">
            <div>
              <h2>Notification delivery</h2>
              <p>WhatsApp messages, last 14 days</p>
            </div>
            <span className="badge badge-success num">97.6% delivered</span>
          </header>
          <div className="card-body grid-4">
            <Kpi label="Sent" value="1,412" />
            <Kpi label="Delivered" value="1,378" />
            <Kpi label="Read" value="1,104" />
            <Kpi
              label="Failed"
              value="34"
              note="Mostly numbers not on WhatsApp"
            />
          </div>
        </section>
      </div>
    </>
  );
}
