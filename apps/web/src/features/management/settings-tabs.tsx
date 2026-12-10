'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { changePasswordSchema } from '@qms/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink, Laptop, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { SampleBadge, Switch } from '@/components/kit';
import { ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { PasswordField, passwordHint } from '@/features/auth/auth-screens';
import { api } from '@/lib/api';
import { dateTimeLabel } from '@/lib/presentation';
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

type AuthSession = {
  id: string;
  signedInAt: string;
  lastActiveAt: string;
  current: boolean;
};

export function SecurityTab() {
  const toast = useToast();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
  });
  const sessions = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: ({ signal }) => api<AuthSession[]>('/auth/sessions', { signal }),
  });
  const revoke = useMutation({
    mutationFn: (id?: string) =>
      api(id ? `/auth/sessions/${id}/revoke` : '/auth/sessions/revoke-others', {
        method: 'POST',
      }),
    onSuccess: (_, id) => {
      toast(id ? 'Session signed out' : 'Signed out of all other sessions');
      void client.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
  });
  const others = (sessions.data ?? []).filter(({ current }) => !current);

  return (
    <div className="grid-2">
      <form
        noValidate
        onSubmit={handleSubmit(async ({ currentPassword, password }) => {
          setError(undefined);
          try {
            await api('/auth/password', {
              method: 'POST',
              body: { currentPassword, password },
            });
            reset();
            toast('Password updated. Other sessions were signed out.');
            void client.invalidateQueries({ queryKey: ['auth', 'sessions'] });
          } catch (err) {
            setError(err);
          }
        })}
      >
        <Section title="Change password">
          {error != null && (
            <div className="field-full">
              <ErrorNotice error={error} />
            </div>
          )}
          <div className="field-full">
            <PasswordField
              label="Current password"
              autoComplete="current-password"
              binding={register('currentPassword')}
              message={errors.currentPassword?.message}
            />
          </div>
          <PasswordField
            label="New password"
            autoComplete="new-password"
            binding={register('password')}
            message={errors.password?.message}
            hint={passwordHint}
          />
          <PasswordField
            label="Confirm new password"
            autoComplete="new-password"
            binding={register('confirmPassword')}
            message={errors.confirmPassword?.message}
          />
          <div className="field-full">
            <button className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Updating…' : 'Update password'}
            </button>
          </div>
        </Section>
      </form>
      <section className="card">
        <header className="card-header">
          <div>
            <h2>Active sessions</h2>
            <p>Browsers signed in to your account</p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-danger-outline"
            disabled={!others.length || revoke.isPending}
            onClick={() => revoke.mutate(undefined)}
          >
            Sign out others
          </button>
        </header>
        {revoke.isError && (
          <div className="card-body">
            <ErrorNotice error={revoke.error} />
          </div>
        )}
        {sessions.isPending ? (
          <LoadingState label="Loading sessions…" />
        ) : sessions.isError ? (
          <ErrorState
            error={sessions.error}
            retry={() => void sessions.refetch()}
          />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <tbody>
                {sessions.data.map((session) => (
                  <tr key={session.id}>
                    <td>
                      <div className="row">
                        <Laptop aria-hidden="true" />
                        <div>
                          <strong>
                            {session.current ? 'This browser' : 'Other browser'}
                          </strong>
                          <small>
                            Signed in {dateTimeLabel(session.signedInAt)} · Last
                            active {dateTimeLabel(session.lastActiveAt)}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {session.current ? (
                        <span className="badge badge-success">Current</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={revoke.isPending}
                          onClick={() => revoke.mutate(session.id)}
                        >
                          Sign out
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
          <LoadingState label="Loading queues…" />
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
                  {queue.branch.name} · {queue.service.name}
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
