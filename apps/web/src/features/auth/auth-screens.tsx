'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Building2, Eye, EyeOff, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { useForm, useWatch, type UseFormRegisterReturn } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import {
  forgotPasswordSchema,
  loginSchema,
  ownerSetupCodePattern,
  ownerSetupSchema,
  staffPasswordLimits,
} from '@qms/validation';
import { api, ApiError, changeSession } from '@/lib/api';
import { Avatar, ErrorNotice, ErrorState, LoadingState } from '@/components/ui';
import { defaultWorkspace, sessionOptions, useSession } from './session';
import { categoryLabels, roleLabels } from '@/lib/presentation';

export const passwordHint = `At least ${staffPasswordLimits.minimum} characters. Avoid common passwords and your email address.`;

export function PasswordField({
  label,
  binding,
  autoComplete,
  message,
  hint,
}: {
  label: string;
  binding: UseFormRegisterReturn;
  autoComplete: string;
  message?: string;
  hint?: string;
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
          aria-describedby={
            message ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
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
      {message ? (
        <p id={`${id}-error`} className="field-error">
          {message}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="field-hint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export const setupEmailKey = 'qms-setup-email';

export function LoginScreen({
  setupComplete,
  resetComplete,
}: {
  setupComplete: boolean;
  resetComplete?: boolean;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const existing = useSession();
  const [error, setError] = useState<unknown>();
  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });
  useEffect(() => {
    if (existing.data) router.replace(defaultWorkspace(existing.data));
  }, [existing.data, router]);
  // Account setup leaves the email here so the person only types a password.
  useEffect(() => {
    const email = window.sessionStorage.getItem(setupEmailKey);
    if (!email) return;
    window.sessionStorage.removeItem(setupEmailKey);
    setValue('email', email);
    setFocus('password');
  }, [setValue, setFocus]);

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
      {resetComplete && (
        <div className="notice notice-success" role="status">
          Your password was changed. Sign in with your new password.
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
      <p className="auth-foot" style={{ marginTop: 0, textAlign: 'right' }}>
        <Link href="/forgot-password">Forgot password?</Link>
      </p>
      <button
        type="submit"
        className="btn btn-primary btn-large"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Signing in…' : 'Sign in'}
      </button>
      {!setupComplete && (
        <p className="auth-foot">
          <Link href="/owner-setup">Set up your owner account</Link>
        </p>
      )}
    </form>
  );
}

export function OwnerSetupScreen({
  mode = 'setup',
}: {
  mode?: 'setup' | 'reset';
}) {
  const reset = mode === 'reset';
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
    // The token stays in the fragment until setup succeeds, so a reload keeps it.
    // Fragments are never sent to servers, and the page sets no-referrer.
    if (token) setValue('code', token);
  }, [setValue]);

  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={handleSubmit(async ({ code, password }) => {
        setError(undefined);
        try {
          const result = await api<{ email: string } | undefined>(
            reset ? '/auth/password-reset' : '/auth/owner-setup',
            { method: 'POST', body: { code, password }, refresh: false },
          );
          if (result?.email)
            window.sessionStorage.setItem(setupEmailKey, result.email);
          router.replace(
            reset ? '/login?reset=complete' : '/login?setup=complete',
          );
        } catch (err) {
          setError(err);
        }
      })}
    >
      <div className="auth-title">
        <span className="state-icon">
          <KeyRound />
        </span>
        <h1>{reset ? 'Choose a new password' : 'Set up your account'}</h1>
        <p>
          {reset
            ? 'Enter a new password for your QMS account. You’ll be signed out everywhere else.'
            : 'Choose a password for your QMS owner account.'}
        </p>
      </div>
      {error != null && <ErrorNotice error={error} />}
      <div className="field" hidden={fromLink}>
        <label htmlFor="setup-code">
          {reset ? 'Reset code' : 'Setup code'}
        </label>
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
            (reset
              ? 'Reset links expire 1 hour after they are sent.'
              : 'Codes expire 24 hours after they are issued.')}
        </p>
      </div>
      <PasswordField
        label="New password"
        autoComplete="new-password"
        binding={register('password')}
        message={errors.password?.message}
        hint={passwordHint}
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
      {session.data.suspended.map(({ organization }) => (
        <p className="muted" key={organization.id} role="status">
          <strong>{organization.name}</strong> is suspended. Contact the
          platform administrator to restore access.
        </p>
      ))}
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

export function ForgotPasswordScreen() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={handleSubmit(async ({ email }) => {
        setError(undefined);
        try {
          await api('/auth/password-reset/request', {
            method: 'POST',
            body: { email },
            refresh: false,
          });
          setSent(true);
        } catch (err) {
          setError(err);
        }
      })}
    >
      <div className="auth-title">
        <span className="state-icon">
          <KeyRound />
        </span>
        <h1>Reset your password</h1>
        <p>We’ll email you a link to choose a new password.</p>
      </div>
      {sent ? (
        <div className="notice notice-success" role="status">
          If an account uses that email, a reset link is on its way. The link
          expires in 1 hour.
        </div>
      ) : (
        <>
          {error != null && <ErrorNotice error={error} />}
          <div className="field">
            <label htmlFor="forgot-email">Email address</label>
            <input
              id="forgot-email"
              className="input"
              type="email"
              autoComplete="username"
              aria-required="true"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'forgot-email-error' : undefined}
              {...register('email')}
            />
            {errors.email && (
              <p id="forgot-email-error" className="field-error">
                {errors.email.message}
              </p>
            )}
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-large"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Sending…' : 'Send reset link'}
          </button>
        </>
      )}
      <p className="auth-foot">
        <Link href="/login">Back to sign in</Link>
      </p>
    </form>
  );
}
