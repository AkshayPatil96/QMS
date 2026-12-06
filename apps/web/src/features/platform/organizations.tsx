'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Organization, OrganizationDetail, OwnerSetup } from '@qms/types';
import { Building2, Check, CircleOff, Copy, Plus } from 'lucide-react';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { emailSchema } from '@qms/validation';
import { Dialog } from '@/components/dialog';
import {
  RecordForm,
  type Field,
  type FormValues,
} from '@/components/record-form';
import { RecordTable, useCount, type Column } from '@/components/record-table';
import {
  Avatar,
  Card,
  EmptyState,
  ErrorNotice,
  ErrorState,
  LoadingState,
  Metric,
  PageHeading,
  StatusBadge,
} from '@/components/ui';
import { api } from '@/lib/api';
import { categoryLabels, dateLabel } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import {
  branchFields,
  branchPayload,
  initialValues,
  profileFields,
  profilePayload,
} from '@/features/management/fields';

const endpoint = '/admin/organizations';
const createLink = (
  <Link href="/admin/organizations/new" className="btn btn-primary">
    <Plus />
    Create organization
  </Link>
);
const columns: Column<Organization>[] = [
  {
    label: 'Organization',
    cell: (org) => (
      <div className="row">
        <Avatar name={org.name} />
        <span>
          <Link className="text-link" href={`${endpoint}/${org.id}`}>
            <strong>{org.name}</strong>
          </Link>
          <small className="mono">{org.slug}</small>
        </span>
      </div>
    ),
  },
  { label: 'Category', cell: (org) => categoryLabels[org.businessCategory] },
  { label: 'Status', cell: (org) => <StatusBadge status={org.status} /> },
  { label: 'Created', cell: (org) => dateLabel(org.createdAt) },
];

export function PlatformOverview() {
  const active = useCount(`${endpoint}?status=ACTIVE`);
  const inactive = useCount(`${endpoint}?status=INACTIVE`);
  const error = active.error ?? inactive.error;
  const total =
    active.data !== undefined && inactive.data !== undefined
      ? active.data + inactive.data
      : undefined;
  return (
    <>
      <PageHeading
        title="Platform overview"
        description="Create organizations and manage their access to QMS."
        action={createLink}
      />
      {error && <ErrorNotice error={error} />}
      <div className="metric-grid">
        <Metric
          label="Organizations"
          icon={Building2}
          value={total}
          href={endpoint}
        />
        <Metric label="Active organizations" icon={Check} value={active.data} />
        <Metric
          label="Inactive organizations"
          icon={CircleOff}
          value={inactive.data}
        />
      </div>
      <div className="stack-small">
        <div className="row justify-between">
          <h2>Recent organizations</h2>
          <Link className="text-link" href={endpoint}>
            View all organizations
          </Link>
        </div>
        <RecordTable
          path={endpoint}
          label="Organizations"
          columns={columns}
          statusFilter={false}
        />
      </div>
    </>
  );
}

export function PlatformOrganizations() {
  return (
    <>
      <PageHeading
        title="Organizations"
        description="View, onboard and update the organizations on your platform."
        action={createLink}
      />
      <RecordTable path={endpoint} label="Organizations" columns={columns} />
    </>
  );
}

function SetupLink({ setup }: { setup: OwnerSetup }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [manual, setManual] = useState(false);
  const link = new URL('/owner-setup', window.location.origin);
  link.hash = new URLSearchParams({ token: setup.code }).toString();
  return (
    <div className="stack-small">
      <p>
        Share this single-use link privately with the owner. It expires{' '}
        {new Date(setup.expiresAt).toLocaleString()}.
      </p>
      <div className="field">
        <label htmlFor={id}>Owner setup link</label>
        <input
          className="input mono"
          id={id}
          value={link.toString()}
          ref={input}
          readOnly
        />
      </div>
      <button
        type="button"
        className="btn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link.toString());
            setManual(false);
            toast('Setup link copied');
          } catch {
            input.current?.select();
            setManual(true);
          }
        }}
      >
        <Copy />
        Copy setup link
      </button>
      {manual && (
        <p className="field-hint" role="status">
          The link is selected. Copy it using your device’s copy command.
        </p>
      )}
    </div>
  );
}

