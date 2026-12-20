import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@qms/database';
import type {
  StaffInvitation,
  StaffInvitationPreview,
  StaffInvitationResult,
  StaffInviteRole,
} from '@qms/types';
import type { TenantContext } from '../../common/access.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { requireStrongPassword } from '../../common/password-policy.js';
import { hashPassword } from '../auth/password.js';
import {
  checkBranchGrant,
  MembershipsService,
  requireRoleManagement,
  writeBranches,
} from '../memberships/memberships.service.js';
import { sendStaffInvitation } from './resend.js';

const inviteSelect = {
  id: true,
  email: true,
  role: true,
  branchIds: true,
  expiresAt: true,
} as const;
const digest = (code: string) =>
  createHash('sha256').update(code).digest('hex');

function inviteView(
  invite: Prisma.StaffInvitationGetPayload<{ select: typeof inviteSelect }>,
): StaffInvitation {
  return {
    ...invite,
    role: invite.role as StaffInviteRole,
    expiresAt: invite.expiresAt.toISOString(),
  };
}

@Injectable()
export class StaffInvitationsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly memberships: MembershipsService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async list(tenant: TenantContext, page: number, limit: number) {
    const { organizationId, branchIds } = tenant;
    // A member limited to some branches sees only invitations inside them.
    const outside = branchIds
      ? (
          await this.prisma.branch.findMany({
            where: { organizationId, id: { notIn: branchIds } },
            select: { id: true },
          })
        ).map(({ id }) => id)
      : [];
    const where: Prisma.StaffInvitationWhereInput = {
      organizationId,
      ...(branchIds && {
        branchIds: { isEmpty: false },
        NOT: { branchIds: { hasSome: outside } },
      }),
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.staffInvitation.findMany({
          where,
          select: inviteSelect,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.staffInvitation.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: items.map(inviteView), total, page, limit };
  }

  async issue(
    tenant: TenantContext,
    actorId: string,
    request:
      | { email: string; role: StaffInviteRole; branchIds?: string[] }
      | { id: string },
  ): Promise<StaffInvitationResult> {
    const { organizationId } = tenant;
    const delivery = this.emailSettings();
    const code = randomBytes(32).toString('base64url');
    const tokenHash = digest(code);
    const expiresAt = new Date(Date.now() + 86400000);
    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const actor = await this.memberships.lockManager(
          tx,
          organizationId,
          actorId,
        );
        const input =
          'id' in request
            ? await this.getById(tx, tenant, request.id)
            : request;
        const previous = 'id' in input;
        requireRoleManagement(actor, input.role);
        // A resend keeps the invitation's branches; it only checks that a
        // limited member stays inside their own. Invitations from before
        // branch access have none and keep every branch.
        const branchIds =
          previous && !tenant.branchIds
            ? input.branchIds
            : await checkBranchGrant(tx, tenant, input.role, input.branchIds);
        const user = await tx.user.findUnique({
          where: { email: input.email },
          select: { id: true, status: true, passwordHash: true },
        });
        if (user) {
          if (user.status !== 'ACTIVE' || !user.passwordHash)
            throw new ConflictException(
              'This account must finish its existing setup or be reactivated first',
            );
          await this.requireNewMembership(tx, organizationId, user.id);
        }
        const data = { tokenHash, expiresAt, invitedById: actorId };
        const invite = previous
          ? await tx.staffInvitation.update({
              where: { id: input.id, organizationId },
              data,
              select: inviteSelect,
            })
          : await tx.staffInvitation.create({
              data: {
                ...data,
                organizationId,
                email: input.email,
                role: input.role,
                branchIds,
              },
              select: inviteSelect,
            });
        const organization = await tx.organization.findUniqueOrThrow({
          where: { id: organizationId },
          select: { name: true },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: actorId,
            action: previous
              ? 'staff_invitation.reissued'
              : 'staff_invitation.created',
            entityType: 'StaffInvitation',
            entityId: invite.id,
            metadata: { role: invite.role },
          },
        });
        return {
          invite: inviteView(invite),
          organizationName: organization.name,
        };
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException(
          'An invitation already exists. Resend it from Staff.',
        );
      throw error;
    }
    if (!delivery) return { ...result.invite, delivery: 'copy', code };
    const status = await sendStaffInvitation(delivery, {
      email: result.invite.email,
      organizationName: result.organizationName,
      code,
      tokenHash,
    });
    return { ...result.invite, delivery: status };
  }

  async revoke(tenant: TenantContext, actorId: string, id: string) {
    const { organizationId } = tenant;
    await this.prisma.$transaction(async (tx) => {
      const actor = await this.memberships.lockManager(
        tx,
        organizationId,
        actorId,
      );
      const invite = await this.getById(tx, tenant, id);
      requireRoleManagement(actor, invite.role);
      await tx.staffInvitation.delete({ where: { id, organizationId } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: actorId,
          action: 'staff_invitation.revoked',
          entityType: 'StaffInvitation',
          entityId: id,
        },
      });
    });
  }

  async preview(code: string): Promise<StaffInvitationPreview> {
    const invite = await this.getByCode(this.prisma, digest(code));
    const account = await this.prisma.user.findUnique({
      where: { email: invite.email },
      select: { id: true },
    });
    return {
      email: invite.email,
      organizationName: invite.invitedBy.organization.name,
      account: account ? 'existing' : 'new',
    };
  }

  async accept(
    code: string,
    identity:
      | { userId: string }
      | { firstName: string; lastName: string; password: string },
  ) {
    const tokenHash = digest(code);
    const initial = await this.getByCode(this.prisma, tokenHash);
    if (!('userId' in identity))
      requireStrongPassword(identity.password, initial.email);
    const credentials =
      'userId' in identity
        ? null
        : {
            firstName: identity.firstName,
            lastName: identity.lastName,
            passwordHash: await hashPassword(identity.password),
          };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { organizationId } = initial;
        await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
        const invite = await this.getByCode(tx, tokenHash);
        const issuer = await this.memberships.lockManager(
          tx,
          organizationId,
          invite.invitedById,
        );
        requireRoleManagement(issuer, invite.role);
        const account = await tx.user.findUnique({
          where: { email: invite.email },
          select: { id: true, status: true, passwordHash: true },
        });
        let userId;
        if ('userId' in identity) {
          if (
            account?.id !== identity.userId ||
            account.status !== 'ACTIVE' ||
            !account.passwordHash
          )
            throw new ForbiddenException(
              'Sign in with the invited email address',
            );
          userId = account.id;
        } else {
          if (account)
            throw new ConflictException(
              'Sign in with your existing QMS account to accept this invitation',
            );
          const created = await tx.user.create({
            data: { email: invite.email, ...credentials! },
            select: { id: true },
          });
          userId = created.id;
        }
        await this.requireNewMembership(tx, organizationId, userId);
        const { id: membershipId } = await tx.membership.create({
          data: { organizationId, userId, role: invite.role },
          select: { id: true },
        });
        // Branches never get deleted, so the invited ones still exist.
        await writeBranches(tx, organizationId, membershipId, invite.branchIds);
        const consumed = await tx.staffInvitation.deleteMany({
          where: {
            id: invite.id,
            organizationId,
            tokenHash,
            expiresAt: { gt: new Date() },
          },
        });
        if (!consumed.count)
          throw new NotFoundException('Invalid or expired staff invitation');
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: userId,
            action: 'staff_invitation.accepted',
            entityType: 'StaffInvitation',
            entityId: invite.id,
            metadata: { role: invite.role },
          },
        });
        return { organizationId };
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException(
          'This account already exists. Sign in to accept the invitation.',
        );
      throw error;
    }
  }

  private async requireNewMembership(
    tx: Prisma.TransactionClient,
    organizationId: string,
    userId: string,
  ) {
    const member = await tx.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: { id: true },
    });
    if (member)
      throw new ConflictException(
        'This account already has a staff record. Manage its access in Staff.',
      );
  }

  // A member limited to some branches only reaches invitations inside them.
  private async getById(
    tx: Prisma.TransactionClient,
    { organizationId, branchIds }: TenantContext,
    id: string,
  ) {
    const invite = await tx.staffInvitation.findUnique({
      where: { organizationId, id },
      select: inviteSelect,
    });
    if (
      !invite ||
      (branchIds &&
        (!invite.branchIds.length ||
          invite.branchIds.some((branchId) => !branchIds.includes(branchId))))
    )
      throw new NotFoundException('Staff invitation not found');
    return invite;
  }

  private async getByCode(
    tx: Pick<DatabaseClient, 'staffInvitation'>,
    tokenHash: string,
  ) {
    const invite = await tx.staffInvitation.findUnique({
      where: {
        tokenHash,
        expiresAt: { gt: new Date() },
        invitedBy: { organization: { status: 'ACTIVE' } },
      },
      select: {
        ...inviteSelect,
        organizationId: true,
        invitedById: true,
        invitedBy: { select: { organization: { select: { name: true } } } },
      },
    });
    if (!invite)
      throw new NotFoundException('Invalid or expired staff invitation');
    return invite;
  }

  private emailSettings() {
    if (this.config.get('NODE_ENV', { infer: true }) !== 'production')
      return null;
    const apiKey = this.config.get('RESEND_API_KEY', { infer: true });
    const from = this.config.get('STAFF_INVITE_FROM_EMAIL', { infer: true });
    const webUrl = this.config.get('APP_WEB_URL', { infer: true });
    if (!apiKey || !from || !webUrl)
      throw new ServiceUnavailableException(
        'Staff invitation email is not configured',
      );
    return { apiKey, from, webUrl };
  }
}
