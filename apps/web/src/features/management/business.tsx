'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { emailSchema } from '@qms/validation';
import type {
  Branch,
  BusinessSettings,
  OrganizationRole,
  Membership,
  Organization,
  Provider,
  Service,
  StaffInvitationResult,
} from '@qms/types';
import { z } from 'zod';
import { Dialog } from '@/components/dialog';
import {
  groupFields,
  RecordForm,
  type Field,
  type FormValues,
} from '@/components/record-form';
import { RecordTable, type Column } from '@/components/record-table';
import {
  Avatar,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
  StatusBadge,
} from '@/components/ui';
import { LinkTabs } from '@/components/kit';
import { useSettings, useWorkspace } from '@/features/auth/workspace';
import { useBranches } from '@/features/auth/branch-scope';
import { useQueueHours } from '@/features/queue/queue-data';
import {
  BookingTab,
  BrandingTab,
  NotificationSettingsTab,
  QrTab,
  SecurityTab,
} from './settings-tabs';
import { api, listOptions } from '@/lib/api';
import {
  canManage,
  categoryLabels,
  formatFee,
  roleDescriptions,
  roleLabels,
} from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { PlanTab, useOwnPlan } from './plan';
import { StaffInvitations } from './staff-invitations';
import {
  branchFields,
  certificateField,
  branchPayload,
  credentialFields,
  initialValues,
  orNull,
  photoField,
  profileFields,
  profilePayload,
  roleOptions,
  splitTranslations,
  statusField,
  terminologyFields,
  translationFields,
  visitFields,
} from './fields';

function useTenantPath() {
  const { membership, terms } = useWorkspace();
  const { organization, role } = membership;
  return {
    terms,
    apiPath: `/organizations/${organization.id}`,
    href: `/dashboard/${organization.id}`,
    role,
    writable: canManage(role),
    organization,
  };
}

const generalFields = [
  ...profileFields,
  ...translationFields('organization', { name: 'Organization name' }),
];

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
  /** Shown instead of the create button when creating is not allowed. */
  createBlocked?: string;
  /** Shown above the form that adds a record. */
  createNote?: string;
  onCreate?: (values: FormValues) => Promise<void>;
  emptyDescription?: string;
  after?: ReactNode;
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
  createBlocked,
  createNote,
  onCreate,
  emptyDescription,
  after,
}: CatalogProps<T>) {
  const [record, setRecord] = useState<T | null | undefined>();
  const client = useQueryClient();
  const toast = useToast();
  const visibleFields = record === undefined ? [] : fields(record);
  const createButton =
    writable && createBlocked ? (
      <span className="small muted">{createBlocked}</span>
    ) : (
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
    );
  return (
    <>
      <PageHeading
        title={title}
        description={description}
        action={createButton}
      />
      <RecordTable
        path={path}
        label={title}
        columns={columns}
        empty={{ description: emptyDescription, action: createButton }}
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
          drawer
          title={record ? `Edit ${singular}` : createLabel}
          description={record ? undefined : createNote}
          onClose={() => setRecord(undefined)}
        >
          <RecordForm
            groups={groupFields(visibleFields)}
            initial={record ? initialValues(visibleFields, record) : {}}
            submitLabel={record ? 'Save changes' : createLabel}
            onCancel={() => setRecord(undefined)}
            onSave={async (values) => {
              if (!record && onCreate) await onCreate(values);
              else
                await api(record ? `${path}/${record.id}` : path, {
                  method: record ? 'PATCH' : 'POST',
                  body: payload(values, record),
                });
              setRecord(undefined);
              void client.invalidateQueries({ queryKey: ['data'] });
              if (record || !onCreate)
                toast(
                  record
                    ? 'Changes saved'
                    : `${singular.charAt(0).toUpperCase()}${singular.slice(1)} added`,
                );
            }}
          />
        </Dialog>
      )}
      {after}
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
  const { apiPath, href, writable, terms, organization } = useTenantPath();
  const { membership, shows } = useWorkspace();
  const plan = useOwnPlan(writable ? organization.id : undefined).data;
  const queueHours = useQueueHours(
    writable && shows('queue') ? organization.id : undefined,
  );
  return (
    <Catalog<Branch>
      path={`${apiPath}/branches`}
      title="Branches"
      singular="branch"
      description={
        shows('queue')
          ? 'Each physical location has its own queues, booking link and display.'
          : `Each physical location has its own ${terms.services.toLowerCase()}, fees and address.`
      }
      emptyDescription="Add your first branch to start serving from a location."
      writable={writable}
      createBlocked={
        membership.allBranches
          ? undefined
          : 'Only staff with access to all branches can add a branch.'
      }
      createNote={
        plan?.extraBranchPricePaise &&
        plan.activeBranches >= plan.includedBranches
          ? `This branch adds ${formatFee(plan.extraBranchPricePaise)} to your monthly total.`
          : undefined
      }
      columns={branchColumns}
      fields={(record) => [
        ...branchFields,
        certificateField(organization.id, record),
        ...visitFields(queueHours(record?.id)),
        ...(record ? [statusField] : []),
        ...branchTranslationFields,
      ]}
      payload={branchPayload}
      links={(branch) => (
        <Link className="btn" href={`${href}/branches/${branch.id}/services`}>
          {terms.services}
          <span className="sr-only"> for {branch.name}</span>
        </Link>
      )}
    />
  );
}

