'use client';

import {
  Activity,
  CircleCheck,
  CircleX,
  Download,
  Info,
  Ticket,
  Timer,
  UserX,
} from 'lucide-react';
import {
  BarChart,
  Kpi,
  LineChart,
  PreviewNotice,
  SampleBadge,
} from '@/components/kit';
import { PageHeading } from '@/components/ui';
import { dailyTokens, days14, hours, peakHours } from '@/features/sample/data';
import { useTenantQueue } from '@/features/sample/queue-preview';

export function AnalyticsScreen() {
  const { queue, terms } = useTenantQueue();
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
              disabled
              title="Available when analytics is live"
            >
              <Download />
              Export report
            </button>
          </div>
        }
      />
      <PreviewNotice />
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
          Values marked <span className="est">Est.</span> are estimates.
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
