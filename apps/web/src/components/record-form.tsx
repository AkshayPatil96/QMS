'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import type { MediaKind } from '@qms/types';
import { MediaInput, type MediaPreview } from '@/components/media-input';
import { ErrorNotice } from '@/components/ui';
import { HoursInput, type HoursSource } from '@/components/weekly-hours';

export type Option = { value: string; label: string };
export type Field = {
  name: string;
  label: string;
  // A checkbox list keeps its choices as one comma-separated value, and weekly
  // hours are JSON.
  type?:
    | 'email'
    | 'tel'
    | 'url'
    | 'number'
    | 'date'
    | 'textarea'
    | 'checkboxes'
    | 'hours'
    | 'file';
  required?: boolean;
  full?: boolean;
  hint?: string;
  options?: Option[];
  validation?: z.ZodString;
  /** For a file field: the value is the id of the uploaded file. */
  media?: { kind: MediaKind; organizationId: string; preview?: MediaPreview };
  /** For an hours field: schedules it can be filled from. */
  copyFrom?: HoursSource[];
  /** Language of the value, such as mr for a Marathi translation. */
  lang?: string;
  /** Section title; fields with the same group render together. */
  group?: string;
  // Fills this field from another one until the user edits it, e.g. a slug from a name.
  derivedFrom?: { field: string; transform: (value: string) => string };
  // Shows the field only while the current values match.
  when?: (values: Partial<FormValues>) => boolean;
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
    setValue,
    clearErrors,
    getFieldState,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(
      fields.map(({ name }) => [name, initial[name] ?? '']),
    ),
  });
  const current = useWatch({ control });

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
            {fields
              .filter((field) => !field.when || field.when(current))
              .map((field) => {
                const controlId = `${id}-${field.name}`;
                const message = errors[field.name]?.message;
                const registered = register(field.name);
                const dependents = fields.filter(
                  ({ name, derivedFrom }) =>
                    derivedFrom?.field === field.name && !initial[name],
                );
                const props = {
                  id: controlId,
                  'aria-invalid': !!message,
                  'aria-required': field.required || undefined,
                  lang: field.lang,
                  'aria-describedby':
                    message || field.hint ? `${controlId}-help` : undefined,
                  ...registered,
                  onChange: async (event: { target: { value: string } }) => {
                    await registered.onChange(event);
                    for (const dependent of dependents)
                      if (!getFieldState(dependent.name).isDirty)
                        setValue(
                          dependent.name,
                          dependent.derivedFrom?.transform(
                            event.target.value,
                          ) ?? '',
                        );
                  },
                };
                const chosen = (current[field.name] ?? '')
                  .split(',')
                  .filter(Boolean);
                return (
                  <div
                    className={`field ${field.full ? 'field-full' : ''}`}
                    key={field.name}
                  >
                    {field.type === 'checkboxes' || field.type === 'hours' ? (
                      <span className="field-label" id={`${controlId}-label`}>
                        {field.label}
                      </span>
                    ) : (
                      <label htmlFor={controlId}>{field.label}</label>
                    )}
                    {field.type === 'checkboxes' ? (
                      <div
                        className="check-list"
                        role="group"
                        aria-labelledby={`${controlId}-label`}
                        aria-describedby={props['aria-describedby']}
                      >
                        {field.options?.map(({ value, label }) => (
                          <label className="check" key={value}>
                            <input
                              type="checkbox"
                              checked={chosen.includes(value)}
                              onChange={(event) =>
                                setValue(
                                  field.name,
                                  (event.target.checked
                                    ? [...chosen, value]
                                    : chosen.filter((item) => item !== value)
                                  ).join(','),
                                  { shouldDirty: true },
                                )
                              }
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    ) : field.type === 'hours' ? (
                      <HoursInput
                        value={current[field.name] ?? ''}
                        labelledBy={`${controlId}-label`}
                        describedBy={props['aria-describedby']}
                        error={message}
                        copyFrom={field.copyFrom}
                        onChange={(value) => {
                          setValue(field.name, value, { shouldDirty: true });
                          clearErrors(field.name);
                        }}
                      />
                    ) : field.options ? (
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
                    ) : field.type === 'file' && field.media ? (
                      <MediaInput
                        id={controlId}
                        {...field.media}
                        value={current[field.name] ?? ''}
                        describedBy={props['aria-describedby']}
                        onChange={(value) =>
                          setValue(field.name, value, { shouldDirty: true })
                        }
                      />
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

// Splits a flat field list into form sections by each field's group.
export function groupFields(fields: Field[]) {
  const groups = new Map<string | undefined, Field[]>();
  for (const field of fields)
    groups.set(field.group, [...(groups.get(field.group) ?? []), field]);
  return [...groups].map(([title, fields]) => ({ title, fields }));
}
