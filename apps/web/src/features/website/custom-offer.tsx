'use client';

import type { CustomWebsiteOffer, WebsiteRequest } from '@qms/types';
import {
  customSites,
  normalizePhone,
  phoneHint,
  phonePattern,
  referenceLink,
  requestLimits,
} from '@qms/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { z } from 'zod';
import { Dialog } from '@/components/dialog';
import { RecordForm, type Field } from '@/components/record-form';
import { ErrorState } from '@/components/ui';
import { api } from '@/lib/api';
import { formatFee } from '@/lib/presentation';
import { siteUrl } from '@/lib/site';
import { useToast } from '@/providers/query-provider';
import movewell from './demos/movewell.webp';
import pearlDental from './demos/pearl-dental.webp';
import { websitePath } from './use-website';

const title = 'Want a website designed only for you?';
const demos = [
  { name: 'pearl-dental', picture: pearlDental },
  { name: 'movewell', picture: movewell },
] as const;

const offerPath = (organizationId: string) =>
  `${websitePath(organizationId)}/request`;

/** The clinic's request for a custom website, and the demos it can open. */
export function useCustomOffer(organizationId: string) {
  const path = offerPath(organizationId);
  return useQuery({
    queryKey: ['data', path],
    queryFn: ({ signal }) => api<CustomWebsiteOffer>(path, { signal }),
  });
}

/**
 * What a custom website is, two demos, and how to ask for one. Shown on the page
 * itself, or in a dialog when it can be closed.
 */
export function CustomOffer({
  organizationId,
  phone,
  onClose,
}: {
  organizationId: string;
  /** Fills in the number to call. */
  phone: string;
  onClose?: () => void;
}) {
  const query = useCustomOffer(organizationId);
  const [asking, setAsking] = useState(false);
  const form = asking && (
    <AskForm
      organizationId={organizationId}
      phone={phone}
      onClose={() => setAsking(false)}
    />
  );
  const offer = (
    <div className="site-offer">
      <div className="stack">
        <p>
          Show us websites you like, or tell us what you have in mind. We design
          yours from scratch, with modern movement, and connect it to your
          dashboard, so doctors, fees and timings stay up to date.
        </p>
        <p className="muted">
          One-time price, agreed with you before we start.
        </p>
        {query.isError ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : query.data?.request ? (
          <RequestStatus request={query.data.request} />
        ) : (
          <div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={query.isPending}
              onClick={() => setAsking(true)}
            >
              Ask for a custom website
            </button>
          </div>
        )}
      </div>
      <div className="stack-small">
        <ul className="site-demos">
          {demos.map(({ name, picture }) => (
            <li key={name}>
              <Demo
                name={customSites[name].label}
                host={
                  query.data?.demos.find((demo) => demo.name === name)?.host
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={picture.src}
                  width={picture.width}
                  height={picture.height}
                  alt=""
                  loading="lazy"
                />
              </Demo>
            </li>
          ))}
        </ul>
        <p className="muted">
          These are demos. Yours will be designed from your ideas.
        </p>
      </div>
    </div>
  );

  if (onClose)
    return (
      form || (
        <Dialog title={title} onClose={onClose}>
          {offer}
        </Dialog>
      )
    );
  return (
    <section className="card card-body stack" aria-labelledby="custom-website">
      <h2 id="custom-website">{title}</h2>
      {offer}
      {form}
    </section>
  );
}

function Demo({
  name,
  host,
  children,
}: {
  name: string;
  host?: string;
  children: ReactNode;
}) {
  // Without a live demo, the picture still shows what custom means.
  if (!host)
    return (
      <div className="site-demo">
        {children}
        <strong>{name}</strong>
      </div>
    );
  return (
    <a
      className="site-demo"
      href={siteUrl(host)}
      target="_blank"
      rel="noreferrer"
    >
      {children}
      <strong>{name}</strong>
      <span className="text-link">
        Open demo
        <ExternalLink aria-hidden="true" />
        <span className="sr-only">(opens a new tab)</span>
      </span>
    </a>
  );
}

/** Where the request stands, for the clinic. */
export function RequestStatus({ request }: { request: WebsiteRequest }) {
  const { state, pricePaise } = request;
  return (
    <div className="alert alert-info" role="status">
      <div>
        <strong>
          {state === 'ASKED'
            ? 'We have your request and will call you'
            : state === 'MAKING'
              ? 'We are making your website'
              : 'Your website is ready'}
        </strong>
        <p>
          {state === 'ASKED'
            ? `We call ${request.phone} to talk about your ideas and the price.`
            : state === 'MAKING'
              ? 'You will see it here first, and nobody else does until you publish it.'
              : 'Look at it in the preview and publish it.'}
          {pricePaise !== null && ` Agreed price: ${formatFee(pricePaise)}.`}
        </p>
      </div>
    </div>
  );
}

/** One website on each line, as the clinic typed or pasted them. */
const linesOf = (text = '') => text.split(/\s+/).filter(Boolean);

const fields: Field[] = [
  {
    name: 'links',
    label: 'Websites you like',
    type: 'textarea',
    full: true,
    hint: `Up to ${requestLimits.links}, one on each line. We use them for ideas only and never copy a website’s text, photos, logo or whole look.`,
    validation: z
      .string()
      .refine(
        (value) => linesOf(value).length <= requestLimits.links,
        `Add up to ${requestLimits.links} websites`,
      )
      .refine(
        (value) => linesOf(value).every(referenceLink),
        'Write each website like example.com, one on each line',
      ),
  },
  {
    name: 'wishes',
    label: 'What you have in mind',
    type: 'textarea',
    full: true,
    hint: 'Such as colours, a feeling, or what patients should see first.',
    validation: z
      .string()
      .trim()
      .max(
        requestLimits.wishes,
        `Use up to ${requestLimits.wishes.toLocaleString()} characters`,
      ),
  },
  {
    name: 'phone',
    label: 'Phone number to call',
    type: 'tel',
    required: true,
    full: true,
    validation: z
      .string()
      .refine((value) => phonePattern.test(normalizePhone(value)), phoneHint),
  },
];

function AskForm({
  organizationId,
  phone,
  onClose,
}: {
  organizationId: string;
  phone: string;
  onClose: () => void;
}) {
  const path = offerPath(organizationId);
  const client = useQueryClient();
  const toast = useToast();
  return (
    <Dialog
      title="Ask for a custom website"
      description="We call you to talk about it. Asking costs nothing."
      drawer
      onClose={onClose}
    >
      <RecordForm
        groups={[{ fields }]}
        initial={{ phone }}
        submitLabel="Send request"
        onSave={async ({ links, wishes, phone }) => {
          const request = await api<WebsiteRequest>(path, {
            method: 'POST',
            body: { links: linesOf(links), wishes, phone },
          });
          client.setQueryData<CustomWebsiteOffer>(
            ['data', path],
            (offer) => offer && { ...offer, request },
          );
          toast('Request sent');
          onClose();
        }}
        onCancel={onClose}
      />
    </Dialog>
  );
}
