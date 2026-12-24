'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { changePasswordSchema } from '@qms/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink, Laptop, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import type { BusinessSettings, Organization } from '@qms/types';
import {
  FilePicker,
  mediaAccept,
  uploadErrorMessage,
  uploadMedia,
} from '@/components/media-input';
import { ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { PasswordField, passwordHint } from '@/features/auth/auth-screens';
import { api } from '@/lib/api';
import { dateTimeLabel, rateCardHref } from '@/lib/presentation';
import { brandStyle } from '@/lib/utils';
import { BookingShareButton } from '@/features/queue/booking-share';
import { useQueues } from '@/features/queue/queue-data';
import { useSettings, useWorkspace } from '@/features/auth/workspace';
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
  error,
  full,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  full?: boolean;
  children: (id: string, describedBy?: string) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={`field ${full ? 'field-full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id, note ? `${id}-note` : undefined)}
      {note && (
        <p id={`${id}-note`} className={error ? 'field-error' : 'field-hint'}>
          {note}
        </p>
      )}
    </div>
  );
}

function DoctorPhotosCard({
  organizationId,
  onSaved,
}: {
  organizationId: string;
  onSaved: () => void;
}) {
  const path = `/organizations/${organizationId}/settings`;
  const client = useQueryClient();
  const toast = useToast();
  const settings = useSettings(organizationId);
  const save = useMutation({
    mutationFn: (showDoctorPhotos: boolean) =>
      api<BusinessSettings>(path, {
        method: 'PATCH',
        body: { showDoctorPhotos },
      }),
    onSuccess: (updated) => {
      client.setQueryData(['data', path], updated);
      toast(
        updated.showDoctorPhotos
          ? 'Doctor photos are now shown to patients'
          : 'Doctor photos are now hidden from patients',
      );
      onSaved();
    },
  });
  const error = settings.error ?? save.error;
  return (
    <Section title="Doctor photos">
      <div className="field-full stack-small">
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={
              save.isPending
                ? save.variables
                : !!settings.data?.showDoctorPhotos
            }
            disabled={!settings.data || save.isPending}
            onChange={(event) => save.mutate(event.target.checked)}
          />{' '}
          Show doctor photos on public pages
        </label>
        <p className="small muted">
          Off unless you turn it on. The National Medical Commission’s
          advertising guidelines do not allow a doctor’s photo where it promotes
          the doctor. If you show photos, keep them plain and ask each doctor
          first.
        </p>
        {error && <ErrorNotice error={error} />}
      </div>
    </Section>
  );
}

const hexColor = /^#[0-9a-f]{6}$/i;
const defaultBrand = '#4f46e5';
type Branding = { logoUrl: string | null; brandColor: string | null };

export function BrandingTab({
  organization,
  onSave,
}: {
  organization: Organization;
  onSave: (branding: Branding) => Promise<void>;
}) {
  const toast = useToast();
  const [color, setColor] = useState(organization.brandColor ?? '');
  const [logo, setLogo] = useState(organization.logoUrl ?? '');
  const [logoFailed, setLogoFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  // Reloads the preview once the saved branding is live.
  const [version, setVersion] = useState(0);
  const colorError =
    color && !hexColor.test(color)
      ? 'Enter a hex colour such as #0F766E'
      : undefined;
  const logoError =
    logo && !/^https?:\/\/\S+$/i.test(logo.trim())
      ? 'Enter a link that starts with https://'
      : undefined;
  const changed =
    color !== (organization.brandColor ?? '') ||
    logo !== (organization.logoUrl ?? '');
  const { shows } = useWorkspace();
  // Without queues there is nothing to book, so the rate card is the page
  // patients see.
  const page = shows('booking')
    ? { name: 'Booking', path: `/c/${organization.slug}` }
    : { name: 'Rate card', path: rateCardHref(organization.slug, {}) };
  const bookingPath = page.path;
  const booking =
    typeof window === 'undefined'
      ? bookingPath
      : `${window.location.origin}${bookingPath}`;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (colorError || logoError) return;
    setError(undefined);
    setSaving(true);
    try {
      await onSave({
        brandColor: color.toLowerCase() || null,
        logoUrl: logo.trim() || null,
      });
      setVersion((value) => value + 1);
      toast('Branding saved');
    } catch (caught) {
      setError(caught);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid-2">
      <form noValidate onSubmit={save}>
        <Section
          title="Branding"
          description={
            shows('booking')
              ? 'Used on your booking page, tracking page and TV screens.'
              : 'Used on your public pages.'
          }
        >
          <Field
            label="Brand colour"
            hint="Button text switches between white and dark so it stays readable."
            error={colorError}
            full
          >
            {(id, describedBy) => (
              <div className="row wrap">
                <input
                  type="color"
                  aria-label="Pick brand colour"
                  value={
                    hexColor.test(color) ? color.toLowerCase() : defaultBrand
                  }
                  onChange={(event) => setColor(event.target.value)}
                  style={{ width: 44, height: 36 }}
                />
                <input
                  id={id}
                  className="input mono"
                  value={color}
                  placeholder="Default"
                  maxLength={7}
                  aria-invalid={!!colorError}
                  aria-describedby={describedBy}
                  onChange={(event) => setColor(event.target.value.trim())}
                  style={{ width: 120 }}
                />
                <span
                  className="btn btn-primary"
                  aria-hidden="true"
                  style={brandStyle(colorError ? null : color)}
                >
                  Get token
                </span>
                {color && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setColor('')}
                  >
                    Use default
                  </button>
                )}
              </div>
            )}
          </Field>
          <Field
            label="Logo link"
            hint="A link to a square image, or upload one below. Leave empty to show your initials."
            error={logoError}
            full
          >
            {(id, describedBy) => (
              <div className="row">
                <input
                  id={id}
                  className="input grow"
                  type="url"
                  value={logo}
                  placeholder="https://example.com/logo.png"
                  aria-invalid={!!logoError}
                  aria-describedby={describedBy}
                  onChange={(event) => {
                    setLogo(event.target.value);
                    setLogoFailed(false);
                  }}
                />
                {logo && !logoError && !logoFailed && (
                  // eslint-disable-next-line @next/next/no-img-element -- logos are arbitrary external URLs
                  <img
                    className="cx-logo"
                    src={logo.trim()}
                    alt="Logo preview"
                    onError={() => setLogoFailed(true)}
                  />
                )}
              </div>
            )}
          </Field>
          <Field
            label="Upload a logo"
            hint="JPEG, PNG or WEBP up to 5 MB. Fills the logo link; save to use it."
            error={uploadError}
            full
          >
            {(id, describedBy) => (
              <FilePicker
                id={id}
                accept={mediaAccept('LOGO')}
                describedBy={describedBy}
                busy={uploading}
                image
                replacing={!!logo}
                onFile={async (file) => {
                  setUploadError(undefined);
                  setUploading(true);
                  try {
                    const asset = await uploadMedia(
                      organization.id,
                      'LOGO',
                      file,
                    );
                    setLogo(asset.url ?? '');
                    setLogoFailed(false);
                  } catch (caught) {
                    setUploadError(uploadErrorMessage(caught));
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            )}
          </Field>
          {uploading && (
            <p className="sr-only" role="status">
              Uploading…
            </p>
          )}
          {logoFailed && (
            <p className="field-full field-error" role="status">
              This image didn’t load. Check that the link opens the image
              itself, not a page that shows it.
            </p>
          )}
          <div className="field field-full">
            <span className="strong small">{page.name} link</span>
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
                onClick={async () => {
                  await navigator.clipboard.writeText(booking);
                  toast('Link copied');
                }}
              >
                <Copy />
                Copy
              </button>
            </div>
          </div>
          {!!error && (
            <div className="field-full">
              <ErrorNotice error={error} />
            </div>
          )}
          <div
            className="field-full row"
            style={{ justifyContent: 'flex-end' }}
          >
            <button
              className="btn btn-primary"
              disabled={!changed || saving || uploading}
            >
              {saving ? 'Saving…' : 'Save branding'}
            </button>
          </div>
        </Section>
      </form>
      <section className="card">
        <header className="card-header">
          <h2>{page.name} preview</h2>
          <Link className="btn btn-sm" href={bookingPath} target="_blank">
            <ExternalLink />
            Open
          </Link>
        </header>
        <div className="card-body">
          <iframe
            key={version}
            src={bookingPath}
            title={`${page.name} preview`}
            style={{
              width: '100%',
              height: 420,
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
            }}
          />
        </div>
      </section>
      <DoctorPhotosCard
        organizationId={organization.id}
        onSaved={() => setVersion((value) => value + 1)}
      />
    </div>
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
  const { membership } = useWorkspace();
  return (
    <Section title="Notifications">
      <p className="muted">Try queue updates with a fictional token.</p>
      <div className="field-full">
        <Link
          className="btn"
          href={`/dashboard/${membership.organization.id}/notifications`}
        >
          <MessageCircle aria-hidden="true" />
          Open WhatsApp demo
        </Link>
      </div>
    </Section>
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
  const branches = [
    ...new Map(
      published?.map(({ branch }) => [branch.id, branch] as const),
    ).values(),
  ];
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
          [
            ...(branches.length > 1 ? branches : []).map((branch) => (
              <div className="row wrap" key={branch.id}>
                <div className="grow">
                  <strong>{branch.name}</strong>
                  <p className="small muted">
                    Every online queue at this branch
                  </p>
                </div>
                <BookingShareButton
                  slug={organization.slug}
                  target={{ branchSlug: branch.slug }}
                  name={`Every online queue at ${branch.name}`}
                />
              </div>
            )),
            ...published.map((queue) => (
              <div className="row wrap" key={queue.id}>
                <div className="grow">
                  <strong>{queue.name}</strong>
                  <p className="small muted">
                    {queue.branch.name} · {queue.service.name}
                  </p>
                </div>
                <BookingShareButton
                  slug={organization.slug}
                  target={{ queueId: queue.id }}
                  name={queue.name}
                />
              </div>
            )),
          ]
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
