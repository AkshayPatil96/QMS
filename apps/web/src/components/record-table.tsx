'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ListFilter } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import type { Page } from '@qms/types';
import { api } from '@/lib/api';
import { EmptyState, ErrorState, LoadingState } from './ui';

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
}: {
  path: string;
  label: string;
  columns: Column<T>[];
  action?: (item: T) => ReactNode;
  statusFilter?: boolean;
  controls?: ReactNode;
}) {
  const inputId = useId();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const params = new URLSearchParams({
    page: String(page),
    limit: String(pageSize),
  });
  if (status) params.set('status', status);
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
      {(statusFilter || controls) && (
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
          </div>
          {controls}
        </div>
      )}
      {query.isPending ? (
        <LoadingState label={`Loading ${label.toLowerCase()}…`} />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          title={
            status ? 'No matching records' : `No ${label.toLowerCase()} yet`
          }
        />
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
