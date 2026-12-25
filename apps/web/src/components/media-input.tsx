'use client';

import type { MediaAsset, MediaKind, MediaUpload } from '@qms/types';
import { mediaLimits, mediaProblem } from '@qms/validation';
import { FileText, ImagePlus, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';

export class UploadError extends Error {}

// Shows the reason a file was refused, or the usual connection message.
export const uploadErrorMessage = (error: unknown) =>
  error instanceof UploadError ? error.message : errorMessage(error);

export const mediaAccept = (kind: MediaKind) =>
  mediaLimits[kind].types.join(',');

// Sends the file straight to storage, then asks the API to check it arrived intact.
export async function uploadMedia(
  organizationId: string,
  kind: MediaKind,
  file: File,
) {
  const problem = mediaProblem(kind, file.type, file.size);
  if (problem) throw new UploadError(problem);
  const base = `/organizations/${organizationId}/media`;
  const upload = await api<MediaUpload>(`${base}/uploads`, {
    method: 'POST',
    body: {
      kind,
      contentType: file.type,
      byteSize: file.size,
      fileName: file.name,
    },
  });
  const sent = await fetch(upload.uploadUrl, {
    method: 'PUT',
    headers: upload.headers,
    body: file,
  }).catch(() => undefined);
  if (!sent?.ok)
    throw new UploadError('The file could not be uploaded. Try again.');
  return api<MediaAsset>(`${base}/${upload.assetId}/complete`, {
    method: 'POST',
  });
}

export async function openPrivateFile(organizationId: string, id: string) {
  // Open the tab first so the browser does not block it as a pop-up.
  const tab = window.open('', '_blank');
  try {
    const { url } = await api<{ url: string }>(
      `/organizations/${organizationId}/media/${id}/download`,
    );
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else window.location.assign(url);
  } catch (error) {
    tab?.close();
    throw error;
  }
}

/**
 * A drop zone around a native file input. The input covers the whole zone, so
 * clicking, keyboard focus and drag and drop all stay native, and the field's
 * own label still names it.
 */
export function FilePicker({
  id,
  accept,
  describedBy,
  busy,
  image,
  replacing,
  multiple,
  disabled,
  onFile,
}: {
  id: string;
  accept: string;
  describedBy?: string;
  busy?: boolean;
  image?: boolean;
  replacing?: boolean;
  multiple?: boolean;
  disabled?: boolean;
  /** `files` has every chosen file, for a picker that takes several. */
  onFile: (file: File, files: File[]) => void;
}) {
  const noun = image ? 'image' : 'file';
  const what = multiple ? `${noun}s` : `${image ? 'an' : 'a'} ${noun}`;
  const Icon = busy ? LoaderCircle : image ? ImagePlus : FileText;
  return (
    <div className={`file-pick ${busy ? 'busy' : ''} ${disabled ? 'off' : ''}`}>
      <Icon className={busy ? 'spinner' : undefined} aria-hidden="true" />
      <span aria-hidden="true">
        <strong>
          {busy ? 'Uploading…' : `${replacing ? 'Replace' : 'Choose'} ${what}`}
        </strong>
        <small>or drag {multiple ? 'them' : 'it'} here</small>
      </span>
      <input
        id={id}
        type="file"
        accept={accept}
        aria-describedby={describedBy}
        multiple={multiple}
        disabled={busy || disabled}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files[0]) onFile(files[0], files);
        }}
      />
    </div>
  );
}

export type MediaPreview = { url: string | null; fileName: string } | null;

/** File picker whose value is the id of the uploaded file, or empty. */
export function MediaInput({
  id,
  organizationId,
  kind,
  value,
  preview,
  describedBy,
  onChange,
}: {
  id: string;
  organizationId: string;
  kind: MediaKind;
  value: string;
  preview?: MediaPreview;
  describedBy?: string;
  onChange: (value: string) => void;
}) {
  const [shown, setShown] = useState<MediaPreview>(preview ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const image = mediaLimits[kind].public;

  async function choose(file: File) {
    setError(undefined);
    setBusy(true);
    try {
      const asset = await uploadMedia(organizationId, kind, file);
      setShown({ url: asset.url, fileName: asset.fileName });
      onChange(asset.id);
    } catch (caught) {
      setError(uploadErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      {value && shown && (
        <div className="row wrap">
          {image && shown.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- files are served from the storage domain
            <img className="file-preview" src={shown.url} alt="Current file" />
          ) : (
            <span className="small">{shown.fileName}</span>
          )}
          {!image && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                openPrivateFile(organizationId, value).catch((caught) =>
                  setError(uploadErrorMessage(caught)),
                )
              }
            >
              View
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => onChange('')}
          >
            Remove
          </button>
        </div>
      )}
      <FilePicker
        id={id}
        accept={mediaAccept(kind)}
        describedBy={describedBy}
        busy={busy}
        image={image}
        replacing={!!value}
        onFile={(file) => void choose(file)}
      />
      {busy && (
        <p className="sr-only" role="status">
          Uploading…
        </p>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