const branchTranslationFields = translationFields('branch', {
  name: 'Branch name',
  addressLine1: 'Address line 1',
  addressLine2: 'Address line 2',
  city: 'City',
});

const serviceFields = (service: string): Field[] => [
  { name: 'name', label: `${service} name`, required: true },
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
  {
    name: 'description',
    label: 'Description',
    type: 'textarea',
    full: true,
    hint: 'Shown on the booking page.',
  },
  ...translationFields('service', {
    name: `${service} name`,
    description: 'Description',
  }),
];
const serviceColumns = (service: string): Column<Service>[] => [
  {
    label: service,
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
  const { apiPath, writable, terms } = useTenantPath();
  const fields = serviceFields(terms.service);
  return (
    <Catalog<Service>
      path={`${apiPath}/services`}
      title={terms.services}
      singular={terms.service.toLowerCase()}
      description={`What ${terms.customers.toLowerCase()} can book. Offer each one at some or all branches.`}
      emptyDescription={`Add a ${terms.service.toLowerCase()} so ${terms.customers.toLowerCase()} have something to book.`}
      writable={writable}
      columns={serviceColumns(terms.service)}
      fields={(record) => (record ? [...fields, statusField] : fields)}
      payload={(values) => {
        const {
          rest: { defaultDurationMinutes, description, ...rest },
          translations,
        } = splitTranslations(values);
        return {
          ...rest,
          translations,
          defaultDurationMinutes: Number(defaultDurationMinutes),
          description: description || null,
        };
      }}
    />
  );
}

const providerFields: Field[] = [
  { name: 'firstName', label: 'First name', required: true },
  { name: 'lastName', label: 'Last name', required: true },
  {
    name: 'displayName',
    label: 'Display name',
    required: true,
    hint: 'Shown to customers and on the TV display.',
  },
  { name: 'specialization', label: 'Specialization' },
  ...credentialFields,
];
const providerTranslationFields = translationFields('provider', {
  displayName: 'Display name',
  qualifications: 'Qualifications',
  specialization: 'Specialization',
});
const providerColumns = (provider: string): Column<Provider>[] => [
  {
    label: provider,
    cell: (item) => (
      <div className="cell-person">
        <Avatar name={item.displayName} />
        <span>
          <strong>{item.displayName}</strong>
          {item.specialization && <small>{item.specialization}</small>}
        </span>
      </div>
    ),
  },
  {
    label: 'Staff account',
    cell: (provider) =>
      provider.userId ? 'Linked' : <span className="muted">Not linked</span>,
  },
  {
    label: 'Status',
    cell: (provider) => <StatusBadge status={provider.status} />,
  },
];

export function ProvidersScreen() {
  const { apiPath, href, role, writable, terms, organization } =
    useTenantPath();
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
      title={terms.providers}
      singular={terms.provider.toLowerCase()}
      description={`People who serve ${terms.customers.toLowerCase()}. A ${terms.provider.toLowerCase()} doesn’t need a staff login.`}
      emptyDescription={`Add a ${terms.provider.toLowerCase()}, then assign them to branches and ${terms.services.toLowerCase()}.`}
      writable={writable}
      columns={providerColumns(terms.provider)}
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
          photoField(organization.id, record),
          {
            name: 'userId',
            label: 'Linked staff account',
            full: true,
            options,
            hint: staff.isError
              ? 'Staff accounts could not be loaded.'
              : `Optional. Link one if this ${terms.provider.toLowerCase()} should sign in to call ${terms.customers.toLowerCase()}.`,
          },
          ...(record ? [statusField] : []),
          ...providerTranslationFields,
        ];
      }}
      payload={(values) => {
        const {
          rest: {
            specialization,
            userId,
            qualifications,
            registrationCouncil,
            registrationNumber,
            photoId,
            ...rest
          },
          translations,
        } = splitTranslations(values);
        return {
          ...rest,
          translations,
          specialization: orNull(specialization),
          qualifications: orNull(qualifications),
          registrationCouncil: orNull(registrationCouncil),
          registrationNumber: orNull(registrationNumber),
          userId: userId || null,
          photoId: photoId || null,
        };
      }}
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
      <div className="cell-person">
        <Avatar name={`${user.firstName} ${user.lastName}`} round />
        <span>
          <strong>
            {user.firstName} {user.lastName}
          </strong>
          <small>{user.email}</small>
        </span>
      </div>
    ),
  },
  { label: 'Role', cell: (member) => roleLabels[member.role] },
  {
    label: 'Membership',
    cell: (member) => <StatusBadge status={member.status} />,
  },
];

