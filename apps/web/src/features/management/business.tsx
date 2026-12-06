'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BriefcaseBusiness,
  Building2,
  ListChecks,
  Pencil,
  Plus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { emailSchema } from '@qms/validation';
import type {
  Branch,
  BusinessSettings,
  Membership,
  Organization,
  Provider,
  Service,
} from '@qms/types';
import { z } from 'zod';
import { Dialog } from '@/components/dialog';
import {
  RecordForm,
  type Field,
  type FormValues,
} from '@/components/record-form';
import { RecordTable, useCount, type Column } from '@/components/record-table';
import {
  Card,
  EmptyState,
  ErrorNotice,
  ErrorState,
  LoadingState,
  Metric,
  PageHeading,
  StatusBadge,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { api, ApiError, listOptions } from '@/lib/api';
import { canManage, categoryLabels, roleLabels } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import {
  branchFields,
  branchPayload,
  initialValues,
  profileFields,
  profilePayload,
  roleOptions,
  statusField,
  terminologyFields,
} from './fields';

function useTenantPath() {
  const { organization, role } = useWorkspace().membership;
  return {
    apiPath: `/organizations/${organization.id}`,
    href: `/dashboard/${organization.id}`,
    role,
    writable: canManage(role),
    organization,
  };
}

function OrganizationFacts({ org }: { org: Organization }) {
  return (
    <dl className="details detail-grid">
      <div>
        <dt>Business category</dt>
        <dd>{categoryLabels[org.businessCategory]}</dd>
      </div>
      <div>
        <dt>Contact email</dt>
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
    </dl>
  );
}

export function BusinessOverview() {
  const { apiPath, href, organization, writable } = useTenantPath();
  const profile = useQuery({
    queryKey: ['data', apiPath],
    queryFn: ({ signal }) => api<Organization>(apiPath, { signal }),
  });
  const branches = useCount(`${apiPath}/branches`);
  const services = useCount(`${apiPath}/services`);
  const providers = useCount(`${apiPath}/providers`);
  const staff = useCount(`${apiPath}/memberships`, writable);
  const error =
    branches.error ?? services.error ?? providers.error ?? staff.error;
  return (
    <>
      <PageHeading
        title="Business overview"
        description={profile.data?.name ?? organization.name}
      />
      {error && <ErrorNotice error={error} />}
      <div className="metric-grid">
        <Metric
          label="Branches"
          value={branches.data}
          icon={Building2}
          href={`${href}/branches`}
        />
        <Metric
          label="Services"
          value={services.data}
          icon={ListChecks}
          href={`${href}/services`}
        />
        <Metric
          label="Providers"
          value={providers.data}
          icon={BriefcaseBusiness}
          href={`${href}/providers`}
        />
        {writable && (
          <Metric
            label="Staff"
            value={staff.data}
            icon={Users}
            href={`${href}/staff`}
          />
        )}
      </div>
      <Card
        title="Organization details"
        action={
          <Link className="btn" href={`${href}/settings`}>
            View settings
          </Link>
        }
      >
        {profile.isPending ? (
          <LoadingState />
        ) : profile.isError ? (
          <ErrorState
            error={profile.error}
            retry={() => void profile.refetch()}
          />
        ) : (
          <OrganizationFacts org={profile.data} />
        )}
      </Card>
    </>
  );
}

type CatalogProps<T> = {
  path: string;
  title: string;
  singular: string;
  description: string;
  writable: boolean;
  columns: Column<T>[];
  fields: (record: T | null) => Field[];
  payload: (values: FormValues, record: T | null) => unknown;
  mayEdit?: (record: T) => boolean;
  links?: (record: T) => ReactNode;
  createLabel?: string;
};

function Catalog<T extends { id: string }>({
  path,
  title,
  singular,
  description,
  writable,
  columns,
  fields,
  payload,
  mayEdit,
  links,
  createLabel = `Add ${singular}`,
}: CatalogProps<T>) {
  const [record, setRecord] = useState<T | null | undefined>();
  const client = useQueryClient();
  const toast = useToast();
  const visibleFields = record === undefined ? [] : fields(record);
  return (
    <>
      <PageHeading
        title={title}
        description={description}
        action={
          writable && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setRecord(null)}
            >
              <Plus />
              {createLabel}
            </button>
          )
        }
      />
      <RecordTable
        path={path}
        label={title}
        columns={columns}
        action={
          writable || links
            ? (item) => (
                <div className="row">
                  {links?.(item)}
                  {writable && (!mayEdit || mayEdit(item)) && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setRecord(item)}
                    >
                      <Pencil />
                      Edit
                    </button>
                  )}
                </div>
              )
            : undefined
        }
      />
      {record !== undefined && (
        <Dialog
          title={record ? `Edit ${singular}` : createLabel}
          onClose={() => setRecord(undefined)}
        >
          <RecordForm
            groups={[{ fields: visibleFields }]}
            initial={record ? initialValues(visibleFields, record) : {}}
            submitLabel={record ? 'Save changes' : createLabel}
            onCancel={() => setRecord(undefined)}
            onSave={async (values) => {
              await api(record ? `${path}/${record.id}` : path, {
                method: record ? 'PATCH' : 'POST',
                body: payload(values, record),
              });
              setRecord(undefined);
              void client.invalidateQueries({ queryKey: ['data'] });
              toast(
                record
                  ? 'Changes saved'
                  : `${singular.charAt(0).toUpperCase()}${singular.slice(1)} added`,
              );
            }}
          />
        </Dialog>
      )}
    </>
  );
}