const ownerFields: Field[] = [
  {
    name: 'ownerEmail',
    label: 'Owner email',
    type: 'email',
    required: true,
    validation: emailSchema,
    full: true,
  },
  {
    name: 'ownerFirstName',
    label: 'Owner first name',
    hint: 'Required for a new owner account',
  },
  {
    name: 'ownerLastName',
    label: 'Owner last name',
    hint: 'Required for a new owner account',
  },
];

type CreatedOrganization = {
  organization: Organization;
  owner: { setupRequired: boolean };
  ownerSetup: OwnerSetup | null;
};

export function CreateOrganization() {
  const [created, setCreated] = useState<CreatedOrganization>();
  const client = useQueryClient();
  const toast = useToast();
  const submit = async (values: FormValues) => {
    const profile = Object.fromEntries(
      profileFields.map(({ name }) => [name, values[name] ?? '']),
    );
    const branch = Object.fromEntries(
      branchFields.map(({ name }) => [name, values[`branch_${name}`] ?? '']),
    );
    const result = await api<CreatedOrganization>(endpoint, {
      method: 'POST',
      body: {
        ...profilePayload(profile),
        owner: {
          email: values.ownerEmail,
          firstName: values.ownerFirstName || undefined,
          lastName: values.ownerLastName || undefined,
        },
        branch: branchPayload(branch),
      },
    });
    setCreated(result);
    void client.invalidateQueries({ queryKey: ['data'] });
    toast('Organization created');
  };

  return (
    <>
      <PageHeading
        title={created ? 'Organization created' : 'Create organization'}
        description={
          created
            ? created.organization.name
            : 'Add the business, its first owner and its initial branch.'
        }
        back={{ href: endpoint, label: 'Organizations' }}
      />
      <Card title={created ? 'Owner access' : 'Organization setup'}>
        {created ? (
          <div className="stack">
            {created.ownerSetup ? (
              <SetupLink setup={created.ownerSetup} />
            ) : (
              <p>
                {created.owner.setupRequired
                  ? 'The owner already has a pending setup. Open the organization to generate a replacement link.'
                  : 'The owner can sign in with their existing QMS account.'}
              </p>
            )}
            <Link
              className="btn btn-primary"
              href={`${endpoint}/${created.organization.id}`}
            >
              View organization
            </Link>
          </div>
        ) : (
          <RecordForm
            onSave={submit}
            submitLabel="Create organization"
            groups={[
              { title: 'Business information', fields: profileFields },
              { title: 'Owner account', fields: ownerFields },
              {
                title: 'Initial branch',
                fields: branchFields.map((field) => ({
                  ...field,
                  name: `branch_${field.name}`,
                })),
              },
            ]}
          />
        )}
      </Card>
    </>
  );
}

