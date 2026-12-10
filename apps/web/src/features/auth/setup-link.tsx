'use client';

import type { OwnerSetup } from '@qms/types';
import { Copy } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { dateTimeLabel } from '@/lib/presentation';
import { useToast } from '@/providers/query-provider';

export function SetupLink({
  setup,
  kind = 'owner',
}: {
  setup: OwnerSetup;
  kind?: 'owner' | 'staff';
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [manual, setManual] = useState(false);
  const link = new URL(
    kind === 'owner' ? '/owner-setup' : '/staff-invite',
    window.location.origin,
  );
  link.hash = new URLSearchParams({ token: setup.code }).toString();
  return (
    <div className="stack-small">
      <p>
        Share this single-use link privately with the{' '}
        {kind === 'owner' ? 'owner' : 'staff member'}. It expires{' '}
        {dateTimeLabel(setup.expiresAt)}.
      </p>
      <div className="field">
        <label htmlFor={id}>
          {kind === 'owner' ? 'Owner setup link' : 'Staff invitation link'}
        </label>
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
        {kind === 'owner' ? 'Copy setup link' : 'Copy invitation link'}
      </button>
      {manual && (
        <p className="field-hint" role="status">
          The link is selected. Copy it using your device’s copy command.
        </p>
      )}
    </div>
  );
}