export function StaffScreen() {
  const { apiPath, role, writable, organization } = useTenantPath();
  const [invitation, setInvitation] = useState<StaffInvitationResult>();
  const branches = useBranches(writable ? organization.id : undefined).data;
  const branchName = new Map(branches?.map(({ id, name }) => [id, name]));
  const branchLabel = (ids: string[]) =>
    ids.length
      ? ids.map((id) => branchName.get(id) ?? 'Inactive branch').join(', ')
      : 'All branches';
  const columns: Column<Membership>[] = [
    ...memberColumns.slice(0, 2),
    {
      label: 'Branches',
      cell: (member) =>
        branchLabel(member.role === 'OWNER' ? [] : member.branchIds),
    },
    ...memberColumns.slice(2),
  ];
  // With a single branch everyone works there, so the choice is skipped.
  const branchField: Field[] =
    branches && branches.length > 1
      ? [
          {
            name: 'branchIds',
            label: 'Branches',
            type: 'checkboxes',
            full: true,
            options: branches.map(({ id, name }) => ({
              value: id,
              label: name,
            })),
            hint: 'Receptionists need at least one branch. An administrator with none ticked covers every branch.',
            when: (values) => !!values.role && values.role !== 'OWNER',
          },
        ]
      : [];
  const withBranches = ({ branchIds = '', ...values }: FormValues) =>
    branchField.length && values.role !== 'OWNER'
      ? { ...values, branchIds: branchIds.split(',').filter(Boolean) }
      : values;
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
      description="Invite staff and manage their access to this organization."
      emptyDescription="Invite a staff member by email to give them access to this workspace."
      createLabel="Invite staff member"
      onCreate={async (values) =>
        setInvitation(
          await api<StaffInvitationResult>(`${apiPath}/staff-invitations`, {
            method: 'POST',
            body: withBranches(values),
          }),
        )
      }
      after={
        <>
          <StaffInvitations
            path={`${apiPath}/staff-invitations`}
            manager={role}
            branchLabel={branchLabel}
            result={invitation}
            onResult={setInvitation}
          />
          <RoleGuide />
        </>
      }
      writable
      columns={columns}
      fields={(member) =>
        member
          ? [roleField, statusField, ...branchField]
          : [
              {
                name: 'email',
                label: 'Email address',
                type: 'email',
                required: true,
                validation: emailSchema,
              },
              {
                ...roleField,
                options: options.filter(({ value }) => value !== 'OWNER'),
              },
              ...branchField,
            ]
      }
      payload={withBranches}
      mayEdit={(member) =>
        role === 'OWNER' || (member.role !== 'OWNER' && member.role !== 'ADMIN')
      }
    />
  );
}

