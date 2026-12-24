'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Branch,
  BranchService,
  ProviderAssignment,
  ProviderDetails,
  Service,
} from '@qms/types';
import { paiseToRupees, rupeesToPaise } from '@qms/validation';
import { Plus } from 'lucide-react';
import { z } from 'zod';
import { useId, useState } from 'react';
import { Dialog } from '@/components/dialog';
import {
  groupFields,
  RecordForm,
  type Field,
  type FormValues,
} from '@/components/record-form';
import { RecordTable, type Column } from '@/components/record-table';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
  StatusBadge,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { api, listOptions } from '@/lib/api';
import { useQueueHours } from '@/features/queue/queue-data';
import { canManage, formatFee, hoursSummary } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import {
  hoursField,
  hoursValue,
  initialValues,
  orNull,
  splitTranslations,
  statusField,
  translationFields,
} from './fields';

function useOptions<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: ['data', path, 'options'],
    enabled,
    queryFn: ({ signal }) => listOptions<T>(path, signal),
  });
}

const feeField = (label: string, hint: string): Field => ({
  name: 'fee',
  label,
  hint,
  validation: z
    .string()
    .trim()
    .refine(
      (value) => !value || rupeesToPaise(value) !== null,
      'Enter rupees up to 10,00,000 with at most 2 decimals, such as 500 or 499.50',
    ),
});
const feeNoteFields: Field[] = [
  {
    name: 'feeNote',
    label: 'Fee note',
    validation: z.string().trim().max(120),
    hint: 'Optional, such as Per session or Starting from.',
  },
  ...translationFields('branchService', { feeNote: 'Fee note' }),
];
const feeInitial = (feePaise: number | null) =>
  feePaise === null ? '' : paiseToRupees(feePaise);
const feePayload = (fee = '') => (fee.trim() ? rupeesToPaise(fee) : null);
const feeCell = (feePaise: number | null, empty: string) => {
  const fee = formatFee(feePaise);
  return fee ? <span>{fee}</span> : <span className="muted">{empty}</span>;
};

function useSetAssignment() {
  const client = useQueryClient();
  const toast = useToast();
  return async (path: string, body: object, message = 'Assignment saved') => {
    await api(path, { method: 'PUT', body });
    void client.invalidateQueries({ queryKey: ['data'] });
    toast(message);
  };
}

const offeringsColumns = (service: string): Column<BranchService>[] => [
  { label: service, cell: ({ service }) => <strong>{service.name}</strong> },
  {
    label: 'Default duration',
    cell: ({ service }) => `${service.defaultDurationMinutes} min`,
  },
  {
    label: 'Fee',
    cell: ({ feePaise, feeNote }) => (
      <>
        {feeCell(feePaise, 'Not set')}
        {feeNote && <small>{feeNote}</small>}
      </>
    ),
  },
  {
    label: 'Assignment',
    cell: ({ status }) => <StatusBadge status={status} />,
  },
];
const offeringFields = [
  statusField,
  feeField('Fee (₹)', 'Leave empty to hide the fee. Enter 0 for free.'),
  ...feeNoteFields,
];
const offeringPayload = (values: FormValues) => {
  const {
    rest: { status, fee, feeNote },
    translations,
  } = splitTranslations(values);
  return {
    status,
    feePaise: feePayload(fee),
    feeNote: orNull(feeNote),
    translations,
  };
};

