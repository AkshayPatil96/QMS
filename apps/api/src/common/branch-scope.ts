import { NotFoundException } from '@nestjs/common';

// branchIds null or missing means every branch in the organization.
export type BranchScope = {
  organizationId: string;
  branchIds?: string[] | null;
};

export function canSeeBranch({ branchIds }: BranchScope, branchId: string) {
  return !branchIds || branchIds.includes(branchId.toLowerCase());
}

// Prisma filter for any model with a branchId column. A branch outside the
// scope matches nothing, so callers answer with their usual 404.
export function branchWhere(scope: BranchScope, branchId?: string) {
  if (!scope.branchIds) return { branchId };
  if (branchId === undefined) return { branchId: { in: scope.branchIds } };
  return {
    branchId: canSeeBranch(scope, branchId) ? branchId : { in: [] },
  };
}

export function requireBranch(
  scope: BranchScope,
  branchId: string,
  message: string,
) {
  if (!canSeeBranch(scope, branchId)) throw new NotFoundException(message);
}
