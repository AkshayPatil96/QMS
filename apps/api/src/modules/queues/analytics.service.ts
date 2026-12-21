import { Inject, Injectable } from '@nestjs/common';
import type { AnalyticsReport, AnalyticsTotals } from '@qms/types';
import { type BranchScope, canSeeBranch } from '../../common/branch-scope.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';

const day = 86_400_000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export type AnalyticsFilter = {
  days: number;
  branchId?: string;
  serviceId?: string;
  providerId?: string;
};

type Row = {
  day: string;
  serviceId: string;
  providerId: string | null;
  source: 'WALK_IN' | 'ONLINE_BOOKING';
  status: string;
  tokens: number;
  waitSeconds: number | null;
  waited: number;
  serviceSeconds: number | null;
  serviced: number;
};

// ponytail: Map.groupBy needs lib es2024; swap when the API targets it.
function groupBy(rows: Row[], key: (row: Row) => string) {
  const groups = new Map<string, Row[]>();
  for (const row of rows)
    groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return groups;
}

const minutes = (seconds: number, count: number) =>
  count ? Math.round(seconds / count / 6) / 10 : null;

function totals(rows: Row[]): AnalyticsTotals {
  let tokens = 0;
  let served = 0;
  let cancelled = 0;
  let noShow = 0;
  let wait = 0;
  let waited = 0;
  let service = 0;
  let serviced = 0;
  for (const row of rows) {
    tokens += row.tokens;
    if (row.status === 'COMPLETED') served += row.tokens;
    if (row.status === 'CANCELLED') cancelled += row.tokens;
    if (row.status === 'NO_SHOW') noShow += row.tokens;
    wait += row.waitSeconds ?? 0;
    waited += row.waited;
    service += row.serviceSeconds ?? 0;
    serviced += row.serviced;
  }
  return {
    tokens,
    served,
    cancelled,
    noShow,
    avgWaitMinutes: minutes(wait, waited),
    avgServiceMinutes: minutes(service, serviced),
  };
}

