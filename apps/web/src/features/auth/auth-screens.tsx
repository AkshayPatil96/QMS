'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Building2, Eye, EyeOff, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { useForm, useWatch, type UseFormRegisterReturn } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import {
  loginSchema,
  ownerSetupCodePattern,
  ownerSetupSchema,
} from '@qms/validation';
import { api, ApiError, changeSession } from '@/lib/api';
import { Avatar, ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { defaultWorkspace, sessionOptions, useSession } from './session';
import { categoryLabels, roleLabels } from '@/lib/presentation';

export function PasswordField({
  label,
  binding,
  autoComplete,
  message,
}: {
  label: string;
  binding: UseFormRegisterReturn;
  autoComplete: string;
  message?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input
          id={id}
          className="input"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          aria-required="true"
          aria-invalid={!!message}
          aria-describedby={message ? `${id}-error` : undefined}
          {...binding}
        />
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-controls={id}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {message && (
        <p id={`${id}-error`} className="field-error">
          {message}
        </p>
      )}
    </div>
  );
}

export function LoginScreen({ setupComplete }: { setupComplete: boolean }) {
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });

  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        setError(undefined);
        try {
          await changeSession('/auth/login', values);
          client.clear();
          const session = await client.fetchQuery(sessionOptions);
          if (!session)
            throw new ApiError(
              401,
              'We could not start your session. Check that cookies are enabled and sign in again.',
            );
          router.replace(defaultWorkspace(session));
        } catch (err) {
          setError(
            err instanceof ApiError && err.status === 401 && err.requestId
              ? new ApiError(401, 'Email or password is incorrect.')
              : err,
          );
        }
      })}
    >
      <div className="auth-title">
        <h1>Sign in</h1>
        <p>Use the email your organization added you with.</p>
      </div>
      {setupComplete && (
        <div className="notice notice-success" role="status">
          Your account is ready. Sign in to continue.
        </div>
      )}
      {error != null && <ErrorNotice error={error} />}
      <div className="field">
        <label htmlFor="login-email">Email address</label>
        <input
          id="login-email"
          className="input"
          type="email"
          autoComplete="username"
          aria-required="true"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'login-email-error' : undefined}
          {...register('email')}
        />
        {errors.email && (
          <p id="login-email-error" className="field-error">
            {errors.email.message}
          </p>
        )}
      </div>
      <PasswordField
        label="Password"
        autoComplete="current-password"
        binding={register('password')}
        message={errors.password?.message}
      />
      <button
        type="submit"
        className="btn btn-primary btn-large"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="auth-foot">
        <Link href="/owner-setup">Set up your owner account</Link>
      </p>
    </form>
  );
}

export function OwnerSetupScreen() {
  const router = useRouter();
  const [error, setError] = useState<unknown>();
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({
    resolver: zodResolver(ownerSetupSchema),
    defaultValues: { code: '', password: '', confirmPassword: '' },
  });
  const code = useWatch({ control, name: 'code' });
  const fromLink = !dirtyFields.code && ownerSetupCodePattern.test(code);

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get(
      'token',
    );
    if (!token) return;
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + window.location.search,
    );
    setValue('code', token);
  }, [setValue]);

  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={handleSubmit(async ({ code, password }) => {
        setError(undefined);
        try {
          await api('/auth/owner-setup', {
            method: 'POST',
            body: { code, password },
            refresh: false,
          });
          router.replace('/login?setup=complete');
        } catch (err) {
          setError(err);
        }
      })}
    >
      <div className="auth-title">
        <span className="state-icon">
          <KeyRound />
        </span>
        <h1>Set up your account</h1>
        <p>Choose a password for your QMS owner account.</p>
      </div>
      {error != null && <ErrorNotice error={error} />}
      <div className="field" hidden={fromLink}>
        <label htmlFor="setup-code">Setup code</label>
        <input
          id="setup-code"
          className="input mono"
          type="password"
          autoComplete="one-time-code"
          aria-invalid={!!errors.code}
          aria-describedby="setup-code-help"
          {...register('code')}
        />
        <p
          id="setup-code-help"
          className={errors.code ? 'field-error' : 'field-hint'}
        >
          {errors.code?.message ??
            'Codes expire 24 hours after they are issued.'}
        </p>
      </div>
      <PasswordField
        label="New password"
        autoComplete="new-password"
        binding={register('password')}
        message={errors.password?.message}
      />
      <PasswordField
        label="Confirm password"
        autoComplete="new-password"
        binding={register('confirmPassword')}
        message={errors.confirmPassword?.message}
      />
      <button
        type="submit"
        className="btn btn-primary btn-large"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Saving password…' : 'Save password'}
      </button>
      <p className="auth-foot">
        <Link href="/login">Back to sign in</Link>
      </p>
    </form>
  );
}

export function OrganizationPicker() {
  const router = useRouter();
  const client = useQueryClient();
  const session = useSession();
  const [search, setSearch] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (session.data === null) router.replace('/login');
  }, [router, session.data]);
  if (session.isPending || session.data === null) return <LoadingState />;
  if (session.isError)
    return (
      <ErrorState error={session.error} retry={() => void session.refetch()} />
    );
  const { user, memberships } = session.data;
  const visible = memberships.filter(({ organization }) =>
    organization.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="auth-card">
      <div className="auth-title">
        <h1>Choose an organization</h1>
        <p>
          {memberships.length
            ? 'Select the workspace you want to open.'
            : 'Ask your organization administrator to add you to a workspace.'}
        </p>
      </div>
      {memberships.length > 1 && (
        <div className="field">
          <label htmlFor="organization-search">Search organizations</label>
          <input
            id="organization-search"
            type="search"
            className="input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      )}
      <div className="org-picker">
        {visible.map(({ organization, role }) => (
          <Link
            className="org-option"
            key={organization.id}
            href={`/dashboard/${organization.id}`}
          >
            <Avatar name={organization.name} />
            <span>
              <strong>{organization.name}</strong>
              <small>
                {categoryLabels[organization.businessCategory]} ·{' '}
                {roleLabels[role]}
              </small>
            </span>
            <ArrowRight className="trailing" />
          </Link>
        ))}
      </div>
      {memberships.length > 0 && visible.length === 0 && (
        <p className="muted" role="status">
          No organizations match your search.
        </p>
      )}
      {user.platformRole === 'SUPER_ADMIN' && (
        <Link className="btn" href="/admin/dashboard">
          <Building2 />
          Platform administration
        </Link>
      )}
      {error != null && <ErrorNotice error={error} />}
      <button
        type="button"
        className="btn btn-ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await changeSession('/auth/logout');
            client.clear();
            router.replace('/login');
          } catch (err) {
            setError(err);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  );
}
