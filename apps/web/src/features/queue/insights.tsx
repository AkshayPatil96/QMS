'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AnalyticsReport } from '@qms/types';
import {
  Activity,
  ChartColumn,
  CircleCheck,
  CircleX,
  Download,
  Ticket,
  Timer,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { BarChart, Kpi, LineChart } from '@/components/kit';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { useBranch, useBranchQueues } from '@/features/auth/branch-scope';
import { useWorkspace } from '@/features/auth/workspace';
import { api } from '@/lib/api';
import { canManage, count } from '@/lib/presentation';
import Link from 'next/link';

const ranges = [
  [1, 'Today'],
  [7, 'Last 7 days'],
  [14, 'Last 14 days'],
  [30, 'Last 30 days'],
  [90, 'Last 90 days'],
] as const;

const percent = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 1000) / 10}%` : '–';
const duration = (value: number | null) =>
  value === null ? '–' : `${value < 10 ? value : Math.round(value)} min`;
// Session days are calendar dates, so format them in UTC to keep the day.
const shortDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
const hourLabel = (hour: number) =>
  `${hour % 12 || 12}${hour < 12 ? 'am' : 'pm'}`;

function compared(now: number, before: number, days: number) {
  const period = days === 1 ? 'yesterday' : `previous ${days} days`;
  if (!before) return now ? `None in the ${period}` : `Same as ${period}`;
  const change = Math.round(((now - before) / before) * 100);
  return `${change > 0 ? '+' : ''}${change}% vs ${period}`;
}

function downloadCsv(report: AnalyticsReport) {
  const rows = [
    ['Date', 'Tokens', 'Walk-in', 'Online', 'Served', 'Cancelled', 'No-show'],
    ...report.daily.map((day) => [
      day.date,
      day.tokens,
      day.walkIn,
      day.online,
      day.served,
      day.cancelled,
      day.noShow,
    ]),
  ];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([rows.map((row) => row.join(',')).join('\n')], {
      type: 'text/csv',
    }),
  );
  link.download = `analytics-${report.from}-to-${report.to}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function AnalyticsScreen() {
  const { membership } = useWorkspace();
  if (!canManage(membership.role))
    return (
      <section className="card">
        <EmptyState
          title="Analytics are restricted"
          description="An owner or administrator can view analytics."
          action={
            <Link
              className="btn"
              href={`/dashboard/${membership.organization.id}`}
            >
              Back to overview
            </Link>
          }
        />
      </section>
    );
  return <AnalyticsReportScreen />;
}