const branchColumns: Column<Branch>[] = [
  {
    label: 'Branch',
    cell: (branch) => (
      <>
        <strong>{branch.name}</strong>
        <small className="mono">{branch.slug}</small>
      </>
    ),
  },
  {
    label: 'Location',
    cell: (branch) => (
      <>
        {branch.city}, {branch.state}
        <small>{branch.country}</small>
      </>
    ),
  },
  { label: 'Timezone', cell: (branch) => branch.timezone },
  { label: 'Status', cell: (branch) => <StatusBadge status={branch.status} /> },
];

export function BranchesScreen() {
  const { apiPath, href, writable } = useTenantPath();
  return (
    <Catalog<Branch>
      path={`${apiPath}/branches`}
      title="Branches"
      singular="branch"
      description="Manage the locations where your organization serves customers."
      writable={writable}
      columns={branchColumns}
      fields={(record) =>
        record ? [...branchFields, statusField] : branchFields
      }
      payload={branchPayload}
      links={(branch) => (
        <Link className="btn" href={`${href}/branches/${branch.id}/services`}>
          Services<span className="sr-only"> for {branch.name}</span>
        </Link>
      )}
    />
  );
}

const serviceFields: Field[] = [
  { name: 'name', label: 'Service name', required: true },
  {
    name: 'defaultDurationMinutes',
    label: 'Default duration in minutes',
    type: 'number',
    required: true,
    validation: z
      .string()
      .regex(/^[1-9]\d*$/, 'Enter a positive whole number')
      .refine(
        (value) => Number(value) <= 2_147_483_647,
        'Enter a smaller number',
      ),
  },
  { name: 'description', label: 'Description', type: 'textarea', full: true },
];
const serviceColumns: Column<Service>[] = [
  {
    label: 'Service',
    cell: (service) => (
      <>
        <strong>{service.name}</strong>
        {service.description && <small>{service.description}</small>}
      </>
    ),
  },
  {
    label: 'Default duration',
    cell: (service) => `${service.defaultDurationMinutes} min`,
  },
  {
    label: 'Status',
    cell: (service) => <StatusBadge status={service.status} />,
  },
];

export function ServicesScreen() {
  const { apiPath, writable } = useTenantPath();
  return (
    <Catalog<Service>
      path={`${apiPath}/services`}
      title="Services"
      singular="service"
      description="Define the services your branches can offer."
      writable={writable}
      columns={serviceColumns}
      fields={(record) =>
        record ? [...serviceFields, statusField] : serviceFields
      }
      payload={({ defaultDurationMinutes, description, ...values }) => ({
        ...values,
        defaultDurationMinutes: Number(defaultDurationMinutes),
        description: description || null,
      })}
    />
  );
}

const providerFields: Field[] = [
  { name: 'firstName', label: 'First name', required: true },
  { name: 'lastName', label: 'Last name', required: true },
  { name: 'displayName', label: 'Display name', required: true },
  { name: 'specialization', label: 'Specialization' },
];
const providerColumns: Column<Provider>[] = [
  {
    label: 'Provider',
    cell: (provider) => (
      <>
        <strong>{provider.displayName}</strong>
        {provider.specialization && <small>{provider.specialization}</small>}
      </>
    ),
  },
  {
    label: 'Staff account',
    cell: (provider) => (provider.userId ? 'Linked' : 'Unlinked'),
  },
  {
    label: 'Status',
    cell: (provider) => <StatusBadge status={provider.status} />,
  },
];

export function ProvidersScreen() {
  const { apiPath, href, role, writable } = useTenantPath();
  const { userId } = useWorkspace();
  const staff = useQuery({
    queryKey: ['data', `${apiPath}/memberships`, 'options'],
    enabled: writable,
    queryFn: ({ signal }) =>
      listOptions<Membership>(`${apiPath}/memberships`, signal),
  });
  return (
    <Catalog<Provider>
      path={`${apiPath}/providers`}
      title="Providers"
      singular="provider"
      description="Manage the people who deliver your services and where they work."
      writable={writable}
      columns={providerColumns}
      fields={(record) => {
        const options = (staff.data ?? []).map(({ user }) => ({
          value: user.id,
          label: `${user.firstName} ${user.lastName} (${user.email})`,
        }));
        if (
          record?.userId &&
          !options.some((option) => option.value === record.userId)
        )
          options.push({
            value: record.userId,
            label: 'Current linked account',
          });
        return [
          ...providerFields,
          {
            name: 'userId',
            label: 'Linked staff account',
            full: true,
            options,
            hint: staff.isError
              ? 'Staff accounts could not be loaded.'
              : 'Optional. Link an existing staff membership.',
          },
          ...(record ? [statusField] : []),
        ];
      }}
      payload={({ specialization, userId, ...values }) => ({
        ...values,
        specialization: specialization || null,
        userId: userId || null,
      })}
      links={(provider) =>
        (role !== 'SERVICE_PROVIDER' || provider.userId === userId) && (
          <Link
            className="btn"
            href={`${href}/providers/${provider.id}/assignments`}
          >
            Assignments
            <span className="sr-only"> for {provider.displayName}</span>
          </Link>
        )
      }
    />
  );
}

