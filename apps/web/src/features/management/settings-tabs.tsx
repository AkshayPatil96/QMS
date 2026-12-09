'use client';

import {
  Copy,
  ExternalLink,
  Laptop,
  MessageCircle,
  Smartphone,
  Tablet,
} from 'lucide-react';
import Link from 'next/link';
import { useId, type FormEvent, type ReactNode } from 'react';
import { SampleBadge, Switch } from '@/components/kit';
import { ErrorState, LoadingState } from '@/components/ui';
import { BookingShareButton } from '@/features/queue/booking-share';
import { useQueues } from '@/features/queue/queue-data';
import { useWorkspace } from '@/features/auth/workspace';
import { notificationRules, sampleOrg } from '@/features/sample/data';
import { useToast } from '@/providers/query-provider';

function Section({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="card">
      <header className="card-header">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </header>
      <div className="card-body form-grid">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  full,
  children,
}: {
  label: string;
  hint?: string;
  full?: boolean;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={`field ${full ? 'field-full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

function useSampleSettings() {
  const { membership, terms } = useWorkspace();
  const org = membership.organization;
  const toast = useToast();
  const booking =
    typeof window === 'undefined'
      ? `/c/${org.slug}`
      : `${window.location.origin}/c/${org.slug}`;
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast('Link copied');
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    toast('Changes saved.');
  };
  return {
    org,
    terms,
    booking,
    copy,
    save,
    sample: sampleOrg(org.businessCategory),
  };
}

const saveBar = (
  <div className="row" style={{ justifyContent: 'flex-end' }}>
    <SampleBadge label="Not saved yet" />
    <button className="btn btn-primary">Save changes</button>
  </div>
);

export function BrandingTab() {
  const { org, booking, copy, save, sample } = useSampleSettings();
  return (
    <form className="grid-2" onSubmit={save}>
      <Section
        title="Branding"
        description="Used on your booking page, tracking page and TV."
      >
        <Field
          label="Primary colour"
          hint="Text on this colour must stay readable. We check contrast for you."
        >
          {(id) => (
            <div className="row">
              <input
                id={id}
                type="color"
                defaultValue={sample.brand}
                style={{ width: 44, height: 36 }}
              />
              <span className="mono small">{sample.brand}</span>
            </div>
          )}
        </Field>
        <div className="field field-full">
          <span className="strong small">Booking link</span>
          <div className="row">
            <code
              className="mono small grow"
              style={{
                padding: 8,
                background: 'var(--muted)',
                borderRadius: 6,
              }}
            >
              {booking}
            </code>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => copy(booking)}
            >
              <Copy />
              Copy
            </button>
          </div>
        </div>
        <div className="field-full">{saveBar}</div>
      </Section>
      <section className="card">
        <header className="card-header">
          <h2>Booking page preview</h2>
          <Link className="btn btn-sm" href={`/c/${org.slug}`} target="_blank">
            <ExternalLink />
            Open
          </Link>
        </header>
        <div className="card-body">
          <iframe
            src={`/c/${org.slug}`}
            title="Booking page preview"
            style={{
              width: '100%',
              height: 420,
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
            }}
          />
        </div>
      </section>
    </form>
  );
}

export function BookingTab() {
  const { membership } = useWorkspace();
  return (
    <Section
      title="Online booking"
      description="Manage publication and check-in separately for each queue."
    >
      <div className="field-full stack-small">
        <p>
          Customers can book while a published queue is open and cancel their
          token while waiting.
        </p>
        <Link
          className="btn"
          href={`/dashboard/${membership.organization.id}/queue-settings`}
        >
          Manage queue settings
        </Link>
      </div>
    </Section>
  );
}

export function NotificationSettingsTab() {
  const { org, terms, save } = useSampleSettings();
  return (
    <form className="stack" onSubmit={save}>
      <Section title="Notifications">
        <div className="field-full">
          <Link className="btn" href={`/dashboard/${org.id}/notifications`}>
            <MessageCircle />
            WhatsApp configuration
          </Link>
        </div>
        <Field
          label="First reminder at"
          hint={`${terms.customers.toLowerCase()} ahead`}
        >
          {(id) => (
            <input
              className="input"
              id={id}
              type="number"
              min={1}
              defaultValue={5}
            />
          )}
        </Field>
        <Field
          label="Second reminder at"
          hint={`${terms.customers.toLowerCase()} ahead`}
        >
          {(id) => (
            <input
              className="input"
              id={id}
              type="number"
              min={1}
              defaultValue={3}
            />
          )}
        </Field>
        <div className="field-full stack-small">
          <span className="strong small">Message types</span>
          {notificationRules.slice(0, 7).map(([name, , , on]) => (
            <Switch key={name} label={name} defaultChecked={on} />
          ))}
        </div>
      </Section>
      {saveBar}
    </form>
  );
}

export function SecurityTab() {
  const toast = useToast();
  const devices: [typeof Laptop, string, string, boolean][] = [
    [Laptop, 'Chrome on Windows', 'Pune · This device', true],
    [Tablet, 'Safari on iPad', 'Pune · 2 hours ago', false],
    [Smartphone, 'Chrome on Android', 'Mumbai · 3 days ago', false],
  ];
  return (
    <div className="grid-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (form.get('next') !== form.get('confirm'))
            return toast('The new passwords don’t match.');
          toast('Password changes are available when the account API ships.');
        }}
      >
        <Section title="Change password" action={<SampleBadge />}>
          <Field label="Current password" full>
            {(id) => (
              <input
                className="input"
                id={id}
                name="current"
                type="password"
                autoComplete="current-password"
                required
              />
            )}
          </Field>
          <Field label="New password" hint="At least 12 characters.">
            {(id) => (
              <input
                className="input"
                id={id}
                name="next"
                type="password"
                autoComplete="new-password"
                minLength={12}
                required
              />
            )}
          </Field>
          <Field label="Confirm new password">
            {(id) => (
              <input
                className="input"
                id={id}
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
              />
            )}
          </Field>
          <div className="field-full">
            <button className="btn btn-primary">Update password</button>
          </div>
        </Section>
      </form>
      <section className="card">
        <header className="card-header">
          <div>
            <h2>Active sessions</h2>
            <p>Devices signed in to your account</p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-danger-outline"
            onClick={() => toast('Signed out of all other devices.')}
          >
            Sign out others
          </button>
        </header>
        <div className="table-scroll">
          <table className="data-table">
            <tbody>
              {devices.map(([Icon, device, meta, current]) => (
                <tr key={device}>
                  <td>
                    <div className="row">
                      <Icon aria-hidden="true" />
                      <div>
                        <strong>{device}</strong>
                        <small>{meta}</small>
                      </div>
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {current ? (
                      <span className="badge badge-success">Current</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => toast('Session revoked.')}
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function QrTab() {
  const { membership } = useWorkspace();
  const organization = membership.organization;
  const queues = useQueues(organization.id);
  const published = queues.data?.filter(
    ({ allowPublicBooking, status }) =>
      allowPublicBooking && status === 'ACTIVE',
  );
  return (
    <Section
      title="Booking QR codes"
      description="Download a QR code to share at reception."
    >
      <div className="field-full stack">
        {queues.isPending ? (
          <LoadingState label="Loading queues?" />
        ) : queues.isError ? (
          <ErrorState
            error={queues.error}
            retry={() => void queues.refetch()}
          />
        ) : published?.length ? (
          published.map((queue) => (
            <div className="row wrap" key={queue.id}>
              <div className="grow">
                <strong>{queue.name}</strong>
                <p className="small muted">
                  {queue.branch.name} ? {queue.service.name}
                </p>
              </div>
              <BookingShareButton
                slug={organization.slug}
                queueId={queue.id}
                name={queue.name}
              />
            </div>
          ))
        ) : (
          <p>Enable public booking for a queue to share its QR code.</p>
        )}
        <Link
          className="btn"
          href={`/dashboard/${organization.id}/queue-settings`}
        >
          Queue settings
        </Link>
      </div>
    </Section>
  );
}