export function BranchOfferingsScreen({ branchId }: { branchId: string }) {
  const { membership, terms } = useWorkspace();
  const { organization, role } = membership;
  const base = `/organizations/${organization.id}`;
  const branchPath = `${base}/branches/${branchId}`;
  const path = `${branchPath}/services`;
  const writable = canManage(role);
  const [editing, setEditing] = useState<BranchService | null | undefined>();
  const branch = useQuery({
    queryKey: ['data', branchPath],
    queryFn: ({ signal }) => api<Branch>(branchPath, { signal }),
  });
  const services = useOptions<Service>(
    `${base}/services?status=ACTIVE&sortBy=name&sortOrder=asc`,
    editing === null,
  );
  const save = useSetAssignment();

  if (branch.isPending) return <LoadingState />;
  if (branch.isError)
    return (
      <ErrorState error={branch.error} retry={() => void branch.refetch()} />
    );

  const serviceField: Field = {
    name: 'serviceId',
    label: terms.service,
    required: true,
    options: (services.data ?? []).map((service) => ({
      value: service.id,
      label: service.name,
    })),
  };
  return (
    <>
      <PageHeading
        title={`Branch ${terms.services.toLowerCase()}`}
        description={branch.data.name}
        back={{
          href: `/dashboard/${organization.id}/branches`,
          label: 'Branches',
        }}
        action={
          writable && (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setEditing(null)}
            >
              <Plus />
              Assign {terms.service.toLowerCase()}
            </button>
          )
        }
      />
      <RecordTable
        path={path}
        label={`Assigned ${terms.services.toLowerCase()}`}
        columns={offeringsColumns(terms.service)}
        action={
          writable
            ? (record) => (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditing(record)}
                >
                  Edit
                </button>
              )
            : undefined
        }
      />
      {editing !== undefined && (
        <Dialog
          title={
            editing
              ? `Update ${editing.service.name}`
              : `Assign ${terms.service.toLowerCase()} to branch`
          }
          onClose={() => setEditing(undefined)}
        >
          {editing ? (
            <RecordForm
              groups={groupFields(offeringFields)}
              initial={{
                ...initialValues(offeringFields, editing),
                fee: feeInitial(editing.feePaise),
              }}
              onCancel={() => setEditing(undefined)}
              onSave={async (values) => {
                await save(
                  `${path}/${editing.serviceId}`,
                  offeringPayload(values),
                );
                setEditing(undefined);
              }}
            />
          ) : services.isPending ? (
            <LoadingState />
          ) : services.isError ? (
            <ErrorState
              error={services.error}
              retry={() => void services.refetch()}
            />
          ) : services.data.length === 0 ? (
            <EmptyState
              title={`No active ${terms.services.toLowerCase()}`}
              description={`Create or activate a ${terms.service.toLowerCase()} before assigning it to this branch.`}
            />
          ) : (
            <RecordForm
              groups={groupFields([serviceField, ...offeringFields])}
              initial={{ status: 'ACTIVE' }}
              submitLabel={`Assign ${terms.service.toLowerCase()}`}
              onCancel={() => setEditing(undefined)}
              onSave={async (values) => {
                await save(
                  `${path}/${values.serviceId}`,
                  offeringPayload(values),
                );
                setEditing(undefined);
              }}
            />
          )}
        </Dialog>
      )}
    </>
  );
}

const doctorFeeFields = [
  statusField,
  feeField(
    'Own fee (₹)',
    'Optional. Leave empty to charge the branch fee for this service.',
  ),
];
const doctorFeePayload = ({ status, fee }: FormValues) => ({
  status,
  feePaise: feePayload(fee),
});

