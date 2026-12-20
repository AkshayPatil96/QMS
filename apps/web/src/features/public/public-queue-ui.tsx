'use client';

import { useQuery } from '@tanstack/react-query';
import { QRCodeCanvas } from 'qrcode.react';
import { useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { Avatar } from '@/components/ui';
import { ApiError, publicApi } from '@/lib/api';
import { brandStyle } from '@/lib/utils';
import { useToast } from '@/providers/query-provider';

export function bookingHref(
  slug: string,
  target: { queueId: string } | { branchSlug: string },
  qr = false,
) {
  const params = new URLSearchParams(
    'queueId' in target
      ? { queue: target.queueId }
      : { branch: target.branchSlug },
  );
  if (qr) params.set('via', 'qr');
  return `/c/${encodeURIComponent(slug)}?${params}`;
}

function subscribeToLocation(notify: () => void) {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}

export function useBrowserLocation() {
  return useSyncExternalStore(
    subscribeToLocation,
    () => window.location.href,
    () => '',
  );
}

export function usePublicSnapshot<T>(kind: 'tracking' | 'display') {
  const location = useBrowserLocation();
  const credential = new URLSearchParams(location.split('#')[1]).get(
    kind === 'tracking' ? 'token' : 'key',
  );
  const enabled = /^[A-Za-z0-9_-]{43}$/.test(credential ?? '');
  const snapshot = useQuery({
    queryKey: ['public', kind, credential],
    queryFn: ({ signal }) =>
      publicApi<T>(`/public/${kind}`, {
        signal,
        headers: { Authorization: `Bearer ${credential}` },
      }),
    enabled,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: (query) =>
      unusableLink(query.state.error) ? false : 5000,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  });
  return { snapshot, credential, enabled, ready: Boolean(location) };
}

export function unusableLink(error: unknown) {
  return (
    error instanceof ApiError && (error.status === 404 || error.status === 410)
  );
}

export function CustomerShell({
  organization,
  pending,
  children,
}: {
  organization?: {
    name: string;
    logoUrl: string | null;
    brandColor: string | null;
  };
  pending?: boolean;
  children: ReactNode;
}) {
  // Show nothing while loading so customers never see a flash of the QMS name.
  const name = organization?.name ?? (pending ? '' : 'QMS');
  return (
    <div className="cx-wrap" style={brandStyle(organization?.brandColor)}>
      <div className="cx">
        <header className="cx-head">
          {organization?.logoUrl ? (
            // Logos are hosted by each business, so next/image can't list their domains.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="cx-logo" src={organization.logoUrl} alt="" />
          ) : (
            name && <Avatar name={name} />
          )}
          <strong>{name}</strong>
        </header>
        <main id="main-content" tabIndex={-1} className="cx-body">
          {children}
        </main>
        <footer className="cx-foot">Powered by QMS</footer>
      </div>
    </div>
  );
}

export function LinkField({ label, value }: { label: string; value: string }) {
  const toast = useToast();
  return (
    <div className="stack-small">
      <label className="field">
        <span>{label}</span>
        <input
          className="input"
          value={value}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      </label>
      <button
        className="btn"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast('Link copied');
          } catch {
            toast('Select the link and copy it manually.');
          }
        }}
      >
        Copy link
      </button>
    </div>
  );
}

export function BookingQr({
  href,
  size = 168,
  canvasRef,
}: {
  href: string;
  size?: number;
  canvasRef?: Ref<HTMLCanvasElement>;
}) {
  const location = useBrowserLocation();
  if (!location) return null;
  return (
    <QRCodeCanvas
      ref={canvasRef}
      className="booking-qr"
      role="img"
      aria-label="Booking QR code"
      value={new URL(href, location).href}
      size={size}
      marginSize={4}
    />
  );
}
