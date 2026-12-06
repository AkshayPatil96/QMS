'use client';

import {
  ArrowLeftRight,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  ListChecks,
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
  roleLabels,
  termsFrom,
  type Terms,
} from '@/lib/presentation';
import { useSession, type Session } from './session';

type TenantWorkspace = {
  membership: SessionMembership;
  userId: string;
  terms: Terms;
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
};

function navItems(membership?: SessionMembership, terms?: Terms): NavItem[] {
  if (!membership)
    return [
      { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
      { label: 'Organizations', href: '/admin/organizations', icon: Building2 },
    ];
  const base = `/dashboard/${membership.organization.id}`;
  const items = [
    { label: 'Overview', href: base, icon: LayoutDashboard, exact: true },
    { label: 'Branches', href: `${base}/branches`, icon: Building2 },
    {
      label: terms?.services ?? 'Services',
      href: `${base}/services`,
      icon: ListChecks,
    },
    {
      label: terms?.providers ?? 'Providers',
      href: `${base}/providers`,
      icon: BriefcaseBusiness,
    },
  ];
  if (canManage(membership.role))
    items.push({ label: 'Staff', href: `${base}/staff`, icon: Users });
  items.push({ label: 'Settings', href: `${base}/settings`, icon: Settings });
  return items;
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
}: {
  name: string;
  role: string;
  canSwitch: boolean;
  showPlatform: boolean;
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
  membership,
  terms,
  children,
}: {
  session: Session;
  membership?: SessionMembership;
  terms?: Terms;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileMenu, setMobileMenu] = useState(false);
  const items = navItems(membership, terms);
  const active = items.find(
    (item) =>
      pathname === item.href ||
      (!item.exact && pathname.startsWith(`${item.href}/`)),
  );
  const organization = membership?.organization;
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
      <nav
        className="side-nav"
        aria-label={
          organization ? 'Organization navigation' : 'Platform navigation'
        }
      >
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            className="nav-link"
            aria-current={active?.href === href ? 'page' : undefined}
            href={href}
            onClick={() => setMobileMenu(false)}
          >
            <Icon />
            {label}
          </Link>
        ))}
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
            <span aria-current="page">{active?.label ?? 'Overview'}</span>
          </nav>
          <div className="topbar-actions">
            <ThemeToggle />
            <AccountMenu
              name={name}
              role={role}
              canSwitch={session.memberships.length > 0}
              showPlatform={
                !!membership && session.user.platformRole === 'SUPER_ADMIN'
              }
            />
          </div>
        </header>
        <main className="app-page" id="main-content" tabIndex={-1}>
          {children}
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
  if (
    organizationId ? !membership : session.user.platformRole !== 'SUPER_ADMIN'
  )
    return (
      <main id="main-content" className="standalone-state" tabIndex={-1}>
        <Brand />
        <EmptyState
          title="You don’t have access to this workspace"
          description="Choose an organization where you have an active membership."
          icon={ShieldCheck}
        />
        <Link href="/organizations" className="btn btn-primary">
          Choose organization
        </Link>
      </main>
    );
  return (
    <WorkspaceShell
      session={session}
      membership={membership}
      terms={membership ? terms : undefined}
    >
      {membership ? (
        <Tenant.Provider value={{ membership, userId: session.user.id, terms }}>
          {children}
        </Tenant.Provider>
      ) : (
        children
      )}
    </WorkspaceShell>
  );
}
