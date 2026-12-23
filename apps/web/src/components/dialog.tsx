'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Dialog({
  title,
  description,
  children,
  onClose,
  drawer = false,
}: {
  drawer?: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={drawer ? 'dialog dialog-drawer' : 'dialog'}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        // A file picker closed without a choice also sends "cancel", and it bubbles here.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <header className="card-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description && <p id={descriptionId}>{description}</p>}
        </div>
        <button
          className="btn btn-ghost btn-icon"
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X />
        </button>
      </header>
      <div className="card-body">{children}</div>
    </dialog>
  );
}

export function ConfirmDialog({
  title,
  text,
  confirm,
  dismiss = 'Cancel',
  danger = false,
  reason,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  confirm: string;
  dismiss?: string;
  danger?: boolean;
  reason?: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const reasonId = useId();
  return (
    <Dialog title={title} description={text} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get('reason');
          onConfirm(typeof value === 'string' ? value.trim() : '');
          onClose();
        }}
      >
        {reason && (
          <div className="field">
            <label htmlFor={reasonId}>{reason}</label>
            <textarea
              className="input"
              id={reasonId}
              name="reason"
              rows={3}
              required
              placeholder="Visible to staff in the token timeline"
            />
          </div>
        )}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            {dismiss}
          </button>
          <button
            type="submit"
            className={danger ? 'btn btn-danger-outline' : 'btn btn-primary'}
          >
            {confirm}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
