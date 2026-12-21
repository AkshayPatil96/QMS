'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import type { StaffInvitationPreview } from '@qms/types';
import {
  loginSchema,
  ownerSetupCodePattern,
  staffSetupSchema,
} from '@qms/validation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorNotice, LoadingState } from '@/components/ui';
import { api, ApiError, changeSession } from '@/lib/api';
import { PasswordField, passwordHint, setupEmailKey } from './auth-screens';

const endpoint = '/auth/staff-invitation';

export function StaffInviteScreen() {
  const code = useRef<string | null>(null);
  const [invitation, setInvitation] = useState<{
    preview: StaffInvitationPreview;
    token: string;
  }>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    const controller = new AbortController();
    code.current ??= new URLSearchParams(window.location.hash.slice(1)).get(
      'token',
    );
    // The token stays in the fragment until acceptance, so a reload keeps it.
    const token = code.current;
    void Promise.resolve()
      .then(async () => {
        if (!token || !ownerSetupCodePattern.test(token))
          throw new Error('Open the original staff invitation link again.');
        const preview = await api<StaffInvitationPreview>(
          `${endpoint}/preview`,
          {
            method: 'POST',
            body: { code: token },
            signal: controller.signal,
            refresh: false,
          },
        );
        return { preview, token };
      })
      .then((invite) => {
        if (!controller.signal.aborted) setInvitation(invite);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof ApiError
              ? failure
              : new ApiError(
                  400,
                  'Open the original staff invitation link again.',
                ),
          );
      });
    return () => controller.abort();
  }, []);

  if (!invitation)
    return (
      <div className="auth-card">
        <div className="auth-title">
          <h1>Staff invitation</h1>
        </div>
        {error ? (
          <>
            <ErrorNotice error={error} />
            <Link href="/login">Back to sign in</Link>
          </>
        ) : (
          <LoadingState label="Checking invitation…" />
        )}
      </div>
    );
  const { preview, token } = invitation;
  return preview.account === 'new' ? (
    <NewStaffForm
      code={token}
      preview={preview}
      onExisting={() =>
        setInvitation({ token, preview: { ...preview, account: 'existing' } })
      }
    />
  ) : (
    <ExistingStaffForm code={token} preview={preview} />
  );
}

function NewStaffForm({
  code,
  preview,
  onExisting,
}: {
  code: string;
  preview: StaffInvitationPreview;
  onExisting: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<unknown>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(staffSetupSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      password: '',
      confirmPassword: '',
    },
  });
  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={handleSubmit(async ({ firstName, lastName, password }) => {
        setError(undefined);
        try {
          await api(`${endpoint}/setup`, {
            method: 'POST',
            body: { code, firstName, lastName, password },
            refresh: false,
          });
          window.sessionStorage.setItem(setupEmailKey, preview.email);
          router.replace('/login?setup=complete');
        } catch (failure) {
          if (failure instanceof ApiError && failure.status === 409)
            onExisting();
          else setError(failure);
        }
      })}
    >
      <div className="auth-title">
        <h1>Join {preview.organizationName}</h1>
        <p>Create your QMS account using {preview.email}.</p>
      </div>
      {error != null && <ErrorNotice error={error} />}
      <div className="field">
        <label htmlFor="staff-first-name">First name</label>
        <input
          id="staff-first-name"
          className="input"
          autoComplete="given-name"
          aria-invalid={!!errors.firstName}
          aria-describedby={
            errors.firstName ? 'staff-first-name-error' : undefined
          }
          {...register('firstName')}
        />
        {errors.firstName && (
          <p className="field-error" id="staff-first-name-error">
            {errors.firstName.message}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="staff-last-name">Last name</label>
        <input
          id="staff-last-name"
          className="input"
          autoComplete="family-name"
          aria-invalid={!!errors.lastName}
          aria-describedby={
            errors.lastName ? 'staff-last-name-error' : undefined
          }
          {...register('lastName')}
        />
        {errors.lastName && (
          <p className="field-error" id="staff-last-name-error">
            {errors.lastName.message}
          </p>
        )}
      </div>
      <PasswordField
        label="New password"
        binding={register('password')}
        autoComplete="new-password"
        message={errors.password?.message}
        hint={passwordHint}
      />
      <PasswordField
        label="Confirm password"
        binding={register('confirmPassword')}
        autoComplete="new-password"
        message={errors.confirmPassword?.message}
      />
      <button
        type="submit"
        className="btn btn-primary btn-large"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Setting up…' : 'Set up account'}
      </button>
    </form>
  );
}

function ExistingStaffForm({
  code,
  preview,
}: {
  code: string;
  preview: StaffInvitationPreview;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: preview.email, password: '' },
  });
  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        setError(undefined);
        try {
          await changeSession('/auth/login', values);
          client.clear();
          const { organizationId } = await api<{ organizationId: string }>(
            `${endpoint}/accept`,
            { method: 'POST', body: { code } },
          );
          router.replace(`/dashboard/${organizationId}`);
        } catch (failure) {
          setError(failure);
        }
      })}
    >
      <div className="auth-title">
        <h1>Join {preview.organizationName}</h1>
        <p>Sign in with your QMS password to accept this invitation.</p>
      </div>
      {error != null && <ErrorNotice error={error} />}
      <div className="field">
        <label htmlFor="staff-invite-email">Email address</label>
        <input
          id="staff-invite-email"
          className="input"
          type="email"
          autoComplete="username"
          readOnly
          {...register('email')}
        />
      </div>
      <PasswordField
        label="Password"
        binding={register('password')}
        autoComplete="current-password"
        message={errors.password?.message}
      />
      <button
        type="submit"
        className="btn btn-primary btn-large"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Joining…' : 'Sign in and accept'}
      </button>
    </form>
  );
}