const memberColumns: Column<Membership>[] = [
  {
    label: 'Staff member',
    cell: ({ user }) => (
      <>
        <strong>
          {user.firstName} {user.lastName}
        </strong>
        <small>{user.email}</small>
      </>
    ),
  },
  { label: 'Role', cell: (member) => roleLabels[member.role] },
  {
    label: 'Membership',
    cell: (member) => <StatusBadge status={member.status} />,
  },
];

export function StaffScreen() {
  const { apiPath, role, writable } = useTenantPath();
  if (!writable)
    return (
      <>
        <PageHeading title="Staff" />
        <Card>
          <EmptyState
            title="Staff management is restricted"
            description="An owner or administrator can manage staff access."
          />
        </Card>
      </>
    );
  const options =
    role === 'OWNER'
      ? roleOptions
      : roleOptions.filter(
          (item) => item.value !== 'OWNER' && item.value !== 'ADMIN',
        );
  const roleField: Field = {
    name: 'role',
    label: 'Role',
    required: true,
    options,
  };
  return (
    <Catalog<Membership>
      path={`${apiPath}/memberships`}
      title="Staff"
      singular="staff member"
      description="Add existing QMS accounts and manage their access to this organization."
      writable
      columns={memberColumns}
      fields={(member) =>
        member
          ? [roleField, statusField]
          : [
              {
                name: 'email',
                label: 'QMS account email',
                type: 'email',
                required: true,
                validation: emailSchema,
              },
              roleField,
            ]
      }
      payload={(values) => values}
      mayEdit={(member) =>
        role === 'OWNER' || (member.role !== 'OWNER' && member.role !== 'ADMIN')
      }
    />
  );
}

const defaultSettings: BusinessSettings = {
  customerLabel: 'Customer',
  providerLabel: 'Provider',
  serviceLabel: 'Service',
  defaultLocale: 'en-IN',
};

export function SettingsScreen() {
  const { apiPath, writable } = useTenantPath();
  const client = useQueryClient();
  const toast = useToast();
  const profile = useQuery({
    queryKey: ['data', apiPath],
    queryFn: ({ signal }) => api<Organization>(apiPath, { signal }),
  });
  const settings = useQuery({
    queryKey: ['data', `${apiPath}/settings`],
    queryFn: async ({ signal }) => {
      try {
        return await api<BusinessSettings>(`${apiPath}/settings`, { signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404)
          return defaultSettings;
        throw error;
      }
    },
  });
  return (
    <>
      <PageHeading
        title="Organization settings"
        description="Manage business information and the terms used in your workspace."
      />
      <Card title="Business information">
        {profile.isPending ? (
          <LoadingState />
        ) : profile.isError ? (
          <ErrorState
            error={profile.error}
            retry={() => void profile.refetch()}
          />
        ) : writable ? (
          <RecordForm
            groups={[{ fields: profileFields }]}
            initial={initialValues(profileFields, profile.data)}
            onSave={async (values) => {
              const updated = await api<Organization>(apiPath, {
                method: 'PATCH',
                body: profilePayload(values),
              });
              client.setQueryData(['data', apiPath], updated);
              void client.invalidateQueries({ queryKey: ['session'] });
              toast('Business information saved');
            }}
          />
        ) : (
          <OrganizationFacts org={profile.data} />
        )}
      </Card>
      <Card title="Terminology and locale">
        {settings.isPending ? (
          <LoadingState />
        ) : settings.isError ? (
          <ErrorState
            error={settings.error}
            retry={() => void settings.refetch()}
          />
        ) : writable ? (
          <RecordForm
            groups={[{ fields: terminologyFields }]}
            initial={initialValues(terminologyFields, settings.data)}
            onSave={async (values) => {
              const updated = await api<BusinessSettings>(
                `${apiPath}/settings`,
                { method: 'PATCH', body: values },
              );
              client.setQueryData(['data', `${apiPath}/settings`], updated);
              toast('Organization settings saved');
            }}
          />
        ) : (
          <dl className="details">
            {terminologyFields.map(({ name, label }) => (
              <div key={name}>
                <dt>{label}</dt>
                <dd>{settings.data[name as keyof BusinessSettings]}</dd>
              </div>
            ))}
          </dl>
        )}
      </Card>
    </>
  );
}
