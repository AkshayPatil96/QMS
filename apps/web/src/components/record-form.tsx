'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ErrorNotice } from '@/components/ui';

export type Option = { value: string; label: string };
export type Field = {
  name: string;
  label: string;
  type?: 'email' | 'tel' | 'url' | 'number' | 'textarea';
  required?: boolean;
  full?: boolean;
  hint?: string;
  options?: Option[];
  validation?: z.ZodString;
};
export type FormValues = Record<string, string>;

export function RecordForm({
  groups,
  initial = {},
  submitLabel = 'Save changes',
  onSave,
  onCancel,
}: {
  groups: { title?: string; fields: Field[] }[];
  initial?: FormValues;
  submitLabel?: string;
  onSave: (values: FormValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const id = useId();
  const [error, setError] = useState<unknown>();
  const fields = groups.flatMap((group) => group.fields);
  const schema = z.object(
    Object.fromEntries(
      fields.map(({ name, validation, required, label, type }) => {
        const value = z.string().trim();
        const fallback =
          type === 'email'
            ? value.email('Enter a valid email address')
            : type === 'url'
              ? value.url('Enter a valid URL')
              : value;
        return [
          name,
          validation ??
            (required
              ? fallback.min(1, `Enter ${label.toLowerCase()}`)
              : z.union([z.literal(''), fallback])),
        ];
      }),
    ),
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(
      fields.map(({ name }) => [name, initial[name] ?? '']),
    ),
  });

  async function submit(values: FormValues) {
    setError(undefined);
    try {
      await onSave(values);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form className="stack" noValidate onSubmit={handleSubmit(submit)}>
      {groups.map(({ title, fields }, groupIndex) => (
        <fieldset
          key={title ?? groupIndex}
          className="form-section"
          disabled={isSubmitting}
        >
          {title && <legend>{title}</legend>}
          <div className="form-grid">
            {fields.map((field) => {
              const controlId = `${id}-${field.name}`;
              const message = errors[field.name]?.message;
              const props = {
                id: controlId,
                'aria-invalid': !!message,
                'aria-required': field.required || undefined,
                'aria-describedby':
                  message || field.hint ? `${controlId}-help` : undefined,
                ...register(field.name),
              };
              return (
                <div
                  className={`field ${field.full ? 'field-full' : ''}`}
                  key={field.name}
                >
                  <label htmlFor={controlId}>{field.label}</label>
                  {field.options ? (
                    <select className="input" {...props}>
                      <option value="">
                        {field.required
                          ? `Select ${field.label.toLowerCase()}`
                          : 'None'}
                      </option>
                      {field.options.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea className="input" rows={3} {...props} />
                  ) : (
                    <input
                      className="input"
                      type={field.type ?? 'text'}
                      {...props}
                    />
                  )}
                  {(message || field.hint) && (
                    <p
                      id={`${controlId}-help`}
                      className={message ? 'field-error' : 'field-hint'}
                    >
                      {message || field.hint}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
      {error != null && <ErrorNotice error={error} />}
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