export function PlatformOrganizationDetail({ id }: { id: string }) {
  const path = `${endpoint}/${id}`;
  const query = useQuery({
    queryKey: ['data', path],
    queryFn: ({ signal }) => api<OrganizationDetail>(path, { signal }),
  });
  const client = useQueryClient();
  const toast = useToast();
  const [dialog, setDialog] = useState<'edit' | 'status'>();
  const [replacement, setReplacement] = useState<OwnerSetup>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  if (query.isPending) return <LoadingState label="Loading organization…" />;
  if (query.isError)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  const org = query.data;
  const branch = org.branches[0];
  const verb = org.status === 'ACTIVE' ? 'Deactivate' : 'Activate';

  async function updateProfile(values: FormValues) {
    await api(path, { method: 'PATCH', body: profilePayload(values) });
    await client.invalidateQueries({ queryKey: ['data'] });
    setDialog(undefined);
    toast('Organization updated');
  }

  return (
    <>
      <PageHeading
        title={org.name}
        description={categoryLabels[org.businessCategory]}
        back={{ href: endpoint, label: 'Organizations' }}
        action={
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setError(undefined);
                setDialog('edit');
              }}
            >
              Edit organization
            </button>
            <button
              type="button"
              className={`btn ${org.status === 'ACTIVE' ? 'btn-danger' : ''}`}
              onClick={() => {
                setError(undefined);
                setDialog('status');
              }}
            >
              {verb} organization
            </button>
          </div>
        }
      />
      <div className="detail-grid">
        <Card
          title="Organization details"
          action={<StatusBadge status={org.status} />}
        >
          <dl className="details">
            <div>
              <dt>Slug</dt>
              <dd className="mono">{org.slug}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{org.email}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{org.phone}</dd>
            </div>
            <div>
              <dt>Timezone</dt>
              <dd>{org.timezone}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{dateLabel(org.createdAt)}</dd>
            </div>
          </dl>
        </Card>
        <Card title="Initial branch">
          {branch ? (
            <dl className="details">
              <div>
                <dt>Name</dt>
                <dd>{branch.name}</dd>
              </div>
              <div>
                <dt>Address</dt>
                <dd>
                  {branch.addressLine1}, {branch.city}, {branch.state}{' '}
                  {branch.postalCode}
                </dd>
              </div>
              <div>
                <dt>Timezone</dt>
                <dd>{branch.timezone}</dd>
              </div>
            </dl>
          ) : (
            <EmptyState title="No branch has been created" />
          )}
        </Card>
      </div>
      <Card title="Owners">
        <div className="stack">
          {!org.memberships.length && (
            <EmptyState title="No owners to display" />
          )}
          {org.memberships.map(({ id: membershipId, user }) => (
            <div className="row justify-between" key={membershipId}>
              <div className="row">
                <Avatar name={`${user.firstName} ${user.lastName}`} />
                <div>
                  <strong>
                    {user.firstName} {user.lastName}
                  </strong>
                  <p className="muted">{user.email}</p>
                </div>
              </div>
              {user.status === 'ACTIVE' ? (
                <StatusBadge status="ACTIVE" />
              ) : (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(undefined);
                    setReplacement(undefined);
                    try {
                      setReplacement(
                        await api<OwnerSetup>(
                          `${path}/owners/${membershipId}/setup-token`,
                          { method: 'POST' },
                        ),
                      );
                    } catch (err) {
                      setError(err);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Generate replacement link
                </button>
              )}
            </div>
          ))}
          {!dialog && error != null && <ErrorNotice error={error} />}
          {replacement && <SetupLink setup={replacement} />}
        </div>
      </Card>
      {dialog === 'edit' && (
        <Dialog title="Edit organization" onClose={() => setDialog(undefined)}>
          <RecordForm
            groups={[{ fields: profileFields }]}
            initial={initialValues(profileFields, org)}
            onSave={updateProfile}
            onCancel={() => setDialog(undefined)}
          />
        </Dialog>
      )}
      {dialog === 'status' && (
        <Dialog
          title={`${verb} organization`}
          description={
            org.status === 'ACTIVE'
              ? 'Staff access will be suspended until the organization is activated again.'
              : 'Active staff memberships will regain access to this organization.'
          }
          onClose={() => setDialog(undefined)}
        >
          <div className="stack">
            {error != null && <ErrorNotice error={error} />}
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setDialog(undefined)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(undefined);
                  try {
                    await api(`${path}/status`, {
                      method: 'PATCH',
                      body: {
                        status: org.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                      },
                    });
                    await client.invalidateQueries({ queryKey: ['data'] });
                    setDialog(undefined);
                    toast('Organization status updated');
                  } catch (err) {
                    setError(err);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Saving…' : verb}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
