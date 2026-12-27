'use client';

import {
  ArrowLeftRight,
  BellRing,
  Building2,
  Calendar,
  CalendarDays,
  ChartColumn,
  ChartNoAxesCombined,
  ContactRound,
  CreditCard,
  Globe,
  HeartPulse,
  KeyRound,
  Layers,
  ListOrdered,
  MonitorPlay,
  PanelsTopLeft,
  ScrollText,
  Tags,
  Ticket,
  Tv,
  UsersRound,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { BusinessSettings, SessionMembership } from '@qms/types';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Dialog } from '@/components/dialog';
import { useCount } from '@/components/record-table';
import {
  Avatar,
  Brand,
  EmptyState,
  ErrorNotice,
  ErrorState,
  LoadingState,
} from '@/components/ui';
import { api, ApiError, changeSession } from '@/lib/api';
import {
  canManage,
  categoryLabels,
  planShows,
  previewAdminSections,
  previewResources,
  roleLabels,
  showPreviews,
  termsFrom,
  websiteRequestsPath,
  type Terms,
} from '@/lib/presentation';
import { SessionBadge } from '@/features/sample/badges';
import { useNow } from '@/features/sample/queue-store';
import { NotInPlan, PlanNotice } from '@/features/management/plan';
import {
  accessLost,
  canOperateQueue,
  useQueues,
} from '@/features/queue/queue-data';
import {
  BranchProvider,
  BranchSwitcher,
  useBranchQueues,
} from './branch-scope';
import { useSession, type Session } from './session';

type TenantWorkspace = {
  membership: SessionMembership;
  userId: string;
  terms: Terms;
  /** Whether a page or settings tab is part of the plan. */
  shows: (screen: string) => boolean;
};
const Tenant = createContext<TenantWorkspace | null>(null);
export function useWorkspace() {
  const workspace = useContext(Tenant);
  if (!workspace)
    throw new Error('This screen needs an organization workspace.');
  return workspace;
}

export const defaultSettings: BusinessSettings = {
  customerLabel: 'Customer',
  providerLabel: 'Provider',
  serviceLabel: 'Service',
  defaultLocale: 'en-IN',
  showDoctorPhotos: false,
};

// Organizations created before settings existed return 404; treat that as defaults.
export function useSettings(organizationId?: string) {
  const path = `/organizations/${organizationId}/settings`;
  return useQuery({
    queryKey: ['data', path],
    enabled: !!organizationId,
    queryFn: async ({ signal }) => {
      try {
        return await api<BusinessSettings>(path, { signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404)
          return defaultSettings;
        throw error;
      }
    },
  });
}

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
  count?: number;
};