@Injectable()
export class AnalyticsService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async report(
    scope: BranchScope,
    { days, branchId, serviceId, providerId }: AnalyticsFilter,
  ): Promise<AnalyticsReport> {
    const { organizationId } = scope;
    // A branch outside the member's scope reads as no data, like other lists.
    const branchIds = branchId
      ? canSeeBranch(scope, branchId)
        ? [branchId]
        : []
      : (scope.branchIds ?? null);
    const branch = branchIds?.[0]
      ? await this.prisma.branch.findFirst({
          where: { organizationId, id: branchIds[0] },
          select: { timezone: true },
        })
      : null;
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const timezone = branch?.timezone ?? organization.timezone;
    const today = Date.parse(
      new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(
        new Date(),
      ),
    );
    const from = isoDay(today - (days - 1) * day);
    const to = isoDay(today);
    const previousFrom = isoDay(today - (2 * days - 1) * day);

    // Session dates are already local calendar days, so no timezone maths here.
    // Wait runs from check-in (or booking when there is none) to the call.
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT s.service_date::text AS "day",
             t.service_id::text AS "serviceId",
             t.provider_id::text AS "providerId",
             t.source::text AS "source",
             t.status::text AS "status",
             count(*)::int AS "tokens",
             sum(greatest(0, extract(epoch FROM t.called_at - coalesce(t.checked_in_at, t.created_at))))
               FILTER (WHERE t.called_at IS NOT NULL)::float8 AS "waitSeconds",
             count(*) FILTER (WHERE t.called_at IS NOT NULL)::int AS "waited",
             sum(greatest(0, extract(epoch FROM t.resolved_at - t.started_at)))
               FILTER (WHERE t.status = 'COMPLETED' AND t.started_at IS NOT NULL)::float8 AS "serviceSeconds",
             count(*) FILTER (WHERE t.status = 'COMPLETED' AND t.started_at IS NOT NULL)::int AS "serviced"
        FROM tokens t
        JOIN queue_sessions s
          ON s.organization_id = t.organization_id AND s.id = t.session_id
       WHERE t.organization_id = ${organizationId}::uuid
         AND s.service_date BETWEEN ${previousFrom}::date AND ${to}::date
         AND (${branchIds}::uuid[] IS NULL OR t.branch_id = ANY(${branchIds}::uuid[]))
         AND (${serviceId ?? null}::uuid IS NULL OR t.service_id = ${serviceId ?? null}::uuid)
         AND (${providerId ?? null}::uuid IS NULL OR t.provider_id = ${providerId ?? null}::uuid)
       GROUP BY 1, 2, 3, 4, 5`;
    const hourly = await this.prisma.$queryRaw<
      { hour: number; tokens: number }[]
    >`
      SELECT extract(hour FROM t.created_at AT TIME ZONE s.timezone)::int AS "hour",
             count(*)::int AS "tokens"
        FROM tokens t
        JOIN queue_sessions s
          ON s.organization_id = t.organization_id AND s.id = t.session_id
       WHERE t.organization_id = ${organizationId}::uuid
         AND s.service_date BETWEEN ${from}::date AND ${to}::date
         AND (${branchIds}::uuid[] IS NULL OR t.branch_id = ANY(${branchIds}::uuid[]))
         AND (${serviceId ?? null}::uuid IS NULL OR t.service_id = ${serviceId ?? null}::uuid)
         AND (${providerId ?? null}::uuid IS NULL OR t.provider_id = ${providerId ?? null}::uuid)
       GROUP BY 1
       ORDER BY 1`;

    const current = rows.filter((row) => row.day >= from);
    const previous = rows.filter((row) => row.day < from);
    const daily = Array.from({ length: days }, (_, index) => {
      const date = isoDay(Date.parse(from) + index * day);
      const rowsOfDay = current.filter((row) => row.day === date);
      const count = (match: (row: Row) => boolean) =>
        rowsOfDay.filter(match).reduce((sum, row) => sum + row.tokens, 0);
      return {
        date,
        tokens: count(() => true),
        walkIn: count((row) => row.source === 'WALK_IN'),
        online: count((row) => row.source === 'ONLINE_BOOKING'),
        served: count((row) => row.status === 'COMPLETED'),
        cancelled: count((row) => row.status === 'CANCELLED'),
        noShow: count((row) => row.status === 'NO_SHOW'),
      };
    });

    const byService = groupBy(current, (row) => row.serviceId);
    // Tokens nobody was assigned to (cancelled before a call, for example)
    // still count, so the table adds up to the total.
    const byProvider = groupBy(current, (row) => row.providerId ?? '');
    const [services, providers, options] = await Promise.all([
      this.prisma.service.findMany({
        where: { organizationId, id: { in: [...byService.keys()] } },
        select: { id: true, name: true },
      }),
      this.prisma.serviceProvider.findMany({
        where: {
          organizationId,
          id: { in: [...byProvider.keys()].filter(Boolean) },
        },
        select: { id: true, displayName: true },
      }),
      // The filter offers providers who work in the branches being reported.
      this.prisma.serviceProvider.findMany({
        where: {
          organizationId,
          status: 'ACTIVE',
          assignments: {
            some: {
              status: 'ACTIVE',
              ...(branchIds && { branchId: { in: branchIds } }),
            },
          },
        },
        orderBy: { displayName: 'asc' },
        select: { id: true, displayName: true },
      }),
    ]);
    const serviceName = new Map(services.map(({ id, name }) => [id, name]));
    const providerName = new Map(
      providers.map(({ id, displayName }) => [id, displayName]),
    );

    return {
      from,
      to,
      days,
      timezone,
      summary: totals(current),
      previous: totals(previous),
      daily,
      hourly,
      services: [...byService]
        .map(([id, group]) => ({
          id,
          name: serviceName.get(id) ?? 'Removed service',
          tokens: totals(group).tokens,
        }))
        .sort((a, b) => b.tokens - a.tokens),
      providers: [...byProvider]
        .map(([id, group]) => ({
          id: id || null,
          name: id
            ? (providerName.get(id) ?? 'Removed provider')
            : 'Unassigned',
          ...totals(group),
        }))
        // Unassigned goes last whatever its count.
        .sort((a, b) =>
          a.id && b.id ? b.served - a.served : a.id ? -1 : b.id ? 1 : 0,
        ),
      providerOptions: options.map(({ id, displayName }) => ({
        id,
        name: displayName,
      })),
    };
  }
}
