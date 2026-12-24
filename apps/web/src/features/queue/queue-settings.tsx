'use client';

import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Branch, BranchService, Queue, QueueSummary } from '@qms/types';
import { queueConfigurationFormSchema } from '@qms/validation';
import { ListOrdered, Plus } from 'lucide-react';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Dialog } from '@/components/dialog';
import {
  EmptyState,
  ErrorNotice,
  ErrorState,
  LoadingState,
  PageHeading,
  StatusBadge,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { api, listOptions } from '@/lib/api';
import { canManage, hoursSummary, type Terms } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';
import { BookingShareButton } from './booking-share';
import {
  closedWeek,
  WeeklyHoursEditor,
  weeklyHoursError,
} from '@/components/weekly-hours';
import {
  CopySchedule,
  SpecialDayNotices,
  SpecialDays,
  type SpecialDayDraft,
} from './opening-hours';
import {
  accessLost,
  queueApi,
  useQueueMutation,
  useQueues,
} from './queue-data';
import { useBranch, useBranchQueues } from '@/features/auth/branch-scope';
import { QueueStale } from './queue-ui';
import { OnlineBookingSwitch } from './online-booking';

type Configuration = z.infer<typeof queueConfigurationFormSchema>;

export function QueueSettingsScreen({
  initialQueue,
}: {
  initialQueue?: string;
}) {
  const { membership, terms } = useWorkspace();
  const organizationId = membership.organization.id;
  const manager = canManage(membership.role);
  const queues = useBranchQueues(manager ? organizationId : undefined);
  const [edit, setEdit] = useState<QueueSummary | 'new' | undefined>();
  const base = `/dashboard/${organizationId}`;
  if (!manager)
    return (
      <section className="card">
        <EmptyState
          title="Queue settings are restricted"
          description="An owner or administrator can configure queues."
          action={
            <Link className="btn" href={`${base}/queue`}>
              Back to Live Queue
            </Link>
          }
        />
      </section>
    );
  const editing = edit === 'new' ? undefined : edit;
  const selected = queues.data?.find(({ id }) => id === initialQueue);
  const ordered = selected
    ? [selected, ...(queues.data ?? []).filter(({ id }) => id !== selected.id)]
    : (queues.data ?? []);
  // Under All branches, cards sit under a heading per branch.
  const groups = [
    ...Map.groupBy(ordered, (queue) => queue.branch.name).entries(),
  ].sort(([a], [b]) => a.localeCompare(b));
  return (
    <>
      <PageHeading
        title="Queue settings"
        description={`Configure a queue for a branch and ${terms.service.toLowerCase()}. Changes apply to future sessions.`}
        action={
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => setEdit('new')}
          >
            <Plus aria-hidden="true" /> Create queue
          </button>
        }
      />
      {queues.isPending ? (
        <LoadingState label="Loading queue settings…" />
      ) : accessLost(queues.error) || !queues.data ? (
        <ErrorState error={queues.error} retry={() => void queues.refetch()} />
      ) : (
        <>
          <QueueStale
            error={queues.error}
            retry={() => void queues.refetch()}
          />
          {queues.data.length ? (
            groups.map(([branchName, list]) => (
              <div className="branch-group" key={branchName}>
                {groups.length > 1 && (
                  <div className="row wrap branch-group-head">
                    <h2 className="branch-group-title">{branchName}</h2>
                    {list[0] &&
                      list.some(
                        ({ allowPublicBooking }) => allowPublicBooking,
                      ) && (
                        <BookingShareButton
                          slug={membership.organization.slug}
                          target={{ branchSlug: list[0].branch.slug }}
                          name={`Every online queue at ${branchName}`}
                          label="Branch booking link"
                        />
                      )}
                  </div>
                )}
                <div className="grid-3 queue-settings-grid">
                  {list.map((queue) => (
                    <section
                      className="card"
                      key={queue.id}
                      aria-label={queue.name}
                    >
                      <header className="card-header">
                        <div>
                          <h2>{queue.name}</h2>
                          <p>
                            {queue.branch.name} · {queue.service.name}
                          </p>
                        </div>
                        <StatusBadge status={queue.status} />
                      </header>
                      <div className="card-body">
                        <dl className="details detail-grid">
                          <div>
                            <dt>Token prefix</dt>
                            <dd className="num">{queue.tokenPrefix}</dd>
                          </div>
                          <div>
                            <dt>Capacity</dt>
                            <dd>{queue.maxTokens ?? 'Unlimited'}</dd>
                          </div>
                          <div>
                            <dt>Check-in</dt>
                            <dd>
                              {queue.requiresCheckIn ? 'Required' : 'Optional'}
                            </dd>
                          </div>
                          <div>
                            <dt>Online booking</dt>
                            <dd>
                              {!queue.allowPublicBooking
                                ? 'Off'
                                : queue.onlineBookingQuota === null
                                  ? 'Allowed'
                                  : `Up to ${queue.onlineBookingQuota} a session`}
                            </dd>
                          </div>
                          {queue.allowPublicBooking && (
                            <div className="detail-wide">
                              <dt>This session</dt>
                              <dd className="small">
                                {queue.activeSession ? (
                                  <OnlineBookingSwitch
                                    queue={queue}
                                    sessionId={queue.activeSession.id}
                                    enabled={queue.activeSession.onlineBooking}
                                  />
                                ) : (
                                  <span className="muted">
                                    Online booking opens with the next session
                                  </span>
                                )}
                              </dd>
                            </div>
                          )}
                          <div className="detail-wide">
                            <dt>Opening hours</dt>
                            <dd>
                              {queue.autoSchedule ? (
                                <>
                                  <ul className="hours-summary">
                                    {hoursSummary(queue.weeklyHours).map(
                                      (row) => (
                                        <li key={row.days}>
                                          <span className="strong">
                                            {row.days}
                                          </span>{' '}
                                          {row.hours}
                                        </li>
                                      ),
                                    )}
                                  </ul>
                                  <SpecialDayNotices
                                    days={queue.specialDays}
                                    timeZone={queue.branch.timezone}
                                  />
                                </>
                              ) : (
                                'Opened and closed by staff'
                              )}
                            </dd>
                          </div>
                        </dl>
                      </div>
                      <footer className="card-footer">
                        {queue.allowPublicBooking &&
                          queue.status === 'ACTIVE' && (
                            <BookingShareButton
                              slug={membership.organization.slug}
                              target={{ queueId: queue.id }}
                              name={queue.name}
                            />
                          )}
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setEdit(queue)}
                        >
                          Edit queue
                        </button>
                        <Link
                          className="btn"
                          href={`${base}/queue?queue=${queue.id}`}
                        >
                          Open Live Queue
                        </Link>
                      </footer>
                    </section>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <section className="card">
              <EmptyState
                icon={ListOrdered}
                title="No queues configured"
                description={`Choose an active branch and ${terms.service.toLowerCase()} to set up your first queue.`}
              />
            </section>
          )}
        </>
      )}
      {edit && (
        <QueueForm
          key={editing?.id ?? 'new'}
          organizationId={organizationId}
          queue={editing}
          terms={terms}
          onClose={() => setEdit(undefined)}
        />
      )}
    </>
  );
}

function QueueForm({
  organizationId,
  queue,
  terms,
  onClose,
}: {
  organizationId: string;
  queue?: QueueSummary;
  terms: Terms;
  onClose: () => void;
}) {
  const field = useId();
  const toast = useToast();
  // Every branch's queues, so an offering that already has one is hidden.
  const queues = useQueues(organizationId).data ?? [];
  const current = useBranch().branch;
  const [branchId, setBranchId] = useState(current?.id ?? '');
  const [serviceId, setServiceId] = useState('');
  const [hours, setHours] = useState(queue?.weeklyHours ?? closedWeek);
  const [hoursError, setHoursError] = useState<string>();
  const specialDayDraft = useRef<SpecialDayDraft | null>(null);
  const base = queueApi(organizationId);
  const branches = useQuery({
    queryKey: ['data', base, 'queue-branches'],
    enabled: !queue,
    queryFn: ({ signal }) =>
      listOptions<Branch>(
        `${base}/branches?status=ACTIVE&sortBy=name&sortOrder=asc`,
        signal,
      ),
  });
  const offerings = useQuery({
    queryKey: ['data', base, 'queue-offerings', branchId],
    enabled: !queue && !!branchId,
    queryFn: ({ signal }) =>
      listOptions<BranchService>(
        `${base}/branches/${branchId}/services?status=ACTIVE`,
        signal,
      ),
  });
  const available =
    offerings.data?.filter(
      (offering) =>
        offering.service.status === 'ACTIVE' &&
        !queues.some(
          (existing) =>
            existing.branchId === branchId &&
            existing.serviceId === offering.serviceId,
        ),
    ) ?? [];
  const mutation = useQueueMutation(organizationId, (values: Configuration) => {
    const body = {
      name: values.name,
      tokenPrefix: values.tokenPrefix,
      maxTokens: values.maxTokens ? Number(values.maxTokens) : null,
      onlineBookingQuota:
        values.allowPublicBooking && values.onlineBookingQuota
          ? Number(values.onlineBookingQuota)
          : null,
      requiresCheckIn: values.requiresCheckIn,
      allowPublicBooking: values.allowPublicBooking,
      autoSchedule: values.autoSchedule,
      weeklyHours: hours,
      onlineBookingCutoffMinutes: Number(values.onlineBookingCutoffMinutes),
    };
    return queue
      ? api<Queue>(`${base}/queues/${queue.id}`, {
          method: 'PATCH',
          body: {
            ...body,
            ...(values.status !== queue.status
              ? { status: values.status }
              : {}),
          },
        })
      : api<Queue>(`${base}/queues`, {
          method: 'POST',
          body: { ...body, branchId, serviceId },
        });
  });
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<Configuration>({
    resolver: zodResolver(queueConfigurationFormSchema),
    defaultValues: {
      name: queue?.name ?? '',
      tokenPrefix: queue?.tokenPrefix ?? '',
      maxTokens: queue?.maxTokens?.toString() ?? '',
      onlineBookingQuota: queue?.onlineBookingQuota?.toString() ?? '',
      requiresCheckIn: queue?.requiresCheckIn ?? true,
      allowPublicBooking: queue?.allowPublicBooking ?? false,
      autoSchedule: queue?.autoSchedule ?? false,
      onlineBookingCutoffMinutes: String(
        queue?.onlineBookingCutoffMinutes ?? 0,
      ) as Configuration['onlineBookingCutoffMinutes'],
      status: queue?.status ?? 'ACTIVE',
    },
  });
  const automatic = useWatch({ control, name: 'autoSchedule' });
  const online = useWatch({ control, name: 'allowPublicBooking' });
  return (
    <Dialog
      drawer
      title={queue ? 'Edit queue' : 'Create queue'}
      description={
        queue ? `${queue.branch.name} · ${queue.service.name}` : undefined
      }
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      <form
        className="stack queue-settings-form"
        noValidate
        onSubmit={(event) =>
          void handleSubmit((values) => {
            const problem = values.autoSchedule
              ? weeklyHoursError(hours)
              : undefined;
            setHoursError(problem);
            if (problem) return;
            mutation.mutate(values, {
              onSuccess: async () => {
                toast(queue ? 'Queue settings saved' : 'Queue created');
                // Keep the drawer open if the open special day could not be saved.
                const pending = specialDayDraft.current;
                if (!pending || (await pending())) onClose();
              },
            });
          })(event)
        }
      >
        <fieldset disabled={mutation.isPending} className="stack queue-fields">
          {!queue && (
            <>
              <label className="field">
                <span>Branch</span>
                <select
                  className="input"
                  value={branchId}
                  onChange={(event) => {
                    setBranchId(event.target.value);
                    setServiceId('');
                  }}
                >
                  <option value="">
                    {branches.isPending
                      ? 'Loading branches…'
                      : 'Choose a branch'}
                  </option>
                  {branches.data?.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </label>
              {branches.error && <ErrorNotice error={branches.error} />}
              <label className="field">
                <span>{terms.service}</span>
                <select
                  className="input"
                  value={serviceId}
                  disabled={!branchId}
                  onChange={(event) => setServiceId(event.target.value)}
                >
                  <option value="">
                    {branchId && offerings.isPending
                      ? 'Loading offerings…'
                      : `Choose ${terms.service.toLowerCase()}`}
                  </option>
                  {available.map((offering) => (
                    <option key={offering.serviceId} value={offering.serviceId}>
                      {offering.service.name}
                    </option>
                  ))}
                </select>
              </label>
              {offerings.error && <ErrorNotice error={offerings.error} />}
              {branchId && offerings.isSuccess && available.length === 0 && (
                <p className="small muted">
                  {offerings.data.length
                    ? `Every ${terms.service.toLowerCase()} at this branch already has a queue.`
                    : `No ${terms.services.toLowerCase()} are offered at this branch yet.`}{' '}
                  Add one under{' '}
                  <Link href={`/dashboard/${organizationId}/services`}>
                    {terms.services}
                  </Link>
                  , then offer it at this branch from{' '}
                  <Link
                    href={`/dashboard/${organizationId}/branches/${branchId}/services`}
                  >
                    Branches
                  </Link>
                  .
                </p>
              )}
            </>
          )}
          <div className="field">
            <label htmlFor={`${field}-name`}>Queue name</label>
            <input
              className="input"
              id={`${field}-name`}
              {...register('name')}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? `${field}-name-error` : undefined}
            />
            {errors.name && (
              <span className="small field-error" id={`${field}-name-error`}>
                {errors.name.message}
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${field}-prefix`}>Token prefix</label>
            <input
              className="input"
              id={`${field}-prefix`}
              {...register('tokenPrefix')}
              maxLength={8}
              aria-invalid={!!errors.tokenPrefix}
              aria-describedby={
                errors.tokenPrefix ? `${field}-prefix-error` : undefined
              }
            />
            {errors.tokenPrefix && (
              <span className="small field-error" id={`${field}-prefix-error`}>
                {errors.tokenPrefix.message}
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${field}-capacity`}>
              Maximum tokens per session
            </label>
            <input
              className="input"
              id={`${field}-capacity`}
              inputMode="numeric"
              placeholder="Unlimited"
              {...register('maxTokens')}
              aria-invalid={!!errors.maxTokens}
              aria-describedby={
                errors.maxTokens ? `${field}-capacity-error` : undefined
              }
            />
            {errors.maxTokens && (
              <span
                className="small field-error"
                id={`${field}-capacity-error`}
              >
                {errors.maxTokens.message}
              </span>
            )}
          </div>
          <label className="switch">
            <input
              type="checkbox"
              role="switch"
              {...register('requiresCheckIn')}
            />{' '}
            Require check-in before calling
          </label>
          <label className="switch">
            <input
              type="checkbox"
              role="switch"
              {...register('allowPublicBooking')}
            />{' '}
            Allow public booking
          </label>
          {online && (
            <div className="field">
              <label htmlFor={`${field}-quota`}>
                Online bookings per session
              </label>
              <input
                className="input"
                id={`${field}-quota`}
                inputMode="numeric"
                placeholder="No limit"
                {...register('onlineBookingQuota')}
                aria-invalid={!!errors.onlineBookingQuota}
                aria-describedby={`${field}-quota-hint`}
              />
              <span
                className={
                  errors.onlineBookingQuota
                    ? 'small field-error'
                    : 'small muted'
                }
                id={`${field}-quota-hint`}
              >
                {errors.onlineBookingQuota?.message ??
                  'Keeps room for walk-ins. Online booking stops once this many have booked.'}
              </span>
            </div>
          )}
          <fieldset className="form-section stack-small">
            <legend>Opening hours</legend>
            <label className="switch">
              <input
                type="checkbox"
                role="switch"
                {...register('autoSchedule')}
              />{' '}
              Open and close sessions automatically
            </label>
            {automatic && (
              <>
                <p className="small muted">
                  A session opens at the start of each time slot. At closing
                  time online booking stops, and the session closes once every{' '}
                  {terms.customer.toLowerCase()} has been served. Anyone still
                  waiting when the next slot starts, or at midnight, is cleared
                  with End day.
                </p>
                <WeeklyHoursEditor
                  value={hours}
                  onChange={(next) => {
                    setHours(next);
                    setHoursError(undefined);
                  }}
                />
                {hoursError && (
                  <p className="small field-error" role="alert">
                    {hoursError}
                  </p>
                )}
                <label className="field">
                  <span>Last online booking</span>
                  <select
                    className="input"
                    {...register('onlineBookingCutoffMinutes')}
                  >
                    <option value="0">Until closing time</option>
                    <option value="15">15 minutes before closing</option>
                    <option value="30">30 minutes before closing</option>
                    <option value="60">1 hour before closing</option>
                  </select>
                </label>
              </>
            )}
          </fieldset>
          {queue && (
            <label className="field">
              <span>Status</span>
              <select className="input" {...register('status')}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </label>
          )}
        </fieldset>
        {mutation.error && <ErrorNotice error={mutation.error} />}
        {!queue && !serviceId && (
          <p className="small muted">
            Choose a branch and a {terms.service.toLowerCase()} to create the
            queue.
          </p>
        )}
        <div className="form-actions">
          <button
            className="btn"
            type="button"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="btn btn-primary"
            type="submit"
            disabled={
              mutation.isPending ||
              (!queue &&
                !available.some((offering) => offering.serviceId === serviceId))
            }
          >
            {mutation.isPending
              ? 'Saving…'
              : queue
                ? 'Save queue'
                : 'Create queue'}
          </button>
        </div>
      </form>
      {queue?.autoSchedule && (
        <div className="stack queue-schedule-extras">
          <SpecialDays
            organizationId={organizationId}
            queue={queue}
            draftRef={specialDayDraft}
          />
          <CopySchedule
            organizationId={organizationId}
            queue={queue}
            queues={queues}
          />
        </div>
      )}
    </Dialog>
  );
}
