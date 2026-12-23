'use client';

import { useQuery } from '@tanstack/react-query';
import type { Branch } from '@qms/types';
import { MapPin } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { listOptions } from '@/lib/api';
import { useQueues } from '@/features/queue/queue-data';

type BranchScope = {
  branches: Branch[];
  /** The chosen branch; undefined means every branch the member can see. */
  branch?: Branch;
  choose: (branchId?: string) => void;
};
const Scope = createContext<BranchScope>({ branches: [], choose: () => {} });
export const useBranch = () => useContext(Scope);

const storageKey = (organizationId: string) => `qms-branch:${organizationId}`;

// The API already limits branches to the member's own, so this list is
// exactly what the switcher offers.
export function useBranches(organizationId?: string) {
  const path = `/organizations/${organizationId}/branches?status=ACTIVE&sortBy=name&sortOrder=asc`;
  return useQuery({
    queryKey: ['data', path, 'all'],
    enabled: !!organizationId,
    queryFn: ({ signal }) => listOptions<Branch>(path, signal),
  });
}

// The choice lives in the URL so links keep it, and in local storage so the
// next visit starts where the member left off.
export function BranchProvider({
  organizationId,
  children,
}: {
  organizationId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const branches = useBranches(organizationId).data ?? [];
  const [stored, setStored] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : (window.localStorage.getItem(storageKey(organizationId)) ?? ''),
  );
  const fromUrl = params.get('branch');
  const wanted = fromUrl ?? stored;
  const branch =
    branches.length > 1
      ? branches.find(({ id }) => id === wanted.toLowerCase())
      : undefined;
  const withBranch = (branchId: string) => {
    const next = new URLSearchParams(params.toString());
    if (branchId) next.set('branch', branchId);
    else next.delete('branch');
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  useEffect(() => {
    if (fromUrl === null && stored && branches.length > 1)
      router.replace(withBranch(stored), { scroll: false });
  });
  const choose = (branchId = '') => {
    window.localStorage.setItem(storageKey(organizationId), branchId);
    setStored(branchId);
    router.replace(withBranch(branchId), { scroll: false });
  };
  return (
    <Scope.Provider value={{ branches, branch, choose }}>
      {children}
    </Scope.Provider>
  );
}

export function BranchSwitcher() {
  const { branches, branch, choose } = useBranch();
  if (!branches.length) return null;
  if (branches.length === 1)
    return (
      <div className="branch-switch" aria-label="Branch">
        <MapPin aria-hidden="true" />
        <span className="branch-switch-name" title={branches[0]?.name}>
          {branches[0]?.name}
        </span>
      </div>
    );
  return (
    <label className="branch-switch">
      <MapPin aria-hidden="true" />
      <select
        aria-label="Branch"
        title={branch?.name ?? 'All branches'}
        value={branch?.id ?? ''}
        onChange={(event) => choose(event.target.value)}
      >
        <option value="">All branches</option>
        {branches.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

// Queue screens show the chosen branch only; the request stays the same so
// switching is instant.
export function useBranchQueues(organizationId?: string) {
  const { branch } = useBranch();
  const queues = useQueues(organizationId);
  return {
    ...queues,
    data: branch
      ? queues.data?.filter((queue) => queue.branch.id === branch.id)
      : queues.data,
  };
}
