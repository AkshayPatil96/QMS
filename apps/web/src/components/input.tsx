import { useId, type InputHTMLAttributes, type Ref } from 'react';

/** A labelled native input that starts with its value from `values`. */
export function Input({
  label,
  name,
  values,
  hint,
  full,
  addon,
  ...props
}: {
  label: string;
  name: string;
  values: Record<string, string>;
  hint?: string;
  full?: boolean;
  addon?: string;
  ref?: Ref<HTMLInputElement>;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const input = (
    <input
      className="input"
      id={id}
      name={name}
      defaultValue={values[name] ?? ''}
      aria-describedby={hint ? `${id}-hint` : undefined}
      {...props}
    />
  );
  return (
    <div className={`field ${full ? 'field-full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {addon ? (
        <div className="input-group">
          <span className="addon">{addon}</span>
          {input}
        </div>
      ) : (
        input
      )}
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
