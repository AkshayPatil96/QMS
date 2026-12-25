'use client';

import type { SiteDomain, Website } from '@qms/types';
import { Copy, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { ErrorNotice } from '@/components/ui';
import { contactUs, dateTimeLabel } from '@/lib/presentation';
import { recordState } from '@/lib/site';
import { useToast } from '@/providers/query-provider';
import { SiteLink } from './publish';

/** The DNS records of a clinic's own domain, and which are still missing. */
export function DomainRecords({
  domain,
  onCheck,
}: {
  domain: SiteDomain;
  onCheck: () => Promise<{ domain: SiteDomain | null } | null>;
}) {
  const { active, checkedAt, records } = domain;
  const toast = useToast();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<unknown>();

  async function check() {
    setError(undefined);
    setChecking(true);
    try {
      const next = await onCheck();
      toast(
        next?.domain?.active
          ? 'The domain is connected'
          : 'The domain does not lead here yet',
      );
    } catch (caught) {
      setError(caught);
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="stack-small">
      <p className="muted">
        {active
          ? 'Visitors find the website at this domain, and the free address leads to it. Leave these records as they are.'
          : 'Add these records where the domain was bought. Leave its nameservers and email records (MX and other TXT) as they are. A change can take up to two days to work everywhere. We check every hour.'}
      </p>
      <ul className="site-records">
        {records.map((record) => (
          <li key={`${record.type} ${record.name} ${record.value}`}>
            <dl>
              <div>
                <dt>Type</dt>
                <dd>{record.type}</dd>
              </div>
              <div>
                <dt>Name</dt>
                <dd>{record.name}</dd>
              </div>
              <div>
                <dt>Value</dt>
                <dd className="mono">{record.value}</dd>
              </div>
            </dl>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(record.value);
                  toast('Value copied');
                } catch {
                  toast('Select the value and copy it by hand.');
                }
              }}
            >
              <Copy />
              Copy
              <span className="sr-only">
                {' '}
                the {record.type} value for {record.name}
              </span>
            </button>
            <span
              className={`badge ${record.ok ? 'badge-success' : 'badge-warning'}`}
            >
              {recordState(record)}
            </span>
          </li>
        ))}
      </ul>
      {error != null && <ErrorNotice error={error} />}
      <div className="row">
        <button
          type="button"
          className="btn btn-sm"
          disabled={checking}
          onClick={() => void check()}
        >
          <RefreshCw />
          {checking ? 'Checking…' : 'Check now'}
        </button>
        <span className="muted small">
          Last checked {dateTimeLabel(checkedAt)}
        </span>
      </div>
    </div>
  );
}

export function DomainBadge({ domain }: { domain: SiteDomain }) {
  return (
    <span
      className={`badge ${domain.active ? 'badge-success' : 'badge-warning'}`}
    >
      {domain.active ? 'Connected' : 'Waiting for DNS'}
    </span>
  );
}

/** Where visitors find the website, for the clinic. */
export function AddressDialog({
  website: { host, domain },
  onCheck,
  onClose,
}: {
  website: Website;
  onCheck: () => Promise<Website>;
  onClose: () => void;
}) {
  return (
    <Dialog title="Website address" onClose={onClose}>
      <div className="stack">
        <dl className="details">
          <div>
            <dt>Free address</dt>
            <dd>{host ? <SiteLink host={host} /> : 'Not set up yet'}</dd>
          </div>
          <div>
            <dt>Your own domain</dt>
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
        {domain ? (
          <DomainRecords domain={domain} onCheck={onCheck} />
        ) : (
          <p className="muted">
            Your website can have your own address, such as citycare.in. Buy the
            domain in your clinic’s name, so it always stays yours.{' '}
            {contactUs('to connect it')}
          </p>
        )}
      </div>
    </Dialog>
  );
}
