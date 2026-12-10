'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ListFilter, Search } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useId, useState, type ReactNode } from 'react';
import type { Page } from '@qms/types';
import { api } from '@/lib/api';
import { EmptyState, ErrorState } from './ui';

function TableSkeleton({ columns, label }: { columns: number; label: string }) {
  return (
    <div
      className="table-scroll"
      role="status"
      aria-label={`Loading ${label.toLowerCase()}`}
    >
      <table className="data-table" aria-hidden="true">
        <tbody>
          {Array.from({ length: 4 }, (_, row) => (
            <tr key={row}>
              {Array.from({ length: columns }, (_, cell) => (
                <td key={cell}>
                  <span
                    className="skeleton"
                    style={{ width: cell === 0 ? '60%' : '40%' }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type Column<T> = { label: string; cell: (item: T) => ReactNode };
const pageSize = 10;

export function useCount(path: string, enabled = true) {
  return useQuery({
    queryKey: ['data', path, 'count'],
    enabled,
    queryFn: async ({ signal }) => {
      const separator = path.includes('?') ? '&' : '?';
      return (await api<Page<never>>(`${path}${separator}limit=1`, { signal }))
        .total;
    },
  });
}

export function RecordTable<T extends { id: string }>({
  path,
  label,
  columns,
  action,
  statusFilter = true,
  controls,
  empty,
  searchable = false,
  syncUrl = false,
  initial,
}: {
  searchable?: boolean;
  syncUrl?: boolean;
  initial?: { page: number; status: string; search: string };
  empty?: { description?: string; action?: ReactNode };
  path: string;
  label: string;
  columns: Column<T>[];
  action?: (item: T) => ReactNode;
  statusFilter?: boolean;
  controls?: ReactNode;
}) {
  const inputId = useId();
  const [page, setPage] = useState(initial?.page ?? 1);
  const [status, setStatus] = useState(initial?.status ?? '');
  const [search, setSearch] = useState(initial?.search ?? '');
  const [term, setTerm] = useState(initial?.search ?? '');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTerm(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    if (!syncUrl) return;
    const url = new URLSearchParams();
    if (page > 1) url.set('page', String(page));
    if (status) url.set('status', status);
    if (term) url.set('search', term);
    const query = url.toString();
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}`,
    );
  }, [syncUrl, page, status, term]);
  const params = new URLSearchParams({
    page: String(page),
    limit: String(pageSize),
  });
  if (status) params.set('status', status);
  if (term) params.set('search', term);
  const query = useQuery({
    queryKey: ['data', path, 'list', params.toString()],
    queryFn: ({ signal }) =>
      api<Page<T>>(`${path}${path.includes('?') ? '&' : '?'}${params}`, {
        signal,
      }),
  });
  const total = query.data?.total ?? 0;
  const hasNext = total > page * pageSize;

  return (
    <section className="card" aria-label={label}>
      {(statusFilter || controls || searchable) && (
        <div className="table-toolbar">
          <div className="row">
            {statusFilter && (
              <>
                <ListFilter aria-hidden="true" />
                <label htmlFor={inputId} className="sr-only">
                  Filter by status
                </label>
                <select
                  className="input"
                  id={inputId}
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </>
            )}
            {searchable && (
              <>
                <Search aria-hidden="true" />
                <label htmlFor={`${inputId}-search`} className="sr-only">
                  Search {label.toLowerCase()}
                </label>
                <input
                  id={`${inputId}-search`}
                  type="search"
                  className="input"
                  placeholder="Search by name, slug or email"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                />
              </>
            )}
          </div>
          {controls}
        </div>
      )}
      {query.isPending ? (
        <TableSkeleton
          columns={columns.length + (action ? 1 : 0)}
          label={label}
        />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        status || term ? (
          <EmptyState
            title="No matching records"
            description="Try a different search or status filter."
            action={
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setStatus('');
                  setSearch('');
                  setTerm('');
                  setPage(1);
                }}
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <EmptyState
            title={`No ${label.toLowerCase()} yet`}
            description={empty?.description}
            action={empty?.action}
          />
        )
      ) : (
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label={`${label} table`}
        >
          <table className="data-table">
            <thead>
              <tr>
                {columns.map(({ label }) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
                {action && (
                  <th scope="col" className="table-action">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((item) => (
                <tr key={item.id}>
                  {columns.map(({ label, cell }) => (
                    <td key={label}>{cell(item)}</td>
                  ))}
                  {action && <td className="table-action">{action(item)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {query.isSuccess && (total > 0 || page > 1) && (
        <footer className="table-footer">
          <span>
            {query.data.items.length
              ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`
              : `${total} results`}
          </span>
          <div className="row" aria-label="Pagination">
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            <span>Page {page}</span>
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Next page"
              disabled={!hasNext}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}

type RecordTableProps<T extends { id: string }> = Parameters<
  typeof RecordTable<T>
>[0];

// Keeps page, status and search in the URL so filters survive reloads and links.
export function UrlRecordTable<T extends { id: string }>(
  props: Omit<RecordTableProps<T>, 'initial' | 'syncUrl'>,
) {
  return (
    <Suspense fallback={null}>
      <UrlRecordTableInner {...props} />
    </Suspense>
  );
}

function UrlRecordTableInner<T extends { id: string }>(
  props: Omit<RecordTableProps<T>, 'initial' | 'syncUrl'>,
) {
  const url = useSearchParams();
  return (
    <RecordTable
      {...props}
      syncUrl
      initial={{
        page: Math.max(1, Number(url.get('page')) || 1),
        status: url.get('status') ?? '',
        search: url.get('search') ?? '',
      }}
    />
  );
}