const adminNav: NavItem[] = [
  { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Organizations', href: '/admin/organizations', icon: Building2 },
  { label: 'Subscriptions', href: '/admin/subscriptions', icon: CreditCard },
  {
    label: 'Website Requests',
    href: websiteRequestsPath,
    icon: PanelsTopLeft,
  },
  { label: 'Platform Users', href: '/admin/users', icon: Users },
  { label: 'Business Categories', href: '/admin/categories', icon: Tags },
  { label: 'Usage', href: '/admin/usage', icon: ChartNoAxesCombined },
  { label: 'Notifications', href: '/admin/notifications', icon: BellRing },
  { label: 'Audit Logs', href: '/admin/audit', icon: ScrollText },
  { label: 'System Health', href: '/admin/health', icon: HeartPulse },
  { label: 'Platform Settings', href: '/admin/settings', icon: Settings },
];

const tenantSoon: [string, LucideIcon][] = [['Appointments', CalendarDays]];

const visible = (previews: string[]) => (item: NavItem) =>
  showPreviews || !previews.includes(item.href.split('/').pop() ?? '');

function navItems(
  membership?: SessionMembership,
  terms?: Terms,
  waiting = 0,
  websiteRequests = 0,
): NavItem[] {
  if (!membership)
    return adminNav
      .filter(visible(previewAdminSections))
      .map((item) =>
        item.href === websiteRequestsPath
          ? { ...item, count: websiteRequests }
          : item,
      );
  const base = `/dashboard/${membership.organization.id}`;
  const role = membership.role;
  const manager = canManage(role);
  const desk = canOperateQueue(role);
  const items: (NavItem | false)[] = [
    { label: 'Overview', href: base, icon: LayoutDashboard, exact: true },
    role === 'SERVICE_PROVIDER' && {
      label: 'My queue',
      href: `${base}/my-queue`,
      icon: MonitorPlay,
    },
    desk && {
      label: 'Live Queue',
      href: `${base}/queue`,
      icon: ListOrdered,
      count: waiting,
    },
    desk && { label: 'Tokens', href: `${base}/tokens`, icon: Ticket },
    manager && {
      label: 'Queue settings',
      href: `${base}/queue-settings`,
      icon: Settings,
    },
    manager && {
      label: terms?.services ?? 'Services',
      href: `${base}/services`,
      icon: Layers,
    },
    manager && {
      label: terms?.providers ?? 'Providers',
      href: `${base}/providers`,
      icon: UsersRound,
    },
    manager && { label: 'Branches', href: `${base}/branches`, icon: Building2 },
    manager && { label: 'Staff', href: `${base}/staff`, icon: ContactRound },
    manager && { label: 'Website', href: `${base}/website`, icon: Globe },
    manager && {
      label: 'Notifications',
      href: `${base}/notifications`,
      icon: BellRing,
    },
    // Display links need queues:configure, so only managers can use this screen.
    manager && { label: 'Display Screens', href: `${base}/displays`, icon: Tv },
    manager && {
      label: 'Analytics',
      href: `${base}/analytics`,
      icon: ChartColumn,
    },
    manager && { label: 'Settings', href: `${base}/settings`, icon: Settings },
  ];
  return items
    .filter((item): item is NavItem => !!item)
    .filter(visible(previewResources));
}

function TopbarMeta({
  base,
  open,
  paused,
}: {
  base?: string;
  open: number;
  paused: number;
}) {
  const now = useNow(10_000);
  const date = now
    ? new Date(now).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
    : '';
  const time = now
    ? new Date(now).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '--:--';
  return (
    <div className="topbar-meta">
      <span className="hide-sm">
        <Calendar aria-hidden="true" />
        {date}
        <time className="topbar-clock" aria-label="Current time">
          {time}
        </time>
      </span>
      {base && open + paused > 0 && (
        <Link
          className="hide-sm"
          href={`${base}/queue`}
          aria-label="View active queues"
        >
          {open + paused === 1 ? (
            <SessionBadge status={open ? 'open' : 'paused'} />
          ) : (
            <span className="badge badge-neutral">
              {open + paused} active queues
            </span>
          )}
        </Link>
      )}
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const preference = window.localStorage.getItem('qms-theme');
      document.documentElement.dataset.theme =
        preference === 'dark' ? 'dark' : 'light';
      setDark(preference === 'dark');
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return (
    <button
      className="btn btn-ghost btn-icon"
      type="button"
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => {
        const theme = dark ? 'light' : 'dark';
        document.documentElement.dataset.theme = theme;
        window.localStorage.setItem('qms-theme', theme);
        setDark(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

function AccountMenu({
  name,
  role,
  canSwitch,
  showPlatform,
  securityHref,
}: {
  name: string;
  role: string;
  canSwitch: boolean;
  showPlatform: boolean;
  securityHref: string;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  return (
    <details className="account-menu">
      <summary className="btn btn-ghost" aria-label="Account menu">
        <Avatar name={name} />
        <span className="account-name">{name}</span>
        <ChevronDown />
      </summary>
      <div className="account-popover">
        <div className="account-role">
          <UserRound />
          {role}
        </div>
        <Link className="btn btn-ghost" href={securityHref}>
          <KeyRound />
          Password and sessions
        </Link>
        {canSwitch && (
          <Link className="btn btn-ghost" href="/organizations">
            <ArrowLeftRight />
            Choose organization
          </Link>
        )}
        {showPlatform && (
          <Link className="btn btn-ghost" href="/admin/dashboard">
            <ShieldCheck />
            Platform administration
          </Link>
        )}
        <button
          className="btn btn-ghost"
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(undefined);
            try {
              await changeSession('/auth/logout');
              client.clear();
              router.replace('/login');
            } catch (err) {
              setError(err);
              setBusy(false);
            }
          }}
        >
          <LogOut />
          {busy ? 'Signing out…' : 'Sign out'}
        </button>
        {error != null && <ErrorNotice error={error} />}
      </div>
    </details>
  );
}

function WorkspaceShell({
  session,
  tenant,
  children,
}: {
  session: Session;
  tenant?: TenantWorkspace;
  children: ReactNode;
}) {
  const { membership, terms, shows } = tenant ?? {};
  const pathname = usePathname();
  const [mobileMenu, setMobileMenu] = useState(false);
  const organization = membership?.organization;
  const queues = useBranchQueues(
    membership && canOperateQueue(membership.role)
      ? organization?.id
      : undefined,
  );
  const activeSessions = accessLost(queues.error)
    ? []
    : (queues.data ?? []).flatMap((queue) => queue.activeSession ?? []);
  const waiting = activeSessions.reduce(
    (total, activeSession) => total + activeSession.waiting,
    0,
  );
  const requests = useCount(websiteRequestsPath, !membership);
  const screen = (href: string) => href.split('/')[3] ?? '';
  const locked = !!shows && !shows(screen(pathname));
  const items = navItems(membership, terms, waiting, requests.data).filter(
    ({ href }) => !shows || shows(screen(href)),
  );
  // Route metadata is rendered on the server without the tenant's labels, and
  // Next applies streamed metadata after hydration, so re-apply on head changes.
  useEffect(() => {
    if (!terms) return;
    const apply = () => {
      const title = document.title;
      const next = title
        .replace(/^Providers\b/, terms.providers)
        .replace(/^Services\b/, terms.services)
        .replace(/^Provider assignments\b/, `${terms.provider} assignments`)
        .replace(
          /^Branch services\b/,
          `Branch ${terms.services.toLowerCase()}`,
        );
      if (next !== title) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [terms]);
  const manager = !!membership && canManage(membership.role);
  const active = items.find(
    (item) =>
      pathname === item.href ||
      (!item.exact && pathname.startsWith(`${item.href}/`)),
  );
  const role = membership ? roleLabels[membership.role] : 'Super administrator';
  const first = organization
    ? `/dashboard/${organization.id}`
    : '/admin/dashboard';
  const name = `${session.user.firstName} ${session.user.lastName}`;
  const navigation = (
    <>
      <Brand href={first} platform={!organization} />
      {organization && (
        <Link
          className="org-switch"
          href="/organizations"
          title={organization.name}
          onClick={() => setMobileMenu(false)}
        >
          <Avatar name={organization.name} />
          <span>
            <strong>{organization.name}</strong>
            <small>{categoryLabels[organization.businessCategory]}</small>
          </span>
          <ArrowLeftRight className="trailing" />
        </Link>
      )}
      {organization && <BranchSwitcher />}
      <nav
        className="side-nav"
        aria-label={
          organization ? 'Organization navigation' : 'Platform navigation'
        }
      >
        {items.map(({ href, label, icon: Icon, count }) => (
          <Link
            key={href}
            className="nav-link"
            aria-current={active?.href === href ? 'page' : undefined}
            href={href}
            onClick={() => setMobileMenu(false)}
          >
            <Icon />
            {label}
            {!!count && <span className="nav-count">{count}</span>}
          </Link>
        ))}
        {manager && (
          <>
            <div className="nav-group">Coming later</div>
            {tenantSoon.map(([label, Icon]) => (
              <span
                key={label}
                className="nav-link nav-link-soon"
                aria-disabled="true"
              >
                <Icon />
                {label}
                <span className="nav-count">Soon</span>
              </span>
            ))}
          </>
        )}
      </nav>
      <div className="side-footer">
        <ShieldCheck />
        {role}
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">{navigation}</aside>
      {mobileMenu && (
        <Dialog
          title="Workspace navigation"
          onClose={() => setMobileMenu(false)}
        >
          <div className="mobile-nav">{navigation}</div>
        </Dialog>
      )}
      <div className="app-content">
        <header className="topbar">
          <button
            className="btn btn-ghost btn-icon mobile-nav-button"
            type="button"
            aria-label="Open navigation"
            aria-expanded={mobileMenu}
            onClick={() => setMobileMenu(true)}
          >
            <Menu />
          </button>
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href={first}>{organization?.name ?? 'Platform'}</Link>
            <ChevronRight />
            <span aria-current="page">
              {locked ? 'Not in your plan' : (active?.label ?? 'Overview')}
            </span>
          </nav>
          <div className="topbar-actions">
            <TopbarMeta
              base={organization ? first : undefined}
              open={
                activeSessions.filter(
                  (activeSession) => activeSession.status === 'OPEN',
                ).length
              }
              paused={
                activeSessions.filter(
                  (activeSession) => activeSession.status === 'PAUSED',
                ).length
              }
            />
            <ThemeToggle />
            <AccountMenu
              name={name}
              role={role}
              canSwitch={session.memberships.length > 0}
              securityHref={
                membership
                  ? `/dashboard/${membership.organization.id}/settings?tab=security`
                  : '/admin/account'
              }
              showPlatform={
                !!membership && session.user.platformRole === 'SUPER_ADMIN'
              }
            />
          </div>
        </header>
        <main className="app-page" id="main-content" tabIndex={-1}>
          {tenant && (
            <PlanNotice membership={tenant.membership} terms={tenant.terms} />
          )}
          {locked ? <NotInPlan manager={manager} /> : children}
        </main>
      </div>
    </div>
  );
}

export function ProtectedWorkspace({
  children,
  organizationId,
}: {
  children: ReactNode;
  organizationId?: string;
}) {
  const router = useRouter();
  const query = useSession();
  const session = query.data;
  const membership = session?.memberships.find(
    (item) => item.organization.id === organizationId?.toLowerCase(),
  );
  const settings = useSettings(membership?.organization.id);
  const terms = termsFrom(settings.data ?? defaultSettings);
  // Only asked when the queue screens would be hidden: an open session keeps
  // them until its last token is served.
  const features = membership?.plan.features ?? [];
  const openQueues = useQueues(
    membership &&
      !planShows(features, 'queue') &&
      canOperateQueue(membership.role)
      ? membership.organization.id
      : undefined,
  );
  const sessionOpen = !!openQueues.data?.some((queue) => queue.activeSession);
  useEffect(() => {
    if (session === null) router.replace('/login');
  }, [router, session]);

  if (!session)
    return (
      <main id="main-content" className="standalone-state" tabIndex={-1}>
        {query.isError ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <LoadingState label="Checking your session…" />
        )}
      </main>
    );
  const suspended = session.suspended.find(
    (item) => item.organization.id === organizationId?.toLowerCase(),
  );
  if (
    organizationId ? !membership : session.user.platformRole !== 'SUPER_ADMIN'
  )
    return (
      <main id="main-content" className="standalone-state" tabIndex={-1}>
        <Brand />
        <EmptyState
          title={
            suspended
              ? `${suspended.organization.name} is suspended`
              : 'You don’t have access to this workspace'
          }
          description={
            suspended
              ? 'The platform administrator has paused this organization. Contact them to restore access.'
              : 'Choose an organization where you have an active membership.'
          }
          icon={ShieldCheck}
        />
        <Link href="/organizations" className="btn btn-primary">
          Choose organization
        </Link>
      </main>
    );
  if (!membership)
    return <WorkspaceShell session={session}>{children}</WorkspaceShell>;
  const tenant: TenantWorkspace = {
    membership,
    userId: session.user.id,
    terms,
    shows: (screen) => planShows(features, screen, sessionOpen),
  };
  return (
    <BranchProvider organizationId={membership.organization.id}>
      <WorkspaceShell session={session} tenant={tenant}>
        <Tenant.Provider value={tenant}>{children}</Tenant.Provider>
      </WorkspaceShell>
    </BranchProvider>
  );
}
