'use client';

import type { OrganizationWebsite } from '@qms/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { RecordForm } from '@/components/record-form';
import { Card, ErrorState, LoadingState } from '@/components/ui';
import { SiteLink } from '@/features/website/publish';
import { api } from '@/lib/api';
import { dateTimeLabel } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';

/** A clinic's website as the operator sees it: only its address can change. */
export function OrganizationWebsitePanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const path = `/admin/organizations/${organizationId}/website`;
  const client = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const query = useQuery({
    queryKey: ['data', path],
    queryFn: ({ signal }) =>
      api<{ website: OrganizationWebsite | null }>(path, { signal }),
  });
  if (query.isPending) return <LoadingState label="Loading the website…" />;
  if (query.isError)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  const { website } = query.data;
  if (!website)
    return (
      <Card title="Website">
        <p className="muted">
          Not started. The clinic’s owner or administrator starts it under
          Website, when it is in their plan.
        </p>
      </Card>
    );
  const { address, host, published } = website;
  return (
    <Card
      title="Website"
      action={
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setEditing(true)}
        >
          Change address
        </button>
      }
    >
      <dl className="details detail-grid">
        <div>
          <dt>Free address</dt>
          <dd>
            {host ? <SiteLink host={host} /> : `${address} (no domain set up)`}
          </dd>
        </div>
        <div>
          <dt>Published</dt>
          <dd>
            {published
              ? `Version ${published.number}, ${dateTimeLabel(published.publishedAt)}`
              : 'Offline'}
          </dd>
        </div>
      </dl>
      {editing && (
        <Dialog
          title="Change the free address"
          description="Links, printed codes and search results with the old address stop working at once."
          onClose={() => setEditing(false)}
        >
          <RecordForm
            groups={[
              {
                fields: [
                  {
                    name: 'address',
                    label: 'Address',
                    required: true,
                    full: true,
                    hint: '3 to 63 small letters, digits and dashes.',
                  },
                ],
              },
            ]}
            initial={{ address }}
            submitLabel="Change address"
            onSave={async (body) => {
              const next = await api<OrganizationWebsite>(`${path}/address`, {
                method: 'PUT',
                body,
              });
              client.setQueryData(['data', path], { website: next });
              toast('Address changed');
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </Dialog>
      )}
    </Card>
  );
}
