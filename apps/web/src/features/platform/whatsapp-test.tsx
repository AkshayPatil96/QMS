'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import type { WhatsAppTestStatus } from '@qms/types';
import { api, ApiError } from '@/lib/api';

const path = '/admin/notifications/whatsapp-test';

export function WhatsAppTest() {
  const status = useQuery({
    queryKey: ['platform', 'whatsapp-test'],
    queryFn: ({ signal }) => api<WhatsAppTestStatus>(path, { signal }),
  });
  const send = useMutation({
    mutationFn: () => api<void>(path, { method: 'POST' }),
    retry: false,
  });

  return (
    <section className="card">
      <header className="card-header">
        <div>
          <h2>WhatsApp test send</h2>
          <p>Send Meta’s hello_world template to the configured test number.</p>
        </div>
      </header>
      <div className="card-body stack-small">
        {status.isPending && <p role="status">Checking configuration…</p>}
        {status.isError && (
          <button
            className="btn"
            type="button"
            onClick={() => void status.refetch()}
          >
            Retry configuration check
          </button>
        )}
        {status.isSuccess && !status.data.enabled && (
          <p>
            Configure the WhatsApp test sender on the API to enable this test.
          </p>
        )}
        {status.data?.enabled && (
          <div>
            <button
              className="btn btn-primary"
              type="button"
              disabled={send.isPending}
              onClick={() => send.mutate()}
            >
              {send.isPending ? 'Sending…' : 'Send WhatsApp test'}
            </button>
          </div>
        )}
        {send.isSuccess && (
          <p role="status">
            Meta accepted the test message. Check the recipient’s WhatsApp.
          </p>
        )}
        {send.isError && (
          <p role="alert">
            {send.error instanceof ApiError && send.error.status === 502
              ? 'Could not confirm the send. Check WhatsApp before retrying, then verify the token, sender ID, and recipient in Meta.'
              : send.error.message}
          </p>
        )}
      </div>
    </section>
  );
}
