'use client';

import {
  Building2,
  ChartColumn,
  CircleCheck,
  CircleX,
  Clock,
  Database,
  Download,
  Eye,
  KeyRound,
  Layers,
  ListChecks,
  Lock,
  MessageCircle,
  RefreshCw,
  Search,
  Server,
  ShieldX,
  Ticket,
  TriangleAlert,
  Tv,
  UserCheck,
  Users,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Dialog } from '@/components/dialog';
import {
  BarChart,
  Kpi,
  LineChart,
  SampleBadge,
  Timeline,
} from '@/components/kit';
import { Avatar, PageHeading } from '@/components/ui';
import { categoryLabels } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import {
  auditEntries,
  categoryTerms,
  dailyTokens,
  days14,
  platformOrgs,
} from '@/features/sample/data';

const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <section className="card">
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {head.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const active = (
  <span className="badge badge-success">
    <CircleCheck aria-hidden="true" />
    Active
  </span>
);
const heading = (title: string, description: string, action?: ReactNode) => (
  <PageHeading
    title={title}
    description={description}
    action={
      <div className="row">
        <SampleBadge />
        {action}
      </div>
    }
  />
);

function Users_() {
  const rows: [string, string, ReactNode, ReactNode, string][] = [
    [
      'Platform Admin',
      '—',
      <span key="r" className="badge badge-primary">
        Super admin
      </span>,
      active,
      'Now',
    ],
    ['Kabir Mehta', 'Meridian Diagnostics', 'User', active, 'Today'],
    [
      'Kiran Deshpande',
      'City Care Clinic, Urban Style Salon',
      'User',
      active,
      'Today',
    ],
    ['Rekha Pawar', 'City Care Clinic', 'User', active, '5 min ago'],
    [
      'Vikram Joshi',
      'Junction Auto',
      'User',
      <span key="d" className="badge badge-danger">
        <UserX aria-hidden="true" />
        Disabled
      </span>,
      '24 Nov',
    ],
  ];
  return (
    <>
      {heading(
        'Platform users',
        'Everyone who can sign in to QMS. Users can belong to several organizations.',
      )}
      <Table
        head={[
          'User',
          'Organizations',
          'Platform role',
          'Status',
          'Last active',
        ]}
        rows={rows.map(([name, ...rest]) => [
          <div className="row" key="n">
            <Avatar name={name} round />
            <strong>{name}</strong>
          </div>,
          ...rest,
        ])}
      />
    </>
  );
}

function Categories() {
  return (
    <>
      <PageHeading
        title="Business categories"
        description="Default labels applied when an organization is onboarded."
      />
      <Table
        head={['Category', 'Customer', 'Provider', 'Service']}
        rows={Object.entries(categoryTerms).map(([key, terms]) => [
          <strong key="c">
            {categoryLabels[key as keyof typeof categoryLabels]}
          </strong>,
          ...terms,
        ])}
      />
    </>
  );
}

function Usage() {
  return (
    <>
      {heading('Usage', 'Tokens and messages per organization this month.')}
      <Table
        head={[
          'Organization',
          'Tokens',
          'WhatsApp sent',
          'Failed',
          'Active branches',
        ]}
        rows={platformOrgs.map((o, i) => [
          <strong key="n">{o[0]}</strong>,
          <span key="t" className="num">
            {(3200 - i * 290).toLocaleString('en-IN')}
          </span>,
          <span key="w" className="num">
            {(2100 - i * 190).toLocaleString('en-IN')}
          </span>,
          <span key="f" className="num">
            {18 + i * 3}
          </span>,
          o[3],
        ])}
      />
    </>
  );
}

function Notifications() {
  return (
    <>
      {heading('Notifications', 'WhatsApp delivery across the platform.')}
      <div className="grid-3">
        <Kpi label="Messages today" value="1,906" />
        <Kpi label="Delivered" value="97.6%" />
        <Kpi label="Failed" value="46" note="Mostly numbers not on WhatsApp" />
      </div>
      <Table
        head={[
          'Organization',
          'Sender',
          'Templates',
          'Delivery rate (7 days)',
          'Last error',
        ]}
        rows={platformOrgs.map((o, i) => [
          <strong key="n">{o[0]}</strong>,
          i === 3 ? (
            <span key="s" className="badge badge-neutral">
              Not set up
            </span>
          ) : (
            <span key="s" className="badge badge-success">
              <CircleCheck aria-hidden="true" />
              Verified
            </span>
          ),
          i === 4 ? (
            <span key="t" className="badge badge-warning">
              1 rejected
            </span>
          ) : (
            '6 approved'
          ),
          i === 3 ? '—' : `${(99 - i * 0.7).toFixed(1)}%`,
          i === 4 ? 'Template queue_paused rejected' : '—',
        ])}
      />
    </>
  );
}

const resultBadge = (result: string) =>
  result === 'success' ? (
    <span className="badge badge-success">
      <CircleCheck aria-hidden="true" />
      Success
    </span>
  ) : result === 'denied' ? (
    <span className="badge badge-warning">
      <ShieldX aria-hidden="true" />
      Denied
    </span>
  ) : (
    <span className="badge badge-danger">
      <CircleX aria-hidden="true" />
      Failed
    </span>
  );

function Audit() {
  const toast = useToast();
  const [open, setOpen] = useState<(typeof auditEntries)[number]>();
  return (
    <>
      {heading(
        'Audit logs',
        'Administrative actions across the platform. Passwords, tokens and customer details are never recorded.',
        <button
          type="button"
          className="btn"
          onClick={() => toast('Export is available when the audit API ships.')}
        >
          <Download />
          Export
        </button>,
      )}
      <section className="card">
        <div className="table-toolbar">
          <div className="toolbar grow">
            <div className="search grow">
              <Search aria-hidden="true" />
              <input
                className="input"
                type="search"
                placeholder="Search actor, action or entity"
                aria-label="Search"
              />
            </div>
            <select className="input" aria-label="Organization" defaultValue="">
              <option value="">All organizations</option>
              {platformOrgs.map((o) => (
                <option key={o[0]}>{o[0]}</option>
              ))}
            </select>
            <select className="input" aria-label="Result" defaultValue="">
              <option value="">All results</option>
              <option>Success</option>
              <option>Denied</option>
              <option>Failed</option>
            </select>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Actor</th>
                <th scope="col" className="hide-sm">
                  Organization
                </th>
                <th scope="col">Action</th>
                <th scope="col" className="hide-lg">
                  Entity
                </th>
                <th scope="col" className="hide-lg">
                  Time
                </th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {auditEntries.map((a) => (
                <tr
                  key={a[2] + a[4]}
                  className="clickable"
                  onClick={() => setOpen(a)}
                >
                  <td>{a[0]}</td>
                  <td className="hide-sm">{a[1]}</td>
                  <td className="mono xsmall">{a[2]}</td>
                  <td className="hide-lg">{a[3]}</td>
                  <td className="hide-lg num muted">{a[4]}</td>
                  <td>{resultBadge(a[5])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <footer className="table-footer">
          <span>Showing 1–{auditEntries.length} of 1,208</span>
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
      {open && (
        <Dialog
          drawer
          title={open[2]}
          description={open[4]}
          onClose={() => setOpen(undefined)}
        >
          <div className="stack">
            <dl className="grid-2 review-list">
              {[
                ['Actor', open[0]],
                ['Organization', open[1]],
                ['Entity', open[3]],
                ['Entity ID', '8f2c…e41a'],
                ['IP address', '103.21.•••.••'],
                ['Request ID', 'req_7Hk2Qm'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className={k?.includes('ID') ? 'mono' : undefined}>
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="row">
              <span className="small muted">Result</span>
              {resultBadge(open[5])}
            </div>
            <section>
              <h3>Metadata</h3>
              <pre
                className="mono xsmall"
                style={{
                  background: 'var(--muted)',
                  padding: 12,
                  borderRadius: 'var(--radius)',
                  overflow: 'auto',
                  margin: 0,
                }}
              >
                {JSON.stringify(
                  open[5] === 'denied'
                    ? { reason: 'LAST_ACTIVE_OWNER', targetRole: 'OWNER' }
                    : {
                        changed: ['status'],
                        from: 'ACTIVE',
                        to: open[2].includes('deactivate')
                          ? 'INACTIVE'
                          : 'ACTIVE',
                      },
                  null,
                  2,
                )}
              </pre>
            </section>
          </div>
        </Dialog>
      )}
    </>
  );
}

function Health() {
  const toast = useToast();
  const checks: [string, LucideIcon, boolean, string][] = [
    ['API', Server, true, 'Responding in 42 ms'],
    ['PostgreSQL', Database, true, 'Primary healthy · 18 connections'],
    ['Redis', Layers, true, 'Memory 23% · no evictions'],
    ['Background jobs', ListChecks, false, '312 queued · oldest 48 s'],
    ['WhatsApp integration', MessageCircle, true, 'Last message 2 min ago'],
    ['Display connections', Tv, true, '41 screens online'],
  ];
  return (
    <>
      {heading(
        'System health',
        'Checked automatically every 30 seconds.',
        <>
          <span className="small muted row">
            <Clock aria-hidden="true" />
            Last checked 10:42:18
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => toast('Checks re-run. All services responding.')}
          >
            <RefreshCw />
            Check now
          </button>
        </>,
      )}
      <div className="grid-3">
        {checks.map(([name, Icon, ok, detail]) => (
          <section
            className="card card-body row"
            key={name}
            style={{ gap: 12 }}
          >
            <span className={`badge ${ok ? 'badge-success' : 'badge-warning'}`}>
              <Icon aria-hidden="true" />
            </span>
            <div className="grow">
              <strong>{name}</strong>
              <div className="small muted">{detail}</div>
            </div>
            {ok ? (
              <span className="badge badge-success">
                <CircleCheck aria-hidden="true" />
                Operational
              </span>
            ) : (
              <span className="badge badge-warning">
                <TriangleAlert aria-hidden="true" />
                Slow
              </span>
            )}
          </section>
        ))}
      </div>
      <p className="xsmall muted row">
        <Lock aria-hidden="true" />
        Connection strings, credentials and payloads are never shown on this
        page.
      </p>
    </>
  );
}

function Settings() {
  const toast = useToast();
  const select = (
    label: string,
    options: string[],
    hint?: string,
    value?: string,
  ) => (
    <div className="field">
      <label htmlFor={label}>{label}</label>
      <select className="input" id={label} defaultValue={value}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
  return (
    <>
      {heading(
        'Platform settings',
        'Defaults that apply across every organization.',
      )}
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          toast('Platform settings save when the settings API ships.');
        }}
      >
        <div className="card-body form-grid">
          <div className="field">
            <label htmlFor="ps-name">Product name</label>
            <input className="input" id="ps-name" defaultValue="QMS" />
            <p className="field-hint">
              Shown in emails and the sidebar. Change when the brand is final.
            </p>
          </div>
          <div className="field">
            <label htmlFor="ps-email">Support email</label>
            <input
              className="input"
              id="ps-email"
              type="email"
              defaultValue="support@qms.example"
            />
          </div>
          {select('Default timezone', ['Asia/Kolkata', 'UTC'])}
          {select(
            'Setup link lifetime',
            ['24 hours', '72 hours', '7 days'],
            undefined,
            '72 hours',
          )}
          {select(
            'Staff session length',
            ['8 hours', '30 days'],
            undefined,
            '30 days',
          )}
          {select(
            'Customer data retention',
            ['30 days', '90 days'],
            'Names and numbers are deleted after this.',
          )}
        </div>
        <footer className="card-footer">
          <button className="btn btn-primary">Save</button>
        </footer>
      </form>
    </>
  );
}

export const adminSections = {
  users: [Users_, 'Platform users'],
  categories: [Categories, 'Business categories'],
  usage: [Usage, 'Usage'],
  notifications: [Notifications, 'Notifications'],
  audit: [Audit, 'Audit logs'],
  health: [Health, 'System health'],
  settings: [Settings, 'Platform settings'],
} as const;

export function PlatformInsights() {
  const activity = [
    {
      icon: Building2,
      label: 'City Care Clinic onboarded',
      detail: 'Platform Admin · 5 Dec, 16:20',
    },
    {
      icon: KeyRound,
      label: 'Setup link reissued for Meridian Diagnostics owner',
      detail: 'Platform Admin · 4 Dec, 11:02',
    },
    {
      icon: CircleX,
      label: 'Junction Auto deactivated',
      detail: 'Platform Admin · 24 Nov, 09:15',
    },
    {
      icon: TriangleAlert,
      label: 'WhatsApp template rejected for Juniper Kitchen',
      detail: 'System · 20 Nov, 18:44',
    },
  ];
  return (
    <>
      <div className="row between">
        <h2>Platform activity</h2>
        <SampleBadge />
      </div>
      <div className="grid-3">
        <Kpi
          label="Platform users"
          value="61"
          note="Staff across all organizations"
          icon={Users}
        />
        <Kpi label="Tokens today" value="1,204" icon={Ticket} />
        <Kpi
          label="Token volume this month"
          value="28,940"
          note="+12% vs November"
          icon={ChartColumn}
        />
        <Kpi
          label="WhatsApp messages sent"
          value="19,312"
          note="This month"
          icon={MessageCircle}
        />
        <Kpi
          label="Notification failure rate"
          value="2.4%"
          note="Last 7 days"
          icon={TriangleAlert}
        />
        <Kpi label="Displays online" value="41" icon={Tv} />
      </div>
      <div className="grid-2">
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Organization growth</h2>
              <p>Total organizations, end of month</p>
            </div>
          </header>
          <div className="card-body">
            <LineChart
              series={[
                { name: 'Organizations', values: [1, 2, 3, 4, 6, 7, 10] },
              ]}
              labels={months}
              label="Organization growth"
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Monthly token volume</h2>
              <p>All organizations</p>
            </div>
          </header>
          <div className="card-body">
            <BarChart
              values={[2100, 4800, 9200, 14100, 19800, 25800, 28940]}
              labels={months}
              highlight={6}
              label="Monthly tokens"
            />
          </div>
        </section>
        <section className="card span-all">
          <header className="card-header">
            <h2>Recent platform activity</h2>
          </header>
          <div className="card-body">
            <Timeline items={activity} />
          </div>
        </section>
      </div>
    </>
  );
}

export function OrganizationUsage({
  name,
  created,
}: {
  name: string;
  created: string;
}) {
  return (
    <>
      <div className="row between">
        <h2>Usage and audit history</h2>
        <SampleBadge />
      </div>
      <div className="grid-4">
        <Kpi label="Tokens this month" value="1,846" />
        <Kpi label="WhatsApp sent" value="1,284" note="97.6% delivered" />
        <Kpi label="Failed messages" value="31" />
        <Kpi label="Displays online" value="2" />
      </div>
      <div className="grid-2">
        <section className="card">
          <header className="card-header">
            <h2>Token activity</h2>
          </header>
          <div className="card-body">
            <BarChart
              values={dailyTokens}
              labels={days14}
              highlight={12}
              label="Daily tokens"
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>Audit history</h2>
          </header>
          <div className="card-body">
            <Timeline
              items={[
                {
                  icon: Building2,
                  label: `${name} created`,
                  detail: 'Platform Admin',
                  time: created,
                },
                {
                  icon: KeyRound,
                  label: 'Owner setup link issued',
                  detail: 'Platform Admin',
                  time: created,
                },
                {
                  icon: UserCheck,
                  label: 'Owner completed setup',
                  detail: 'Owner',
                  time: created,
                },
                {
                  icon: Eye,
                  label: 'Organization details viewed',
                  detail: 'Platform Admin',
                  time: 'Today',
                },
              ]}
            />
          </div>
        </section>
      </div>
    </>
  );
}
