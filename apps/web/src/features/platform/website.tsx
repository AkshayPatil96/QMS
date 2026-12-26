'use client';

import type { OrganizationWebsite } from '@qms/types';
import { customSites, type CustomSiteName } from '@qms/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import { RecordForm } from '@/components/record-form';
import { Card, ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { DomainBadge, DomainRecords } from '@/features/website/domain';
import { SiteLink } from '@/features/website/publish';
import { api } from '@/lib/api';
import { dateTimeLabel } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';

/** A clinic's website as the operator sees it: its addresses and its design. */
export function OrganizationWebsitePanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const path = `/admin/organizations/${organizationId}/website`;
  const client = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState<
    'address' | 'design' | 'connect' | 'remove'
  >();
  const [error, setError] = useState<unknown>();
  const close = () => setOpen(undefined);
  /** Sends a change and shows the website it returns. */
  async function send(
    method: 'POST' | 'PUT' | 'DELETE',
    action: string,
    body?: object,
  ) {
    const next = await api<OrganizationWebsite>(`${path}/${action}`, {
      method,
      body,
    });
    client.setQueryData(['data', path], { website: next });
    return next;
  }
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
  const { address, host, domain, published, customSite } = website;
  return (
    <Card
      title="Website"
      action={
        <div className="row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setOpen('address')}
          >
            Change address
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setOpen('design')}
          >
            Custom design
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setOpen(domain ? 'remove' : 'connect')}
          >
            {domain ? 'Remove domain' : 'Connect domain'}
          </button>
        </div>
      }
    >
      <div className="stack">
        <dl className="details detail-grid">
          <div>
            <dt>Free address</dt>
            <dd>
              {host ? (
                <SiteLink host={host} />
              ) : (
                `${address} (no domain set up)`
              )}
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
          <div>
            <dt>Custom design</dt>
            <dd>
              {customSite
                ? (customSites[customSite as CustomSiteName]?.label ??
                  customSite)
                : 'None'}
            </dd>
          </div>
          <div>
            <dt>Own domain</dt>
            <dd className="row">
              {domain ? (
                <>
                  <SiteLink host={domain.name} />
                  <DomainBadge domain={domain} />
                </>
              ) : (
                'None'
              )}
            </dd>
          </div>
        </dl>
        {error != null && <ErrorNotice error={error} />}
        {domain && (
          <DomainRecords
            domain={domain}
            onCheck={() => send('POST', 'domain/check')}
          />
        )}
      </div>
      {open === 'design' && (
        <Dialog
          title="Connect a custom design"
          description="Visitors see it once the plan has Custom website and the clinic publishes. None goes back to the basic design at once."
          onClose={close}
        >
          <RecordForm
            groups={[
              {
                fields: [
                  {
                    name: 'customSite',
                    label: 'Custom design',
                    full: true,
                    hint: 'Each design belongs to one clinic.',
                    options: Object.entries(customSites).map(
                      ([value, { label }]) => ({ value, label }),
                    ),
                  },
                ],
              },
            ]}
            initial={{ customSite: customSite ?? '' }}
            submitLabel="Save"
            onSave={async (body) => {
              const next = await send('PUT', 'custom-site', {
                customSite: body.customSite || null,
              });
              toast(
                next.customSite
                  ? 'Custom design connected'
                  : 'The website has its basic design',
              );
              close();
            }}
            onCancel={close}
          />
        </Dialog>
      )}
      {open === 'connect' && (
        <Dialog
          title="Connect the clinic’s domain"
          description="The clinic buys and renews the domain. After this you get the records that its owner adds there."
          onClose={close}
        >
          <RecordForm
            groups={[
              {
                fields: [
                  {
                    name: 'domain',
                    label: 'Domain',
                    required: true,
                    full: true,
                    hint: 'Such as citycare.in. The www address is connected too.',
                  },
                ],
              },
            ]}
            initial={{}}
            submitLabel="Connect domain"
            onSave={async (body) => {
              const next = await send('PUT', 'domain', body);
              toast(
                next.domain?.active
                  ? 'The domain is connected'
                  : 'Domain added. Its records are still missing.',
              );
              close();
            }}
            onCancel={close}
          />
        </Dialog>
      )}
      {open === 'remove' && domain && (
        <ConfirmDialog
          title={`Remove ${domain.name}?`}
          text="The website stops at this domain at once, and the free address works again."
          confirm="Remove domain"
          danger
          onConfirm={() => {
            setError(undefined);
            send('DELETE', 'domain').then(
              () => toast('Domain removed'),
              setError,
            );
          }}
          onClose={close}
        />
      )}
      {open === 'address' && (
        <Dialog
          title="Change the free address"
          description="Links, printed codes and search results with the old address stop working at once."
          onClose={close}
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
              await send('PUT', 'address', body);
              toast('Address changed');
              close();
            }}
            onCancel={close}
          />
        </Dialog>
      )}
    </Card>
  );
}
