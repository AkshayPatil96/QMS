import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@qms/database';
import type {
  OrganizationWebsite,
  SiteContent,
  SiteDesign,
  SiteDomainRecord,
  Website,
  WebsiteVersion,
} from '@qms/types';
import {
  freeSiteAddress,
  isSiteAddress,
  siteContentSchema,
  siteDesigns,
  siteDomain,
} from '@qms/validation';
import { starterSite } from '@qms/validation/site-template';
import { isDeepStrictEqual } from 'node:util';
import type { PageDto } from '../../common/dto.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import {
  DomainTakenException,
  VERCEL,
  type Vercel,
} from '../../infrastructure/vercel.js';
import { requireFeature } from '../subscriptions/plan.js';
import { siteFindings } from './site-checks.js';
import { sitePhotoIds } from './site-content.js';
import { SitesService } from './sites.service.js';
import type { PublishWebsiteDto, SaveDraftDto } from './website.dto.js';

const versionSelect = {
  id: true,
  number: true,
  publishedAt: true,
  publishedBy: { select: { firstName: true, lastName: true } },
} satisfies Prisma.WebsiteVersionSelect;
type Version = Prisma.WebsiteVersionGetPayload<{
  select: typeof versionSelect;
}>;

const websiteSource = {
  include: {
    publishedVersion: {
      select: { ...versionSelect, content: true, customSite: true },
    },
  },
} satisfies Prisma.WebsiteDefaultArgs;
type Source = Prisma.WebsiteGetPayload<typeof websiteSource>;

type Names = Record<string, Record<string, string> | undefined> | null;

const toVersion = ({ id, number, publishedAt, publishedBy }: Version) =>
  ({
    id,
    number,
    publishedAt: publishedAt.toISOString(),
    publishedBy,
  }) satisfies WebsiteVersion;

/** Whether both are the same domain or one is part of the other. */
const overlap = (a: string, b: string) =>
  a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

const notNow =
  'Your plan is paused or does not include a website, so this can’t be done now';
const changedSince =
  'Someone changed the website after you opened it. Reload the page to see their version.';

