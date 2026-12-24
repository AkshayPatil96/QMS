'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { EstablishmentType, Organization, OwnerSetup } from '@qms/types';
import {
  Check,
  CircleCheck,
  Copy,
  Info,
  KeyRound,
  Pencil,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import Link from 'next/link';
import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';
import { ErrorNotice, PageHeading } from '@/components/ui';
import { api } from '@/lib/api';
import {
  categoryForEstablishment,
  establishmentLabels,
  establishmentTerms,
  toSlug,
} from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { SetupLink } from '@/features/auth/setup-link';

type Created = {
  organization: Organization;
  owner: { setupRequired: boolean };
  ownerSetup: OwnerSetup | null;
};
type Values = Record<string, string>;

const steps = ['Business', 'Owner', 'First branch', 'Settings', 'Review'];
const slugPattern = '[a-z0-9]+(-[a-z0-9]+)*';
// Loose browser check; the API normalizes and validates the digits.
const phoneInputPattern = '\\+?[0-9 \\(\\)\\.\\-]{7,24}';
const timezones = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'UTC'];

function Input({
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
  values: Values;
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

function Select({
  label,
  name,
  values,
  options,
}: {
  label: string;
  name: string;
  values: Values;
  options: [value: string, label: string][];
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        className="input"
        id={id}
        name={name}
        defaultValue={values[name] ?? options[0]?.[0]}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

function Notice({
  icon: Icon,
  title,
  tone = '',
  children,
}: {
  icon: typeof Info;
  title: string;
  tone?: string;
  children: ReactNode;
}) {
  return (
    <div className={`alert ${tone} field-full`}>
      <Icon aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}

const type = (d: Values) =>
  (d.establishmentType as EstablishmentType | undefined) ?? 'CLINIC';

function payload(d: Values) {
  return {
    name: d.name,
    slug: d.slug,
    businessCategory: categoryForEstablishment(type(d)),
    timezone: d.timezone || undefined,
    email: d.email,
    phone: d.phone,
    logoUrl: null,
    owner:
      d.ownerMode === 'existing'
        ? { email: d.ownerEmail, mode: 'existing' }
        : {
            email: d.ownerEmail,
            firstName: d.firstName,
            lastName: d.lastName,
            mode: 'new',
          },
    settings: {
      customerLabel: d.customerLabel || undefined,
      providerLabel: d.providerLabel || undefined,
      serviceLabel: d.serviceLabel || undefined,
      defaultLocale: d.locale || undefined,
    },
    branch: {
      name: d.branchName,
      slug: toSlug(d.branchName ?? '') || 'main',
      addressLine1: d.addressLine1,
      addressLine2: d.addressLine2 || null,
      city: d.city,
      state: d.state,
      postalCode: d.postalCode,
      country: d.country || undefined,
      phone: d.branchPhone || null,
      timezone: d.timezone || undefined,
      establishmentType: type(d),
    },
    // Every new clinic starts with free tokens until this form can set a plan.
    subscription: { features: [{ feature: 'TOKENS', pricePaise: 0 }] },
  };
}

export function CreateOrganization() {
  const client = useQueryClient();
  const toast = useToast();
  const heading = useRef<HTMLHeadingElement>(null);
  const slugInput = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState(0);
  // Furthest step reached, so editing an earlier step doesn't lock later ones.
  const [reached, setReached] = useState(0);
  const [d, setD] = useState<Values>({
    establishmentType: 'CLINIC',
    ownerMode: 'new',
    branchName: 'Main Branch',
    country: 'India',
  });
  const [problem, setProblem] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ result: Created; values: Values }>();

  const terms = establishmentTerms[type(d)];
  const label = (key: string, fallback: string) => d[key] ?? fallback;
  const collect = (form: HTMLFormElement | null) =>
    form ? { ...d, ...(Object.fromEntries(new FormData(form)) as Values) } : d;
  const go = (next: number, form: HTMLFormElement | null) => {
    setD(collect(form));
    setProblem('');
    setError(undefined);
    setStep(next);
    setReached((value) => Math.max(value, next));
    window.requestAnimationFrame(() => heading.current?.focus());
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const bad = [
      ...form.querySelectorAll<HTMLInputElement>('input,select'),
    ].find((input) => !input.checkValidity());
    if (bad) {
      const name = form.querySelector(`label[for="${bad.id}"]`)?.textContent;
      setProblem(`Check “${name ?? bad.name}”: ${bad.validationMessage}`);
      bad.focus();
      return;
    }
    const values = collect(form);
    const last = steps.length - 1;
    if (step < last) return go(reached === last ? last : step + 1, form);
    setBusy(true);
    setError(undefined);
    try {
      const result = await api<Created>('/admin/organizations', {
        method: 'POST',
        body: payload(values),
      });
      void client.invalidateQueries({ queryKey: ['data'] });
      toast('Organization created');
      setCreated({ result, values });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (created)
    return (
      <Ready
        {...created}
        onAgain={() => {
          setCreated(undefined);
          setD({
            establishmentType: 'CLINIC',
            ownerMode: 'new',
            branchName: 'Main Branch',
            country: 'India',
          });
          setStep(0);
          setReached(0);
        }}
      />
    );

  const existing = d.ownerMode === 'existing';
  const panes = [
    <div className="form-grid" key="business">
      <Input
        label="Business name"
        name="name"
        values={d}
        required
        autoFocus
        onChange={(e) => {
          if (!d.slugTouched && slugInput.current)
            slugInput.current.value = toSlug(e.target.value);
        }}
      />
      <Select
        label="Establishment type"
        name="establishmentType"
        values={d}
        options={Object.entries(establishmentLabels)}
      />
      <Input
        label="Slug"
        name="slug"
        values={d}
        addon="/c/"
        className="input mono"
        required
        pattern={slugPattern}
        maxLength={80}
        ref={slugInput}
        hint="Lowercase letters, numbers and hyphens. Used in the booking link."
        onChange={() => setD((v) => ({ ...v, slugTouched: '1' }))}
      />
      <Select
        label="Timezone"
        name="timezone"
        values={d}
        options={timezones.map((zone) => [zone, zone])}
      />
      <Input
        label="Contact email"
        name="email"
        type="email"
        values={d}
        required
      />
      <Input
        label="Phone number"
        name="phone"
        type="tel"
        values={d}
        required
        pattern={phoneInputPattern}
        hint="7–15 digits. Spaces and dashes are fine."
      />
    </div>,
    <div className="stack" key="owner">
      <div className="seg" role="group" aria-label="Owner account">
        {(
          [
            ['new', 'Create new account'],
            ['existing', 'Use existing user'],
          ] as const
        ).map(([mode, text]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={d.ownerMode === mode}
            onClick={(e) =>
              setD({ ...collect(e.currentTarget.form), ownerMode: mode })
            }
          >
            {text}
          </button>
        ))}
      </div>
      {existing ? (
        <div className="form-grid">
          <Input
            label="Owner’s email"
            name="ownerEmail"
            type="email"
            values={d}
            required
            full
            hint="The person must already have a QMS account."
          />
          <Notice
            icon={UserCheck}
            title="Their account stays as it is"
            tone="alert-info"
          >
            They’re added as owner and can switch to this organization next time
            they sign in. Their password and other businesses don’t change.
          </Notice>
        </div>
      ) : (
        <div className="form-grid">
          <Input label="First name" name="firstName" values={d} required />
          <Input label="Last name" name="lastName" values={d} required />
          <Input
            label="Email"
            name="ownerEmail"
            type="email"
            values={d}
            required
            full
          />
          <Notice icon={KeyRound} title="Secure setup">
            After creating, you’ll get a single-use setup link to share
            privately. The owner chooses their own password. No passwords are
            emailed or shown to you.
          </Notice>
        </div>
      )}
    </div>,
    <div className="form-grid" key="branch">
      <Input label="Branch name" name="branchName" values={d} required />
      <Input
        label="Phone number"
        name="branchPhone"
        type="tel"
        values={d}
        pattern={phoneInputPattern}
      />
      <Input label="Address" name="addressLine1" values={d} required full />
      <Input label="Address line 2" name="addressLine2" values={d} full />
      <Input label="City" name="city" values={d} required />
      <Input label="State" name="state" values={d} required />
      <Input
        label="Postal code"
        name="postalCode"
        inputMode="numeric"
        values={d}
        required
      />
      <Input label="Country" name="country" values={d} required />
    </div>,
    <div className="stack" key="settings">
      <p className="small muted">
        Defaults for {establishmentLabels[type(d)].toLowerCase()}. The owner can
        change these later.
      </p>
      <div className="form-grid">
        <Input
          label="Customer label"
          name="customerLabel"
          values={{ customerLabel: label('customerLabel', terms[0]) }}
        />
        <Input
          label="Provider label"
          name="providerLabel"
          values={{ providerLabel: label('providerLabel', terms[1]) }}
        />
        <Input
          label="Service label"
          name="serviceLabel"
          values={{ serviceLabel: label('serviceLabel', terms[2]) }}
        />
        <Select
          label="Default language"
          name="locale"
          values={d}
          options={[
            ['en-IN', 'English'],
            ['hi-IN', 'हिन्दी (Hindi)'],
            ['mr-IN', 'मराठी (Marathi)'],
          ]}
        />
        <Notice icon={Info} title="Saved with the organization">
          The owner can change these later in Settings → Terminology. Screens
          are in English for now; the language is kept for translated pages.
        </Notice>
      </div>
    </div>,
    <div className="grid-2" key="review">
      {(
        [
          [
            'Business',
            0,
            [
              ['Name', d.name],
              ['Type', establishmentLabels[type(d)]],
              ['Slug', d.slug],
              ['Contact', d.email],
              ['Phone', d.phone],
              ['Timezone', d.timezone || 'Asia/Kolkata'],
            ],
          ],
          [
            'Owner',
            1,
            [
              ['Account', existing ? 'Existing user' : 'New account'],
              ['Name', existing ? '—' : [d.firstName, d.lastName].join(' ')],
              ['Email', d.ownerEmail],
            ],
          ],
          [
            'First branch',
            2,
            [
              ['Name', d.branchName],
              [
                'Address',
                [d.addressLine1, d.city, d.state, d.postalCode]
                  .filter(Boolean)
                  .join(', '),
              ],
              ['Country', d.country],
            ],
          ],
          [
            'Settings',
            3,
            [
              [
                'Labels',
                [
                  label('customerLabel', terms[0]),
                  label('providerLabel', terms[1]),
                  label('serviceLabel', terms[2]),
                ].join(', '),
              ],
              [
                'Language',
                { 'en-IN': 'English', 'hi-IN': 'Hindi', 'mr-IN': 'Marathi' }[
                  d.locale ?? 'en-IN'
                ],
              ],
            ],
          ],
        ] as [string, number, [string, string | undefined][]][]
      ).map(([title, target, rows]) => (
        <section className="card" key={title}>
          <header className="card-header">
            <h3>{title}</h3>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => go(target, null)}
            >
              <Pencil />
              Edit
            </button>
          </header>
          <dl className="card-body review-list">
            {rows.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <Notice icon={ShieldCheck} title="Created in one step">
        The organization, owner and branch are saved together. If anything
        fails, nothing is created.
      </Notice>
    </div>,
  ];

  return (
    <>
      <PageHeading
        title="Onboard organization"
        description="Set up a business, its owner and its first branch."
        back={{ href: '/admin/organizations', label: 'Organizations' }}
      />
      <div className="wizard">
        <ol className="card wizard-steps" aria-label="Onboarding steps">
          {steps.map((name, i) => (
            <li key={name}>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={i > reached}
                aria-current={i === step ? 'step' : undefined}
                onClick={() =>
                  go(
                    i,
                    document.querySelector<HTMLFormElement>('#onboard-form'),
                  )
                }
              >
                <span
                  className={`step-num ${i < reached && i !== step ? 'done' : ''}`}
                >
                  {i < reached && i !== step ? (
                    <Check aria-hidden="true" />
                  ) : (
                    i + 1
                  )}
                </span>
                {name}
              </button>
            </li>
          ))}
        </ol>
        <form className="card" id="onboard-form" noValidate onSubmit={submit}>
          <header className="card-header">
            <div>
              <h2 ref={heading} tabIndex={-1}>
                {steps[step]}
              </h2>
              <p>
                Step {step + 1} of {steps.length}
              </p>
            </div>
          </header>
          <div className="card-body stack">
            {panes[step]}
            {problem && (
              <p className="field-error" role="alert">
                {problem}
              </p>
            )}
            {error != null && <ErrorNotice error={error} />}
          </div>
          <footer className="card-footer form-actions">
            {step ? (
              <button
                type="button"
                className="btn"
                onClick={(e) => go(step - 1, e.currentTarget.form)}
              >
                Back
              </button>
            ) : (
              <Link className="btn" href="/admin/organizations">
                Cancel
              </Link>
            )}
            <button className="btn btn-primary" disabled={busy}>
              {busy
                ? 'Creating…'
                : step === steps.length - 1
                  ? 'Create organization'
                  : reached === steps.length - 1
                    ? 'Save and review'
                    : 'Continue'}
            </button>
          </footer>
        </form>
      </div>
    </>
  );
}

function Ready({
  result,
  values,
  onAgain,
}: {
  result: Created;
  values: Values;
  onAgain: () => void;
}) {
  const toast = useToast();
  const { organization, owner, ownerSetup } = result;
  const booking = `${window.location.origin}/c/${organization.slug}`;
  return (
    <div
      className="card card-body stack"
      style={{ maxWidth: 640, margin: '24px auto', width: '100%' }}
    >
      <span className="badge badge-success" style={{ justifySelf: 'start' }}>
        <CircleCheck aria-hidden="true" />
        Organization created
      </span>
      <h1>{organization.name} is ready</h1>
      <dl className="grid-2 review-list">
        <div>
          <dt>Organization</dt>
          <dd>{organization.name}</dd>
        </div>
        <div>
          <dt>Booking URL</dt>
          <dd className="mono">{booking.replace(/^https?:\/\//, '')}</dd>
        </div>
      </dl>
      {ownerSetup ? (
        <div className="stack-small">
          <h2>Owner setup instructions</h2>
          <ol
            className="small"
            style={{
              margin: 0,
              paddingLeft: '1.2em',
              listStyle: 'decimal',
              lineHeight: 1.8,
            }}
          >
            <li>
              Share this link with {values.firstName || 'the owner'} privately,
              by phone or in person.
            </li>
            <li>They open it and sign in with {values.ownerEmail}.</li>
            <li>They choose a password. The link works once.</li>
          </ol>
          <SetupLink setup={ownerSetup} />
        </div>
      ) : (
        <div className="alert alert-info">
          <UserCheck aria-hidden="true" />
          <div>
            <strong>{values.ownerEmail} was added as owner</strong>
            <p>
              {owner.setupRequired
                ? 'They already have a pending setup. Open the organization to issue a new link.'
                : 'They can switch to this organization next time they sign in.'}
            </p>
          </div>
        </div>
      )}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <Link
          className="btn btn-primary"
          href={`/admin/organizations/${organization.id}`}
        >
          Open organization details
        </Link>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            await navigator.clipboard.writeText(booking);
            toast('Booking URL copied');
          }}
        >
          <Copy />
          Copy booking URL
        </button>
        <button type="button" className="btn btn-ghost" onClick={onAgain}>
          Onboard another
        </button>
      </div>
    </div>
  );
}