function AnalyticsReportScreen() {
  const { membership, terms } = useWorkspace();
  const organizationId = membership.organization.id;
  const { branch, branches } = useBranch();
  const [days, setDays] = useState(14);
  const [serviceId, setServiceId] = useState('');
  const [providerId, setProviderId] = useState('');
  const queues = useBranchQueues(organizationId);
  const services = [
    ...new Map(
      (queues.data ?? []).map(({ service }) => [service.id, service]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));

  const params = new URLSearchParams({ days: String(days) });
  if (branch) params.set('branchId', branch.id);
  if (serviceId) params.set('serviceId', serviceId);
  if (providerId) params.set('providerId', providerId);
  const report = useQuery({
    queryKey: ['analytics', organizationId, params.toString()],
    queryFn: ({ signal }) =>
      api<AnalyticsReport>(
        `/organizations/${organizationId}/analytics?${params}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
  const data = report.data;
  const range = ranges.find(([value]) => value === days)?.[1];

  return (
    <>
      <PageHeading
        title="Analytics"
        description={`${
          branch?.name ??
          (membership.allBranches
            ? 'All branches'
            : branches.map(({ name }) => name).join(', '))
        } · ${range}`}
        action={
          <button
            type="button"
            className="btn"
            disabled={!data?.summary.tokens}
            onClick={() => data && downloadCsv(data)}
          >
            <Download />
            Export CSV
          </button>
        }
      />
      <section className="card card-body toolbar">
        <select
          className="input"
          aria-label="Date range"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        >
          {ranges.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label={terms.service}
          value={serviceId}
          onChange={(event) => setServiceId(event.target.value)}
        >
          <option value="">All {terms.services.toLowerCase()}</option>
          {services.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label={terms.provider}
          value={providerId}
          onChange={(event) => setProviderId(event.target.value)}
        >
          <option value="">All {terms.providers.toLowerCase()}</option>
          {(data?.providerOptions ?? []).map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {data && (
          <span className="xsmall muted" style={{ marginLeft: 'auto' }}>
            {data.days === 1
              ? shortDate(data.to)
              : `${shortDate(data.from)} – ${shortDate(data.to)}`}
          </span>
        )}
      </section>
      {report.isPending ? (
        <LoadingState label="Loading analytics…" />
      ) : report.isError ? (
        <ErrorState error={report.error} retry={() => void report.refetch()} />
      ) : !data?.summary.tokens ? (
        <EmptyState
          icon={ChartColumn}
          title="No tokens in this period"
          description="Numbers appear here once tokens are issued. Try a longer date range or clear the filters."
        />
      ) : (
        <Report report={data} terms={terms} />
      )}
    </>
  );
}

function Report({
  report,
  terms,
}: {
  report: AnalyticsReport;
  terms: ReturnType<typeof useWorkspace>['terms'];
}) {
  const { summary, previous, days } = report;
  const labels = report.daily.map(({ date }) => shortDate(date));
  // A fixed working-day axis keeps one busy hour from filling the chart.
  const first = Math.min(8, report.hourly[0]?.hour ?? 8);
  const last = Math.max(20, report.hourly.at(-1)?.hour ?? 20);
  const hours = Array.from({ length: last - first + 1 }, (_, index) => {
    const hour = first + index;
    return {
      hour,
      tokens: report.hourly.find((item) => item.hour === hour)?.tokens ?? 0,
    };
  });
  const busiest = hours.reduce(
    (best, item, index) =>
      item.tokens > (hours[best]?.tokens ?? 0) ? index : best,
    0,
  );
  return (
    <>
      <div className="grid-6">
        <Kpi
          label="Total tokens"
          value={summary.tokens}
          note={compared(summary.tokens, previous.tokens, days)}
          icon={Ticket}
        />
        <Kpi
          label={`${terms.customers} served`}
          value={summary.served}
          note={`${percent(summary.served, summary.tokens)} of tokens`}
          icon={CircleCheck}
        />
        <Kpi
          label="Average wait"
          value={duration(summary.avgWaitMinutes)}
          note={`Previously ${duration(previous.avgWaitMinutes)}`}
          icon={Timer}
        />
        <Kpi
          label="Average service"
          value={duration(summary.avgServiceMinutes)}
          note={`Previously ${duration(previous.avgServiceMinutes)}`}
          icon={Activity}
        />
        <Kpi
          label="Cancellation rate"
          value={percent(summary.cancelled, summary.tokens)}
          note={count(summary.cancelled, 'token')}
          icon={CircleX}
        />
        <Kpi
          label="No-show rate"
          value={percent(summary.noShow, summary.tokens)}
          note={count(summary.noShow, 'token')}
          icon={UserX}
        />
      </div>
      <p className="xsmall muted">
        Wait runs from check-in, or from booking when a queue has no check-in,
        until the token is called. Service runs from start to completion.
      </p>
      <div className="grid-2">
        {days > 1 && (
          <>
            <section className="card">
              <header className="card-header">
                <div>
                  <h2>Daily volume</h2>
                  <p>Tokens per day</p>
                </div>
              </header>
              <div className="card-body">
                <LineChart
                  series={[
                    {
                      name: 'Tokens',
                      values: report.daily.map(({ tokens }) => tokens),
                    },
                  ]}
                  labels={labels}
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
                      values: report.daily.map(({ online }) => online),
                    },
                    {
                      name: 'Walk-in',
                      values: report.daily.map(({ walkIn }) => walkIn),
                    },
                  ]}
                  labels={labels}
                  label="Online versus walk-in"
                />
              </div>
            </section>
          </>
        )}
        <section className="card">
          <header className="card-header">
            <div>
              <h2>Busiest hours</h2>
              <p>Tokens issued per hour, local time</p>
            </div>
          </header>
          <div className="card-body">
            <BarChart
              values={hours.map(({ tokens }) => tokens)}
              labels={hours.map(({ hour }) => hourLabel(hour))}
              highlight={busiest}
              label="Tokens per hour"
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
            {report.services.map(({ id, name, tokens }) => (
              <div key={id}>
                <div className="row between small">
                  <span>{name}</span>
                  <span className="num muted">
                    {tokens} · {percent(tokens, summary.tokens)}
                  </span>
                </div>
                <div className="progress">
                  <span
                    style={{ width: `${(tokens / summary.tokens) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="card span-all">
          <header className="card-header">
            <div>
              <h2>{terms.provider} performance</h2>
              <p>Tokens assigned to each {terms.provider.toLowerCase()}</p>
            </div>
          </header>
          {report.providers.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{terms.provider}</th>
                    <th scope="col">Tokens</th>
                    <th scope="col">Served</th>
                    <th scope="col">Avg wait</th>
                    <th scope="col">Avg service</th>
                    <th scope="col">No-show</th>
                  </tr>
                </thead>
                <tbody>
                  {report.providers.map((provider) => (
                    <tr key={provider.id ?? 'unassigned'}>
                      <td className={provider.id ? undefined : 'muted'}>
                        {provider.name}
                      </td>
                      <td className="num">{provider.tokens}</td>
                      <td className="num">{provider.served}</td>
                      <td className="num">
                        {duration(provider.avgWaitMinutes)}
                      </td>
                      <td className="num">
                        {duration(provider.avgServiceMinutes)}
                      </td>
                      <td className="num">
                        {percent(provider.noShow, provider.tokens)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="card-body muted small">
              No tokens were assigned to a {terms.provider.toLowerCase()} in
              this period.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
