'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { walkInFormSchema } from '@qms/validation';
import type { QueueSessionSnapshot, QueueToken } from '@qms/types';
import { CircleCheck, Ticket } from 'lucide-react';
import { useId, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Dialog } from '@/components/dialog';
import { ErrorNotice } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import type { Terms } from '@/lib/presentation';
import { sessionApi, useQueueMutation } from './queue-data';

type WalkIn = z.infer<typeof walkInFormSchema>;

export function WalkInDrawer({
  session,
  service,
  terms,
  intakeAvailable,
  onClose,
}: {
  session: QueueSessionSnapshot;
  service: string;
  terms: Terms;
  intakeAvailable: boolean;
  onClose: () => void;
}) {
  const field = useId();
  const request = useRef<{ input: string; key: string; values: WalkIn }>(null);
  const mutation = useQueueMutation(
    session.organizationId,
    (values: WalkIn) => {
      const body = {
        ...values,
        customerPhone: values.customerPhone || null,
        providerId: values.providerId || null,
      };
      const input = JSON.stringify(body);
      if (input !== request.current?.input)
        request.current = { input, key: crypto.randomUUID(), values };
      return api<QueueToken>(
        `${sessionApi(session.organizationId, session.id)}/tokens`,
        {
          method: 'POST',
          body,
          headers: { 'Idempotency-Key': request.current!.key },
        },
      );
    },
  );
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<WalkIn>({
    resolver: zodResolver(walkInFormSchema),
    defaultValues: {
      customerName: '',
      customerPhone: '',
      providerId: '',
      checkIn: true,
      whatsapp: false,
    },
  });
  const agreed = useWatch({ control, name: 'whatsapp' });
  const uncertain =
    mutation.isError &&
    (!(mutation.error instanceof ApiError) || mutation.error.status >= 500);
  const created = mutation.data;
  return (
    <Dialog
      drawer
      title={created ? 'Token issued' : 'Add walk-in'}
      description={service}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {created ? (
        <div className="stack">
          <div className="token-card">
            <span className="badge badge-success">
              <CircleCheck aria-hidden="true" />{' '}
              {created.checkedInAt ? 'Checked in' : 'Waiting'}
            </span>
            <strong className="token-no md" data-testid="issued-token">
              {created.displayLabel}
            </strong>
            <span>{created.customerName}</span>
            {created.whatsapp && <span>WhatsApp updates are on</span>}
          </div>
          <div className="form-actions">
            <button type="button" className="btn" onClick={onClose}>
              Done
            </button>
            {intakeAvailable && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  request.current = null;
                  mutation.reset();
                  reset();
                }}
              >
                Add another
              </button>
            )}
          </div>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          noValidate
        >
          <fieldset
            className="stack queue-fields"
            disabled={mutation.isPending || uncertain}
          >
            <div className="field">
              <label htmlFor={`${field}-name`}>{terms.customer} name</label>
              <input
                id={`${field}-name`}
                className="input"
                {...register('customerName')}
                aria-invalid={!!errors.customerName}
                aria-describedby={
                  errors.customerName ? `${field}-name-error` : undefined
                }
              />
              {errors.customerName && (
                <span className="small field-error" id={`${field}-name-error`}>
                  {errors.customerName.message}
                </span>
              )}
            </div>
            <div className="field">
              <label htmlFor={`${field}-phone`}>
                Phone number{' '}
                {!agreed && <span className="muted">(optional)</span>}
              </label>
              <input
                id={`${field}-phone`}
                className="input"
                type="tel"
                {...register('customerPhone')}
                aria-invalid={!!errors.customerPhone}
                aria-describedby={
                  errors.customerPhone ? `${field}-phone-error` : undefined
                }
              />
              {errors.customerPhone && (
                <span className="small field-error" id={`${field}-phone-error`}>
                  {errors.customerPhone.message}
                </span>
              )}
            </div>
            {session.whatsapp && (
              <div className="field">
                <label className="check">
                  <input
                    type="checkbox"
                    {...register('whatsapp')}
                    aria-describedby={`${field}-whatsapp`}
                  />
                  {terms.customer} agreed to WhatsApp updates
                </label>
                <p className="field-hint" id={`${field}-whatsapp`}>
                  Ask first. They get up to 3 messages about this token and a
                  link to follow it.
                </p>
              </div>
            )}
            <label className="field">
              <span>{terms.provider}</span>
              <select className="input" {...register('providerId')}>
                <option value="">
                  Any available {terms.provider.toLowerCase()}
                </option>
                {session.eligibleProviders.map(({ id, displayName }) => (
                  <option key={id} value={id}>
                    {displayName}
                  </option>
                ))}
              </select>
            </label>
            <label className="row">
              <input type="checkbox" {...register('checkIn')} /> Check in now
            </label>
          </fieldset>
          {mutation.error && <ErrorNotice error={mutation.error} />}
          {uncertain && (
            <p className="small muted">
              Retry the same request to check whether a token was issued.
            </p>
          )}
          {!intakeAvailable && !uncertain && (
            <p className="small muted">
              This session can’t accept another walk-in right now.
            </p>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="btn"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type={uncertain ? 'button' : 'submit'}
              className="btn btn-primary"
              disabled={mutation.isPending || (!intakeAvailable && !uncertain)}
              onClick={
                uncertain
                  ? () => {
                      if (request.current)
                        mutation.mutate(request.current.values);
                    }
                  : undefined
              }
            >
              <Ticket aria-hidden="true" />
              {mutation.isPending
                ? 'Issuing…'
                : uncertain
                  ? 'Retry issuance'
                  : 'Generate token'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