function NewProviderAssignment({
  base,
  branches,
  submit,
  cancel,
}: {
  base: string;
  branches: Branch[];
  submit: (branchId: string, values: FormValues) => Promise<void>;
  cancel: () => void;
}) {
  const { terms } = useWorkspace();
  const inputId = useId();
  const [branchId, setBranchId] = useState('');
  const query = useOptions<BranchService>(
    `${base}/branches/${branchId}/services?status=ACTIVE`,
    !!branchId,
  );
  const services = query.data?.filter(
    ({ service }) => service.status === 'ACTIVE',
  );
  if (!branches.length)
    return (
      <EmptyState
        title="No active branches"
        description={`Create or activate a branch to add a ${terms.provider.toLowerCase()} assignment.`}
      />
    );
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={inputId}>Branch</label>
        <select
          className="input"
          id={inputId}
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
        >
          <option value="">Select branch</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      </div>
      {branchId &&
        (query.isPending ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : !services?.length ? (
          <EmptyState
            title={`No active branch ${terms.services.toLowerCase()}`}
            description={`Assign an active ${terms.service.toLowerCase()} to this branch first.`}
          />
        ) : (
          <RecordForm
            key={branchId}
            initial={{ status: 'ACTIVE' }}
            submitLabel={`Assign ${terms.provider.toLowerCase()}`}
            groups={[
              {
                fields: [
                  {
                    name: 'serviceId',
                    label: terms.service,
                    required: true,
                    options: services.map(({ service }) => ({
                      value: service.id,
                      label: service.name,
                    })),
                  },
                  ...doctorFeeFields,
                ],
              },
            ]}
            onCancel={cancel}
            onSave={(values) => submit(branchId, values)}
          />
        ))}
      {(!branchId || query.isPending || !services?.length) && (
        <div className="form-actions">
          <button type="button" className="btn" onClick={cancel}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

/** When patients can see this doctor at each branch they work at. */
function ProviderTimings({
  path,
  provider,
  branches,
}: {
  path: string;
  provider: ProviderDetails;
  branches: Branch[];
}) {
  const { membership, terms, shows } = useWorkspace();
  const writable = canManage(membership.role);
  const [editing, setEditing] = useState<Branch>();
  const assignments = useOptions<ProviderAssignment>(
    `${path}/assignments?status=ACTIVE`,
  );
  const queueHours = useQueueHours(
    editing && shows('queue') ? membership.organization.id : undefined,
  );
  const save = useSetAssignment();
  const hoursAt = (branchId: string) =>
    provider.branchHours.find((row) => row.branchId === branchId)
      ?.weeklyHours ?? null;
  const places = branches.filter(({ id }) =>
    assignments.data?.some(({ branchId }) => branchId === id),
  );
  if (!places.length) return null;
  const fields = editing
    ? [
        hoursField(
          'Timings',
          'With no hours on any day, no timings are shown.',
          [
            ...(editing.weeklyHours
              ? [{ label: 'Branch opening hours', hours: editing.weeklyHours }]
              : []),
            ...queueHours(editing.id),
          ],
        ),
      ]
    : [];
  return (
    <Card
      title="Timings"
      description={`When ${terms.customers.toLowerCase()} can see ${provider.displayName}. Shown on your public pages; queues keep their own hours.`}
    >
      <ul className="timing-list">
        {places.map((branch) => {
          const hours = hoursAt(branch.id);
          return (
            <li key={branch.id} className="row wrap">
              <div className="grow">
                <strong>{branch.name}</strong>
                {hours ? (
                  hoursSummary(hours).map((row) => (
                    <p className="small" key={row.days}>
                      {row.days}: {row.hours}
                    </p>
                  ))
                ) : (
                  <p className="small muted">Not given</p>
                )}
              </div>
              {writable && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setEditing(branch)}
                >
                  Edit timings
                  <span className="sr-only"> at {branch.name}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {editing && (
        <Dialog
          drawer
          title={`Timings at ${editing.name}`}
          description={provider.displayName}
          onClose={() => setEditing(undefined)}
        >
          <RecordForm
            groups={[{ fields }]}
            initial={initialValues(fields, {
              weeklyHours: hoursAt(editing.id),
            })}
            onCancel={() => setEditing(undefined)}
            onSave={async ({ weeklyHours }) => {
              await save(
                `${path}/branches/${editing.id}/hours`,
                { weeklyHours: hoursValue(weeklyHours) },
                'Timings saved',
              );
              setEditing(undefined);
            }}
          />
        </Dialog>
      )}
    </Card>
  );
}

export function ProviderAssignmentsScreen({
  providerId,
}: {
  providerId: string;
}) {
  const { membership, terms } = useWorkspace();
  const { organization, role } = membership;
  const base = `/organizations/${organization.id}`;
  const providerPath = `${base}/providers/${providerId}`;
  const path = `${providerPath}/assignments`;
  const writable = canManage(role);
  const [editing, setEditing] = useState<
    ProviderAssignment | null | undefined
  >();
  const provider = useQuery({
    queryKey: ['data', providerPath],
    queryFn: ({ signal }) => api<ProviderDetails>(providerPath, { signal }),
  });
  const branches = useOptions<Branch>(
    `${base}/branches?sortBy=name&sortOrder=asc`,
  );
  const services = useOptions<Service>(`${base}/services`);
  const save = useSetAssignment();
  const columns: Column<ProviderAssignment>[] = [
    {
      label: 'Branch',
      cell: (item) =>
        branches.isPending ? (
          <span className="skeleton" style={{ width: '60%' }} />
        ) : (
          (branches.data?.find((branch) => branch.id === item.branchId)?.name ??
          'Unknown branch')
        ),
    },
    {
      label: terms.service,
      cell: (item) =>
        services.isPending ? (
          <span className="skeleton" style={{ width: '60%' }} />
        ) : (
          (services.data?.find((service) => service.id === item.serviceId)
            ?.name ?? `Unknown ${terms.service.toLowerCase()}`)
        ),
    },
    {
      label: `${terms.provider} fee`,
      cell: (item) => feeCell(item.feePaise, 'Branch fee'),
    },
    {
      label: 'Assignment',
      cell: (item) => <StatusBadge status={item.status} />,
    },
  ];

  if (provider.isPending) return <LoadingState />;
  if (provider.isError)
    return (
      <ErrorState
        error={provider.error}
        retry={() => void provider.refetch()}
      />
    );
  const lookupError = branches.error ?? services.error;
  return (
    <>
      <PageHeading
        title={`${terms.provider} assignments and timings`}
        description={provider.data.displayName}
        back={{
          href: `/dashboard/${organization.id}/providers`,
          label: terms.providers,
        }}
        action={
          writable && (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setEditing(null)}
            >
              <Plus />
              Assign {terms.provider.toLowerCase()}
            </button>
          )
        }
      />
      {lookupError && (
        <ErrorState
          error={lookupError}
          retry={() => {
            void branches.refetch();
            void services.refetch();
          }}
        />
      )}
      <RecordTable
        path={path}
        label={`${terms.provider} assignments`}
        columns={columns}
        action={
          writable
            ? (record) => (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditing(record)}
                >
                  Edit
                </button>
              )
            : undefined
        }
      />
      <ProviderTimings
        path={providerPath}
        provider={provider.data}
        branches={branches.data ?? []}
      />
      {editing !== undefined && (
        <Dialog
          title={
            editing
              ? 'Update assignment'
              : `Assign ${terms.provider.toLowerCase()}`
          }
          description={
            editing
              ? undefined
              : `Choose an active branch and one of its offered ${terms.services.toLowerCase()}.`
          }
          onClose={() => setEditing(undefined)}
        >
          {editing ? (
            <RecordForm
              groups={[{ fields: doctorFeeFields }]}
              initial={{
                status: editing.status,
                fee: feeInitial(editing.feePaise),
              }}
              onCancel={() => setEditing(undefined)}
              onSave={async (values) => {
                await save(
                  `${path}/${editing.branchId}/${editing.serviceId}`,
                  doctorFeePayload(values),
                );
                setEditing(undefined);
              }}
            />
          ) : branches.isPending ? (
            <LoadingState />
          ) : branches.isError ? (
            <ErrorState
              error={branches.error}
              retry={() => void branches.refetch()}
            />
          ) : (
            <NewProviderAssignment
              base={base}
              branches={branches.data.filter(
                (branch) => branch.status === 'ACTIVE',
              )}
              cancel={() => setEditing(undefined)}
              submit={async (branchId, values) => {
                await save(
                  `${path}/${branchId}/${values.serviceId}`,
                  doctorFeePayload(values),
                );
                setEditing(undefined);
              }}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
