'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  OrganizationRole,
  StaffInvitation,
  StaffInvitationResult,
} from '@qms/types';
import { useState } from 'react';
import { ConfirmDialog, Dialog } from '@/components/dialog';
import { Card, ErrorNotice, LoadingState } from '@/components/ui';
import { SetupLink } from '@/features/auth/setup-link';
import { api, listOptions } from '@/lib/api';
import { dateTimeLabel, roleLabels } from '@/lib/presentation';

export function StaffInvitations({
  path,
  manager,
  branchLabel,
  result,
  onResult,
}: {
  path: string;
  manager: OrganizationRole;
  branchLabel: (branchIds: string[]) => string;
  result?: StaffInvitationResult;
  onResult: (value: StaffInvitationResult | undefined) => void;
}) {
  const client = useQueryClient();
  const [revoking, setRevoking] = useState<StaffInvitation>();
  const queryKey = ['data', path];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => listOptions<StaffInvitation>(path, signal),
  });
  const mutation = useMutation({
    mutationFn: async ({
      id,
      action,
    }: {
      id: string;
      action: 'resend' | 'revoke';
    }) => {
      if (action === 'resend')
        onResult(
          await api<StaffInvitationResult>(`${path}/${id}/resend`, {
            method: 'POST',
          }),
        );
      else await api(`${path}/${id}`, { method: 'DELETE' });
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  });

  return (
    <>
      <Card title="Pending invitations">
        {query.isPending ? (
          <LoadingState label="Loading invitations…" />
        ) : query.isError ? (
          <ErrorNotice error={query.error} />
        ) : query.data.length ? (
          <div
            className="table-scroll"
            role="region"
            aria-label="Staff invitations"
            tabIndex={0}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">Role</th>
                  <th scope="col">Branches</th>
                  <th scope="col">Expires</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {query.data.map((invite) => (
                  <tr key={invite.id}>
                    <td>{invite.email}</td>
                    <td>{roleLabels[invite.role]}</td>
                    <td>{branchLabel(invite.branchIds)}</td>
                    <td>{dateTimeLabel(invite.expiresAt)}</td>
                    <td>
                      {(manager === 'OWNER' || invite.role !== 'ADMIN') && (
                        <div className="row wrap">
                          <button
                            type="button"
                            className="btn"
                            disabled={mutation.isPending}
                            onClick={() =>
                              mutation.mutate({
                                id: invite.id,
                                action: 'resend',
                              })
                            }
                          >
                            Resend
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline"
                            disabled={mutation.isPending}
                            onClick={() => setRevoking(invite)}
                          >
                            Revoke
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No pending invitations.</p>
        )}
        {mutation.error && <ErrorNotice error={mutation.error} />}
      </Card>
      {revoking && (
        <ConfirmDialog
          title="Revoke this invitation?"
          text={`The link sent to ${revoking.email} will stop working.`}
          confirm="Revoke invitation"
          danger
          onClose={() => setRevoking(undefined)}
          onConfirm={() =>
            mutation.mutate({ id: revoking.id, action: 'revoke' })
          }
        />
      )}
      {result && (
        <Dialog
          title={
            result.delivery === 'sent'
              ? 'Invitation sent'
              : 'Invitation created'
          }
          description={result.email}
          onClose={() => onResult(undefined)}
        >
          <div className="stack">
            {result.delivery === 'copy' ? (
              <SetupLink setup={result} kind="staff" />
            ) : result.delivery === 'failed' ? (
              <p role="alert">
                Email delivery could not be confirmed. Resend the invitation
                from Staff to issue a new link.
              </p>
            ) : (
              <p>The invitation expires {dateTimeLabel(result.expiresAt)}.</p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => onResult(undefined)}
              >
                Done
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
