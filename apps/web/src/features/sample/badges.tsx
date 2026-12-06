import { MapPin, MapPinCheck } from 'lucide-react';
import {
  notificationStatus,
  sessionStatus,
  sources,
  tokenStatus,
  type NotificationStatus,
  type SessionStatus,
  type Source,
  type TokenStatus,
} from './data';

function Tone({ tone }: { tone: [string, string, typeof MapPin] }) {
  const [label, className, Icon] = tone;
  return (
    <span className={`badge ${className}`}>
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}

export const TokenBadge = ({ status }: { status: TokenStatus }) => (
  <Tone tone={tokenStatus[status]} />
);
export const SessionBadge = ({ status }: { status: SessionStatus }) => (
  <Tone tone={sessionStatus[status]} />
);
export const NotificationBadge = ({
  status,
}: {
  status: NotificationStatus;
}) => <Tone tone={notificationStatus[status]} />;

export function SourceLabel({ source }: { source: Source }) {
  const [label, Icon] = sources[source];
  return (
    <span className="row xsmall muted" style={{ gap: 4 }}>
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}

export function CheckInBadge({ checkedIn }: { checkedIn: boolean }) {
  return (
    <span className="badge badge-outline">
      {checkedIn ? (
        <MapPinCheck aria-hidden="true" />
      ) : (
        <MapPin aria-hidden="true" />
      )}
      {checkedIn ? 'Checked in' : 'Not arrived'}
    </span>
  );
}
