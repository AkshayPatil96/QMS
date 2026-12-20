'use client';

import { QrCode } from 'lucide-react';
import { useRef, useState } from 'react';
import { Dialog } from '@/components/dialog';
import {
  BookingQr,
  bookingHref,
  LinkField,
  useBrowserLocation,
} from '@/features/public/public-queue-ui';

export function BookingShareButton({
  slug,
  target,
  name,
  label = 'Booking link & QR',
}: {
  slug: string;
  target: { queueId: string } | { branchSlug: string };
  name: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const location = useBrowserLocation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const href = bookingHref(slug, target);
  return (
    <>
      <button className="btn" type="button" onClick={() => setOpen(true)}>
        <QrCode aria-hidden="true" /> {label}
      </button>
      {open && location && (
        <Dialog
          title="Share online booking"
          description={name}
          onClose={() => setOpen(false)}
        >
          <div className="stack">
            <BookingQr
              href={bookingHref(slug, target, true)}
              size={256}
              canvasRef={canvas}
            />
            <LinkField
              label="Booking link"
              value={new URL(href, location).href}
            />
            <div className="row wrap">
              <a className="btn" href={href} target="_blank" rel="noreferrer">
                Open booking page
              </a>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  if (!canvas.current) return;
                  const download = document.createElement('a');
                  download.href = canvas.current.toDataURL();
                  download.download = `${'branchSlug' in target ? `${slug}-${target.branchSlug}` : slug}-booking-qr.png`;
                  download.click();
                }}
              >
                Download QR
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