const roles: OrganizationRole[] = [
  'OWNER',
  'ADMIN',
  'RECEPTIONIST',
  'SERVICE_PROVIDER',
];

function RoleGuide() {
  return (
    <Card title="What each role can do">
      <dl className="role-guide">
        {roles.map((role) => (
          <div key={role}>
            <dt>{roleLabels[role]}</dt>
            <dd>{roleDescriptions[role]}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function SettingsScreen() {
  const { apiPath, writable, organization } = useTenantPath();
  const { shows } = useWorkspace();
  const client = useQueryClient();
  const toast = useToast();
  const profile = useQuery({
    queryKey: ['data', apiPath],
    queryFn: ({ signal }) => api<Organization>(apiPath, { signal }),
  });
  const settings = useSettings(organization.id);
  // Roles that can't change settings only see what they can read or use.
  const allowed = (
    writable
      ? [
          'general',
          'branding',
          'terminology',
          'plan',
          'booking',
          'notifications',
          'security',
          'qr',
        ]
      : ['general', 'terminology', 'security']
  ).filter(shows);
  const asked = useSearchParams().get('tab') ?? 'general';
  const tab = allowed.includes(asked) ? asked : 'general';
  const tabs = [
    ['general', 'General'],
    ['branding', 'Branding'],
    ['terminology', 'Terminology'],
    ['plan', 'Plan'],
    ['booking', 'Booking'],
    ['notifications', 'Notifications'],
    ['security', 'Security'],
    ['qr', 'QR code'],
  ]
    .filter(([key = '']) => allowed.includes(key))
    .map(([key = '', label = '']) => ({
      key,
      label,
      href: `/dashboard/${organization.id}/settings?tab=${key}`,
    }));
  const saveProfile = async (body: object) => {
    const updated = await api<Organization>(apiPath, { method: 'PATCH', body });
    client.setQueryData(['data', apiPath], updated);
    void client.invalidateQueries({ queryKey: ['session'] });
  };
  const Sample = {
    booking: BookingTab,
    notifications: NotificationSettingsTab,
    security: SecurityTab,
    qr: QrTab,
  }[tab];
  return (
    <>
      <PageHeading
        title="Settings"
        description={
          writable
            ? 'Manage business information and the terms used in your workspace.'
            : 'Only an owner or administrator can change these settings. You can change your own password under Security.'
        }
      />
      <LinkTabs label="Settings sections" tabs={tabs} active={tab} />
      {Sample && <Sample />}
      {tab === 'plan' && <PlanTab organizationId={organization.id} />}
      {tab === 'branding' &&
        (profile.isPending ? (
          <LoadingState />
        ) : profile.isError ? (
          <ErrorState
            error={profile.error}
            retry={() => void profile.refetch()}
          />
        ) : (
          <BrandingTab organization={profile.data} onSave={saveProfile} />
        ))}
      {tab === 'general' && (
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
              groups={groupFields(generalFields)}
              initial={initialValues(generalFields, profile.data)}
              onSave={async (values) => {
                if (
                  values.slug !== profile.data.slug &&
                  !window.confirm(
                    `Change your booking link to /c/${String(values.slug)}? Links and QR codes already shared with /c/${profile.data.slug} will stop working.`,
                  )
                )
                  return;
                const { rest, translations } = splitTranslations(values);
                await saveProfile({
                  ...profilePayload(rest),
                  translations,
                });
                toast('Business information saved');
              }}
            />
          ) : (
            <OrganizationFacts org={profile.data} />
          )}
        </Card>
      )}
      {tab === 'terminology' && (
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
      )}
    </>
  );
}
