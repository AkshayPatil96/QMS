import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CircleDashed,
  LoaderCircle,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { Status } from '@qms/types';
import { errorMessage } from '@/lib/api';

export function Brand({
  href = '/',
  platform = false,
}: {
  href?: string;
  platform?: boolean;
}) {
  return (
    <Link className="brand" href={href}>
      <span className="brand-mark" aria-hidden="true">
        Q
      </span>
      <span>QMS</span>
      {platform && <span className="badge badge-primary">Platform</span>}
    </Link>
  );
}

export function Avatar({ name, round }: { name: string; round?: boolean }) {
  return (
    <span
      className={round ? 'avatar avatar-round' : 'avatar'}
      aria-hidden="true"
    >
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase()}
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`badge ${status === 'ACTIVE' ? 'badge-success' : 'badge-neutral'}`}
    >
      {status === 'ACTIVE' ? <Check /> : <CircleDashed />}
      {status === 'ACTIVE' ? 'Active' : 'Inactive'}
    </span>
  );
}

export function PageHeading({
  title,
  description,
  action,
  back,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="page-heading">
      <div>
        {back && (
          <Link className="back-link" href={back.href}>
            <ArrowLeft />
            {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function Card({
  title,
  description,
  children,
  action,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="card">
      {title && (
        <header className="card-header">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function Metric({
  label,
  value,
  icon: Icon,
  href,
}: {
  label: string;
  value: number | undefined;
  icon: LucideIcon;
  href?: string;
}) {
  const content = (
    <>
      <div className="metric-label">
        <Icon />
        {label}
      </div>
      <strong>{value ?? '—'}</strong>
    </>
  );
  return href ? (
    <Link href={href} className="card metric metric-link">
      {content}
    </Link>
  ) : (
    <div className="card metric">{content}</div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state-box" role="status">
      <LoaderCircle className="spinner" />
      <p>{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon: Icon = CircleDashed,
  action,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="state-box">
      <span className="state-icon">
        <Icon />
      </span>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function ErrorNotice({ error }: { error: unknown }) {
  return (
    <div className="notice notice-error" role="alert">
      <AlertCircle />
      <span>{errorMessage(error)}</span>
    </div>
  );
}

export function ErrorState({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <div className="state-box">
      <ErrorNotice error={error} />
      {retry && (
        <button className="btn" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