/** The clinic's side of its website: the draft, publishing and history. */
@Injectable()
export class WebsiteService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly sites: SitesService,
    private readonly config: ConfigService<Environment, true>,
    @Inject(VERCEL) private readonly vercel: Vercel,
  ) {}

  async get(organizationId: string): Promise<Website | null> {
    const website = await this.read(this.prisma, organizationId);
    return website && this.toView(website);
  }

  async create(
    actorUserId: string,
    organizationId: string,
    design: SiteDesign,
  ): Promise<Website> {
    const draft = await this.starter(organizationId, design);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await requireFeature(tx, organizationId, ['WEBSITE'], notNow);
        if (await this.read(tx, organizationId))
          throw new ConflictException('Your website already exists');
        const { slug } = await tx.organization.findUniqueOrThrow({
          where: { id: organizationId },
          select: { slug: true },
        });
        const address = await this.freeAddress(tx, slug);
        const website = await tx.website.create({
          data: { organizationId, address, draft },
          ...websiteSource,
        });
        await this.audit(tx, actorUserId, organizationId, 'website.created', {
          design,
          address,
        });
        return this.toView(website);
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException(
          'Your website was just created by someone else. Reload the page.',
        );
      throw error;
    }
  }

  async saveDraft(
    organizationId: string,
    { content, updatedAt }: SaveDraftDto,
  ): Promise<Website> {
    const checked = siteContentSchema.safeParse(content);
    if (!checked.success)
      throw new BadRequestException(
        checked.error.issues
          .slice(0, 10)
          .map(({ path, message }) => [...path, message].join(': ')),
      );
    const ids = sitePhotoIds(checked.data);
    const ready =
      ids.length &&
      (await this.prisma.mediaAsset.count({
        where: {
          organizationId,
          id: { in: ids },
          kind: 'SITE_PHOTO',
          status: 'READY',
        },
      }));
    if (ready !== ids.length)
      throw new UnprocessableEntityException(
        'A photo did not finish uploading. Add it again.',
      );
    return this.replaceDraft(organizationId, updatedAt, checked.data);
  }

  /** The draft as visitors would see it, or a new site when there is none. */
  async preview(organizationId: string) {
    const website = await this.read(this.prisma, organizationId);
    return this.sites.preview(
      organizationId,
      website
        ? siteContentSchema.parse(website.draft)
        : await this.starter(organizationId, siteDesigns[0]),
    );
  }

  async checks(organizationId: string) {
    const { draft } = await this.find(this.prisma, organizationId);
    return this.findings(organizationId, draft);
  }

  async publish(
    actorUserId: string,
    organizationId: string,
    { updatedAt, confirmed, approveLegal }: PublishWebsiteDto,
  ): Promise<Website> {
    const website = await this.find(this.prisma, organizationId);
    if (website.updatedAt.getTime() !== updatedAt.getTime())
      throw new ConflictException(changedSince);
    const findings = await this.findings(organizationId, website.draft);
    return this.prisma.$transaction(async (tx) => {
      await requireFeature(tx, organizationId, ['WEBSITE'], notNow);
      // The same updatedAt means the draft is still the one that was checked.
      const { draft, legalApprovedAt, ...current } = await this.lock(
        tx,
        organizationId,
      );
      if (current.updatedAt.getTime() !== updatedAt.getTime())
        throw new ConflictException(changedSince);
      if (findings.length && !confirmed)
        throw new ConflictException(
          'Read the warnings and confirm them before you publish',
        );
      if (!legalApprovedAt && !approveLegal)
        throw new ConflictException(
          'Read and approve your Terms and Privacy pages before you publish',
        );
      const { _max: latest } = await tx.websiteVersion.aggregate({
        where: { organizationId },
        _max: { number: true },
      });
      const version = await tx.websiteVersion.create({
        data: {
          organizationId,
          number: (latest.number ?? 0) + 1,
          content: draft as Prisma.InputJsonValue,
          customSite: current.customSite,
          publishedByUserId: actorUserId,
        },
      });
      const published = await tx.website.update({
        where: { organizationId },
        data: {
          publishedVersionId: version.id,
          ...(!legalApprovedAt && {
            legalApprovedAt: new Date(),
            legalApprovedByUserId: actorUserId,
          }),
          // The draft did not change, so other open editors can keep saving.
          updatedAt: current.updatedAt,
        },
        ...websiteSource,
      });
      // Visitors have the design the clinic asked for, so the request is done.
      if (current.customSite)
        await tx.websiteRequest.updateMany({
          where: {
            organizationId,
            closedAt: null,
            organization: {
              subscription: { features: { some: { websiteTier: 'CUSTOM' } } },
            },
          },
          data: { closedAt: new Date() },
        });
      await this.audit(tx, actorUserId, organizationId, 'website.published', {
        version: version.number,
        warnings: findings.map(({ message }) => message),
      });
      return this.toView(published);
    });
  }

  unpublish(actorUserId: string, organizationId: string): Promise<Website> {
    return this.prisma.$transaction(async (tx) => {
      const website = await this.lock(tx, organizationId);
      const { publishedVersion, updatedAt } = website;
      if (!publishedVersion) return this.toView(website);
      const offline = await tx.website.update({
        where: { organizationId },
        data: { publishedVersionId: null, updatedAt },
        ...websiteSource,
      });
      await this.audit(tx, actorUserId, organizationId, 'website.unpublished', {
        version: publishedVersion.number,
      });
      return this.toView(offline);
    });
  }

  async versions(organizationId: string, { page, limit }: PageDto) {
    const where = { organizationId };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.websiteVersion.findMany({
          where,
          select: versionSelect,
          orderBy: { number: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.websiteVersion.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: items.map(toVersion), total, page, limit };
  }

  /** Copies an earlier version into the draft. Visitors see no change. */
  async restore(
    organizationId: string,
    id: string,
    updatedAt: Date,
  ): Promise<Website> {
    const version = await this.prisma.websiteVersion.findUnique({
      where: { organizationId_id: { organizationId, id } },
      select: { content: true },
    });
    if (!version) throw new NotFoundException('Version not found');
    return this.replaceDraft(
      organizationId,
      updatedAt,
      siteContentSchema.parse(version.content),
    );
  }

  async getForOperator(
    organizationId: string,
  ): Promise<OrganizationWebsite | null> {
    const website = await this.read(this.prisma, organizationId);
    return website && this.toOperatorView(website);
  }

  async setAddress(
    actorUserId: string,
    organizationId: string,
    address: string,
  ): Promise<OrganizationWebsite> {
    if (!isSiteAddress(address))
      throw new BadRequestException(
        'Use 3 to 63 small letters, digits and dashes. Some names, such as www and mail, are kept for us.',
      );
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await this.lock(tx, organizationId);
        if (before.address === address) return this.toOperatorView(before);
        const website = await tx.website.update({
          where: { organizationId },
          data: { address, updatedAt: before.updatedAt },
          ...websiteSource,
        });
        await this.audit(
          tx,
          actorUserId,
          organizationId,
          'website.address_changed',
          { before: before.address, after: address },
        );
        return this.toOperatorView(website);
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException(
          `Another clinic has this address. ${await this.freeAddress(this.prisma, address)} is free.`,
        );
      throw error;
    }
  }

  /** Visitors see a newly connected design from the next publish. */
  async setCustomSite(
    actorUserId: string,
    organizationId: string,
    customSite: string | null,
  ): Promise<OrganizationWebsite> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await this.lock(tx, organizationId);
        if (before.customSite === customSite)
          return this.toOperatorView(before);
        const website = await tx.website.update({
          where: { organizationId },
          data: { customSite, updatedAt: before.updatedAt },
          ...websiteSource,
        });
        await this.audit(
          tx,
          actorUserId,
          organizationId,
          'website.custom_site_changed',
          { before: before.customSite, after: customSite },
        );
        return this.toOperatorView(website);
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('This design belongs to another clinic');
      throw error;
    }
  }

  async connectDomain(
    actorUserId: string,
    organizationId: string,
    input: string,
  ): Promise<OrganizationWebsite> {
    const domain = siteDomain(input);
    if (!domain)
      throw new BadRequestException(
        'Enter the clinic’s domain, such as citycare.in',
      );
    // Removing one of ours later would take our own app or every site down.
    const appUrl = this.config.get('APP_WEB_URL', { infer: true });
    const ours = [
      'vercel.app',
      this.config.get('SITES_DOMAIN', { infer: true }),
      appUrl && new URL(appUrl).hostname,
    ];
    if (ours.some((host) => host && overlap(domain, host)))
      throw new BadRequestException('This domain is ours, not a clinic’s');
    this.requireNoOther(await this.find(this.prisma, organizationId), domain);
    const check = await this.vercel.connect(domain);
    try {
      return await this.saveDomain(organizationId, domain, check, actorUserId);
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('Another clinic has this domain');
      throw error;
    }
  }

  /** Reads again which DNS records are missing. */
  async checkDomain(organizationId: string): Promise<OrganizationWebsite> {
    const { domain, domainRecords } = await this.find(
      this.prisma,
      organizationId,
    );
    if (!domain) throw new NotFoundException('There is no domain to check');
    try {
      const check = await this.vercel.connect(domain);
      return await this.saveDomain(organizationId, domain, check);
    } catch (error) {
      // Someone else has it now, so the free address must stop leading there.
      if (error instanceof DomainTakenException)
        await this.saveDomain(organizationId, domain, {
          active: false,
          records: (domainRecords as SiteDomainRecord[]).map((record) => ({
            ...record,
            ok: false,
          })),
        });
      throw error;
    }
  }

  async removeDomain(
    actorUserId: string,
    organizationId: string,
  ): Promise<OrganizationWebsite> {
    const website = await this.find(this.prisma, organizationId);
    const { domain } = website;
    if (!domain) return this.toOperatorView(website);
    await this.vercel.remove(domain);
    return this.prisma.$transaction(async (tx) => {
      const before = await this.lock(tx, organizationId);
      this.requireNoOther(before, domain);
      const freed = await tx.website.update({
        where: { organizationId },
        data: {
          domain: null,
          domainActiveAt: null,
          domainCheckedAt: null,
          domainRecords: Prisma.DbNull,
          updatedAt: before.updatedAt,
        },
        ...websiteSource,
      });
      await this.audit(
        tx,
        actorUserId,
        organizationId,
        'website.domain_removed',
        { domain },
      );
      return this.toOperatorView(freed);
    });
  }

  private requireNoOther({ domain }: Source, wanted: string) {
    if (domain && domain !== wanted)
      throw new ConflictException(
        `A clinic can have one domain. Remove ${domain} first.`,
      );
  }

  /** Saves a check. With an actor, it may also give the clinic the domain. */
  private saveDomain(
    organizationId: string,
    domain: string,
    { active, records }: Awaited<ReturnType<Vercel['connect']>>,
    actorUserId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.lock(tx, organizationId);
      this.requireNoOther(before, domain);
      if (!before.domain && !actorUserId)
        throw new ConflictException('The domain was removed in the meantime');
      const now = new Date();
      const website = await tx.website.update({
        where: { organizationId },
        data: {
          domain,
          domainActiveAt: active ? (before.domainActiveAt ?? now) : null,
          domainCheckedAt: now,
          domainRecords: records,
          updatedAt: before.updatedAt,
        },
        ...websiteSource,
      });
      if (!before.domain && actorUserId)
        await this.audit(
          tx,
          actorUserId,
          organizationId,
          'website.domain_connected',
          { domain },
        );
      return this.toOperatorView(website);
    });
  }

  private read(
    client: Pick<DatabaseClient, 'website'>,
    organizationId: string,
  ): Promise<Source | null> {
    return client.website.findUnique({
      where: { organizationId },
      ...websiteSource,
    });
  }

  private async find(
    client: Pick<DatabaseClient, 'website'>,
    organizationId: string,
  ) {
    const website = await this.read(client, organizationId);
    if (!website) throw new NotFoundException('There is no website yet');
    return website;
  }

  private async lock(tx: Prisma.TransactionClient, organizationId: string) {
    await tx.$queryRaw`SELECT 1 FROM websites WHERE organization_id = ${organizationId}::uuid FOR UPDATE`;
    return this.find(tx, organizationId);
  }

  private async replaceDraft(
    organizationId: string,
    updatedAt: Date,
    draft: SiteContent,
  ) {
    const { count } = await this.prisma.website.updateMany({
      where: { organizationId, updatedAt },
      data: { draft },
    });
    const website = await this.find(this.prisma, organizationId);
    if (!count) throw new ConflictException(changedSince);
    return this.toView(website);
  }

  private async findings(organizationId: string, draft: Prisma.JsonValue) {
    return siteFindings(
      await this.sites.preview(organizationId, siteContentSchema.parse(draft)),
    );
  }

  private async freeAddress(
    client: Pick<DatabaseClient, 'website'>,
    name: string,
  ) {
    const taken = await client.website.findMany({
      where: { address: { startsWith: name.slice(0, 3) } },
      select: { address: true },
    });
    return freeSiteAddress(
      name,
      taken.map(({ address }) => address),
    );
  }

  private async starter(organizationId: string, design: SiteDesign) {
    const { name, translations, branches } =
      await this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: {
          name: true,
          translations: true,
          branches: {
            // Open branches first; the oldest is usually the main one.
            orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
            take: 1,
            select: { city: true, establishmentType: true, translations: true },
          },
        },
      });
    const names = translations as Names;
    const branch = branches[0];
    const cities = branch?.translations as Names | undefined;
    return siteContentSchema.parse(
      starterSite({
        design,
        languages: [
          'en',
          ...(['mr', 'hi'] as const).filter((lang) => names?.[lang]?.name),
        ],
        name: { en: name, mr: names?.mr?.name, hi: names?.hi?.name },
        city: {
          en: branch?.city,
          mr: cities?.mr?.city,
          hi: cities?.hi?.city,
        },
        establishmentType: branch?.establishmentType,
      }),
    );
  }

  private host(address: string) {
    const domain = this.config.get('SITES_DOMAIN', { infer: true });
    return domain ? `${address}.${domain}` : null;
  }

  private toOperatorView(website: Source): OrganizationWebsite {
    const { address, publishedVersion, domain, domainCheckedAt } = website;
    return {
      address,
      host: this.host(address),
      domain:
        domain && domainCheckedAt
          ? {
              name: domain,
              active: !!website.domainActiveAt,
              checkedAt: domainCheckedAt.toISOString(),
              records: website.domainRecords as SiteDomainRecord[],
            }
          : null,
      published: publishedVersion && toVersion(publishedVersion),
      customSite: website.customSite,
    };
  }

  private toView(website: Source): Website {
    const { updatedAt, legalApprovedAt, publishedVersion } = website;
    // Read the same way as visitors get it, so an old design's name is never
    // sent and is not a change either.
    const draft = siteContentSchema.parse(website.draft);
    return {
      ...this.toOperatorView(website),
      draft,
      updatedAt: updatedAt.toISOString(),
      legalApproved: !!legalApprovedAt,
      changed:
        !publishedVersion ||
        publishedVersion.customSite !== website.customSite ||
        !isDeepStrictEqual(
          draft,
          siteContentSchema.parse(publishedVersion.content),
        ),
    };
  }

  private audit(
    tx: Prisma.TransactionClient,
    actorUserId: string,
    organizationId: string,
    action: string,
    metadata: Prisma.InputJsonObject,
  ) {
    return tx.auditLog.create({
      data: {
        actorUserId,
        organizationId,
        action,
        entityType: 'Website',
        entityId: organizationId,
        metadata,
      },
    });
  }
}
