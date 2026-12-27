'use client';

import type { PlatformWebsiteRequest } from '@qms/types';
import { paiseToRupees, rupeesToPaise } from '@qms/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import { RecordForm, type Field } from '@/components/record-form';
import { RecordTable, type Column } from '@/components/record-table';
import { ErrorNotice, PageHeading } from '@/components/ui';
import { api } from '@/lib/api';
import { dateLabel, formatFee, websiteRequestsPath } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';

const states = {
  ASKED: ['To call', 'badge-warning'],
  MAKING: ['Being made', 'badge-info'],
  READY: ['Waiting for the clinic to publish', 'badge-success'],
} as const;

const columns: Column<PlatformWebsiteRequest>[] = [
  {
    label: 'Clinic',
    cell: ({ organization }) => (
      <Link
        className="text-link"
        href={`/admin/organizations/${organization.id}`}
      >
        <strong>{organization.name}</strong>
      </Link>
    ),
  },
  { label: 'Asked on', cell: ({ createdAt }) => dateLabel(createdAt) },
  { label: 'Phone', cell: ({ phone }) => phone },
  {
    label: 'State',
    cell: ({ state }) => {
      const [label, tone] = states[state];
      return <span className={`badge ${tone}`}>{label}</span>;
    },
  },
  {
    label: 'Agreed price',
    cell: ({ pricePaise }) =>
      formatFee(pricePaise) ?? <span className="muted">Not agreed</span>,
  },
];

const fields: Field[] = [
  {
    name: 'price',
    label: 'Agreed one-time price (₹)',
    full: true,
    hint: 'The clinic sees it. Leave empty until you both agree.',
    validation: z
      .string()
      .trim()
      .refine(
        (value) => !value || !!rupeesToPaise(value),
        'Enter an amount above 0, such as 25000',
      ),
  },
  {
    name: 'note',
    label: 'Note',
    type: 'textarea',
    full: true,
    hint: 'Only for you. The clinic never sees it.',
    validation: z.string().trim().max(2000),
  },
];

export function WebsiteRequests() {
  const [opened, setOpened] = useState<PlatformWebsiteRequest>();
  return (
    <>
      <PageHeading
        title="Website requests"
        description="Clinics that asked for a custom website. The oldest comes first. A request closes when the clinic publishes its new design."
      />
      <RecordTable<PlatformWebsiteRequest>
        path={websiteRequestsPath}
        label="Website requests"
        columns={columns}
        statusFilter={false}
        empty={{
          description: 'A request from a clinic’s Website page shows here.',
        }}
        action={(request) => (
          <button
            type="button"
            className="btn btn-sm"
            aria-label={`Open the request of ${request.organization.name}`}
            onClick={() => setOpened(request)}
          >
            Open
          </button>
        )}
      />
      {opened && (
        <RequestDialog request={opened} onClose={() => setOpened(undefined)} />
      )}
    </>
  );
}

function RequestDialog({
  request,
  onClose,
}: {
  request: PlatformWebsiteRequest;
  onClose: () => void;
}) {
  const { organization, createdBy, links, wishes, phone } = request;
  const client = useQueryClient();
  const toast = useToast();
  const [closing, setClosing] = useState(false);
  async function send(body: object, message: string) {
    await api(`${websiteRequestsPath}/${request.id}`, {
      method: 'PATCH',
      body,
    });
    // The list and the count in the menu.
    await client.invalidateQueries({ queryKey: ['data', websiteRequestsPath] });
    toast(message);
    onClose();
  }
  const drop = useMutation({
    mutationFn: () => send({ closed: true }, 'Request closed'),
  });
  return (
    <Dialog title={organization.name} drawer onClose={onClose}>
      <div className="stack site-request">
        <dl className="details">
          <div>
            <dt>Asked by</dt>
            <dd>
              {createdBy.firstName} {createdBy.lastName},{' '}
              {dateLabel(request.createdAt)}
            </dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>
              <a className="text-link" href={`tel:${phone}`}>
                {phone}
              </a>
            </dd>
          </div>
          <div>
            <dt>Websites they like</dt>
            {links.map((link, index) => (
              <dd key={index}>
                <a
                  className="text-link"
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                >
                  {link}
                  <ExternalLink aria-hidden="true" />
                  <span className="sr-only">(opens a new tab)</span>
                </a>
              </dd>
            ))}
            {!links.length && <dd>None</dd>}
          </div>
          <div>
            <dt>What they have in mind</dt>
            <dd className="site-wishes">{wishes || 'Nothing written'}</dd>
          </div>
        </dl>
        <p className="field-hint">
          When the design is built, connect it on{' '}
          <Link
            className="text-link"
            href={`/admin/organizations/${organization.id}`}
          >
            the clinic’s page
          </Link>{' '}
          and set its plan to Custom website. The clinic then sees it and
          publishes it.
        </p>
        {drop.isError && <ErrorNotice error={drop.error} />}
        <div>
          <button
            type="button"
            className="btn btn-danger-outline"
            disabled={drop.isPending}
            onClick={() => setClosing(true)}
          >
            Close request
          </button>
        </div>
      </div>
      <RecordForm
        groups={[{ fields }]}
        initial={{
          price: request.pricePaise ? paiseToRupees(request.pricePaise) : '',
          note: request.note ?? '',
        }}
        submitLabel="Save"
        onSave={({ price, note }) =>
          send(
            {
              pricePaise: price ? rupeesToPaise(price) : null,
              note: note || null,
            },
            'Request saved',
          )
        }
        onCancel={onClose}
      />
      {closing && (
        <ConfirmDialog
          title="Close this request?"
          text="It leaves this list, and the clinic can ask again. Use this when the clinic no longer wants a custom website."
          confirm="Close request"
          dismiss="Keep request"
          danger
          onConfirm={() => drop.mutate()}
          onClose={() => setClosing(false)}
        />
      )}
    </Dialog>
  );
}
