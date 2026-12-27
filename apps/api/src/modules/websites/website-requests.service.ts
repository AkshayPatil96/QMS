import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@qms/database';
import type {
  CustomWebsiteOffer,
  PlatformWebsiteRequest,
  WebsiteRequest,
} from '@qms/types';
import { customSites, type CustomSiteName } from '@qms/validation';
import type { PageDto } from '../../common/dto.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { requireFeature } from '../subscriptions/plan.js';
import type {
  AskForCustomWebsiteDto,
  UpdateWebsiteRequestDto,
} from './website-request.dto.js';

const requestSource = {
  include: {
    organization: {
      select: {
        id: true,
        name: true,
        website: { select: { customSite: true } },
        subscription: {
          select: { features: { where: { websiteTier: 'CUSTOM' } } },
        },
      },
    },
    createdBy: { select: { firstName: true, lastName: true } },
  },
} satisfies Prisma.WebsiteRequestDefaultArgs;
type Source = Prisma.WebsiteRequestGetPayload<typeof requestSource>;

const open = { closedAt: null };
const demoNames = Object.entries(customSites)
  .filter(([, { demo }]) => demo)
  .map(([name]) => name as CustomSiteName);

/** The fields are listed one by one, so the operator's note never comes along. */
const toView = ({ organization, ...request }: Source): WebsiteRequest => ({
  // The clinic sees its new design in the preview once both are there.
  state:
    organization.website?.customSite &&
    organization.subscription?.features.length
      ? 'READY'
      : request.agreedAt
        ? 'MAKING'
        : 'ASKED',
  links: request.links,
  wishes: request.wishes,
  phone: request.phone,
  pricePaise: request.pricePaise,
  createdAt: request.createdAt.toISOString(),
});

const toPlatformView = (request: Source): PlatformWebsiteRequest => ({
  ...toView(request),
  id: request.id,
  organization: {
    id: request.organization.id,
    name: request.organization.name,
  },
  createdBy: request.createdBy,
  agreedAt: request.agreedAt?.toISOString() ?? null,
  note: request.note,
});

/** Clinics ask for a website designed only for them; the operator follows up. */
@Injectable()
export class WebsiteRequestsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  /** The clinic's open request and the demos that visitors can open now. */
  async offer(organizationId: string): Promise<CustomWebsiteOffer> {
    const sitesDomain = this.config.get('SITES_DOMAIN', { infer: true });
    const [request, demos] = await Promise.all([
      this.prisma.websiteRequest.findFirst({
        where: { organizationId, ...open },
        ...requestSource,
      }),
      sitesDomain
        ? this.prisma.website.findMany({
            where: {
              customSite: { in: demoNames },
              publishedVersion: { customSite: { in: demoNames } },
              organization: { status: 'ACTIVE' },
            },
            select: { customSite: true, address: true },
          })
        : [],
    ]);
    return {
      request: request && toView(request),
      demos: demoNames.flatMap((name) =>
        demos
          .filter(({ customSite }) => customSite === name)
          .map(({ address }) => ({ name, host: `${address}.${sitesDomain}` })),
      ),
    };
  }

  async ask(
    actorUserId: string,
    organizationId: string,
    input: AskForCustomWebsiteDto,
  ): Promise<WebsiteRequest> {
    if (!input.links.length && !input.wishes)
      throw new BadRequestException(
        'Add a website you like or tell us what you have in mind',
      );
    try {
      return await this.prisma.$transaction(async (tx) => {
        await requireFeature(tx, organizationId, ['WEBSITE']);
        const website = await tx.website.findUnique({
          where: { organizationId },
          select: { customSite: true },
        });
        if (website?.customSite)
          throw new ConflictException(
            'You already have a custom website. Contact us to change its design.',
          );
        const request = await tx.websiteRequest.create({
          data: { ...input, organizationId, createdByUserId: actorUserId },
          ...requestSource,
        });
        await this.audit(tx, actorUserId, request, 'website.request_created', {
          links: input.links.length,
        });
        return toView(request);
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException(
          'We already have your request and will call you',
        );
      throw error;
    }
  }

  /** Open requests, oldest first. */
  async list({ page, limit }: PageDto) {
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.websiteRequest.findMany({
          where: open,
          ...requestSource,
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.websiteRequest.count({ where: open }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: items.map(toPlatformView), total, page, limit };
  }

  update(
    actorUserId: string,
    id: string,
    { pricePaise, note, closed }: UpdateWebsiteRequestDto,
  ): Promise<PlatformWebsiteRequest> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM website_requests WHERE id = ${id}::uuid FOR UPDATE`;
      const before = await tx.websiteRequest.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('Request not found');
      if (before.closedAt)
        throw new ConflictException('This request is already closed');
      const request = await tx.websiteRequest.update({
        where: { id },
        data: {
          note,
          ...(pricePaise !== undefined &&
            pricePaise !== before.pricePaise && {
              pricePaise,
              agreedAt: pricePaise === null ? null : new Date(),
            }),
          ...(closed && { closedAt: new Date() }),
        },
        ...requestSource,
      });
      await this.audit(tx, actorUserId, request, 'website.request_updated', {
        before: { pricePaise: before.pricePaise },
        after: { pricePaise: request.pricePaise, closed: !!closed },
      });
      return toPlatformView(request);
    });
  }

  private audit(
    tx: Prisma.TransactionClient,
    actorUserId: string,
    { id, organization }: Source,
    action: string,
    metadata: Prisma.InputJsonObject,
  ) {
    return tx.auditLog.create({
      data: {
        actorUserId,
        organizationId: organization.id,
        action,
        entityType: 'WebsiteRequest',
        entityId: id,
        metadata,
      },
    });
  }
}
