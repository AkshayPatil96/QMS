'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Branch,
  BranchService,
  Provider,
  ProviderAssignment,
  Service,
} from '@qms/types';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { Dialog } from '@/components/dialog';
import {
  RecordForm,
  type Field,
  type FormValues,
} from '@/components/record-form';
import { RecordTable, type Column } from '@/components/record-table';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
  StatusBadge,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { api, listOptions } from '@/lib/api';
import { canManage } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { statusField } from './fields';

function useOptions<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: ['data', path, 'options'],
    enabled,
    queryFn: ({ signal }) => listOptions<T>(path, signal),
  });
}

function useSetAssignment() {
  const client = useQueryClient();
  const toast = useToast();
  return async (path: string, { status }: FormValues) => {
    await api(path, { method: 'PUT', body: { status } });
    void client.invalidateQueries({ queryKey: ['data'] });
    toast('Assignment saved');
  };
}

const offeringsColumns = (service: string): Column<BranchService>[] => [
  { label: service, cell: ({ service }) => <strong>{service.name}</strong> },
  {
    label: 'Default duration',
    cell: ({ service }) => `${service.defaultDurationMinutes} min`,
  },
  {
    label: 'Assignment',
    cell: ({ status }) => <StatusBadge status={status} />,
  },
];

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
                  Change status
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
              groups={[{ fields: [statusField] }]}
              initial={{ status: editing.status }}
              onCancel={() => setEditing(undefined)}
              onSave={async (values) => {
                await save(`${path}/${editing.serviceId}`, values);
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
              groups={[{ fields: [serviceField, statusField] }]}
              initial={{ status: 'ACTIVE' }}
              submitLabel={`Assign ${terms.service.toLowerCase()}`}
              onCancel={() => setEditing(undefined)}
              onSave={async (values) => {
                await save(`${path}/${values.serviceId}`, values);
                setEditing(undefined);
              }}
            />
          )}
        </Dialog>
      )}
    </>
  );
}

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
                  statusField,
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
    queryFn: ({ signal }) => api<Provider>(providerPath, { signal }),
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
        title={`${terms.provider} assignments`}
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
                  Change status
                </button>
              )
            : undefined
        }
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
              groups={[{ fields: [statusField] }]}
              initial={{ status: editing.status }}
              onCancel={() => setEditing(undefined)}
              onSave={async (values) => {
                await save(
                  `${path}/${editing.branchId}/${editing.serviceId}`,
                  values,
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
                await save(`${path}/${branchId}/${values.serviceId}`, values);
                setEditing(undefined);
              }}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
