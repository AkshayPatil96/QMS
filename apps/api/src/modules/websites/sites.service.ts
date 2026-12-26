import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@qms/database';
import type {
  LiveSite,
  MovedSite,
  PublicSite,
  PublicSiteDoctor,
  PublicSiteService,
  RateCard,
  SiteContent,
} from '@qms/types';
import {
  siteAddressOf,
  siteContentSchema,
  siteDomain,
  visibleSite,
} from '@qms/validation';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { STORAGE, Storage } from '../../infrastructure/storage.js';
import {
  publicBranch,
  publicDoctor,
} from '../organizations/rate-card.service.js';
import { publicQueues } from '../queues/queue-session.js';
import { calendarDay, canStart, planAt } from '../subscriptions/plan.js';
import { doctorSlugs, sitePhotoIds } from './site-content.js';

const active = { status: 'ACTIVE' } as const;

const clinicSource = {
  name: true,
  slug: true,
  phone: true,
  timezone: true,
  logoUrl: true,
  brandColor: true,
  translations: true,
  branches: {
    where: active,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: publicBranch,
  },
  subscription: { include: { features: true } },
} satisfies Prisma.OrganizationSelect;
type Clinic = Prisma.OrganizationGetPayload<{ select: typeof clinicSource }>;

// Visitors get this, so the fields are listed one by one: the clinic's plan
// must not come along.
const clinicFacts = (clinic: Clinic) => ({
  organization: {
    name: clinic.name,
    slug: clinic.slug,
    phone: clinic.phone,
    timezone: clinic.timezone,
    logoUrl: clinic.logoUrl,
    brandColor: clinic.brandColor,
    translations: clinic.translations,
  } as PublicSite['organization'],
  branches: clinic.branches.map((branch) => ({
    ...branch,
    registrationValidUntil: branch.registrationValidUntil
      ? calendarDay(branch.registrationValidUntil)
      : null,
  })) as RateCard['branch'][],
});

const dayMs = 24 * 60 * 60_000;

/**
 * Whether the clinic's domain led to us at the last check. Checks run every
 * hour; after a day without one, a stranger may have the domain by now.
 */
const domainWorks = (website: {
  domainActiveAt: Date | null;
  domainCheckedAt: Date | null;
}) =>
  !!website.domainActiveAt &&
  Date.now() - (website.domainCheckedAt?.getTime() ?? 0) < dayMs;

@Injectable()
export class SitesService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async site(host: string): Promise<PublicSite | MovedSite> {
    const sitesDomain = this.config.get('SITES_DOMAIN', { infer: true });
    const address = siteAddressOf(host, sitesDomain);
    const domain = sitesDomain && !address ? siteDomain(host) : null;
    const website =
      (address || domain) &&
      (await this.prisma.website.findUnique({
        where: address
          ? { address, organization: active }
          : { domain: domain ?? '', organization: active },
        select: {
          organizationId: true,
          domain: true,
          domainActiveAt: true,
          domainCheckedAt: true,
          customSite: true,
          publishedVersion: { select: { content: true, customSite: true } },
          organization: { select: clinicSource },
        },
      }));
    if (!website || !website.publishedVersion) throw this.unavailable();
    const { organizationId, organization, publishedVersion } = website;
    const plan = planAt(organization);
    // A trial that ended or a feature that was removed takes the site down.
    if (!plan.features.includes('WEBSITE')) throw this.unavailable();
    // One address per site, so search engines don't list it twice: www leads
    // to the clinic's domain, and so does the free address while that works.
    if (
      website.domain &&
      website.domain !== host &&
      (domain || domainWorks(website))
    )
      return { state: 'MOVED', domain: website.domain };
    if (plan.state === 'PAUSED')
      return { ...clinicFacts(organization), state: 'PAUSED' };
    return this.live(
      organizationId,
      organization,
      // A design connected since then waits for the next publish. One that was
      // taken away is gone at once.
      website.customSite && publishedVersion.customSite,
      (tier) =>
        visibleSite(siteContentSchema.parse(publishedVersion.content), tier),
    );
  }

  /** A site with this content, hidden parts included. Works while paused. */
  async preview(organizationId: string, content: SiteContent) {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { ...clinicSource, website: { select: { customSite: true } } },
    });
    return this.live(
      organizationId,
      organization,
      organization.website?.customSite ?? null,
      () => content,
    );
  }

  private async live(
    organizationId: string,
    organization: Clinic,
    customSite: string | null,
    contentFor: (tier: LiveSite['tier']) => SiteContent,
  ): Promise<LiveSite> {
    const plan = planAt(organization);
    const size = organization.subscription?.features.find(
      ({ websiteTier }) => websiteTier,
    )?.websiteTier;
    const tier = size === 'HOME' ? 'HOME' : 'FULL';
    const content = contentFor(tier);
    const [people, bookable, photos] = await Promise.all([
      this.people(organizationId),
      canStart(plan, 'TOKENS') &&
        this.prisma.queue.findFirst({
          where: { organizationId, ...publicQueues },
          select: { id: true },
        }),
      this.photos(organizationId, sitePhotoIds(content)),
    ]);
    return {
      ...clinicFacts(organization),
      state: 'LIVE',
      tier,
      customSite: size === 'CUSTOM' ? customSite : null,
      content,
      photos,
      bookingAvailable: !!bookable,
      ...people,
    };
  }

  /** Doctors who can be seen today and what they charge, at every open branch. */
  private async people(organizationId: string) {
    const [settings, offers, providers] = await Promise.all([
      this.prisma.businessSettings.findUnique({
        where: { organizationId },
        select: { showDoctorPhotos: true },
      }),
      this.prisma.branchService.findMany({
        where: { organizationId, ...active, branch: active, service: active },
        orderBy: [
          { service: { name: 'asc' } },
          { serviceId: 'asc' },
          { branch: { name: 'asc' } },
          { branchId: 'asc' },
        ],
        select: {
          feePaise: true,
          feeNote: true,
          translations: true,
          branch: { select: { slug: true } },
          service: {
            select: {
              id: true,
              name: true,
              description: true,
              translations: true,
            },
          },
          assignments: {
            where: { ...active, provider: active },
            select: { providerId: true, feePaise: true },
          },
        },
      }),
      this.prisma.serviceProvider.findMany({
        where: {
          organizationId,
          ...active,
          assignments: {
            some: {
              ...active,
              branchService: { ...active, branch: active, service: active },
            },
          },
        },
        // The oldest record keeps the plain page address.
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          ...publicDoctor,
          branchHours: {
            where: { branch: active },
            select: { weeklyHours: true, branch: { select: { slug: true } } },
          },
        },
      }),
    ]);

    const services = new Map<string, PublicSiteService>();
    for (const { service, branch, assignments, ...offer } of offers) {
      const entry = services.get(service.id) ?? {
        ...(service as Omit<PublicSiteService, 'offers'>),
        offers: [],
      };
      services.set(service.id, entry);
      entry.offers.push({
        branch: branch.slug,
        feePaise: offer.feePaise,
        feeNote: offer.feeNote,
        translations:
          offer.translations as PublicSiteService['offers'][number]['translations'],
        doctors: assignments.map(({ providerId, feePaise }) => ({
          id: providerId,
          feePaise: feePaise === offer.feePaise ? null : feePaise,
        })),
      });
    }

    const slugs = doctorSlugs(providers);
    const doctors = providers
      .map(
        ({ photo, branchHours, ...doctor }) =>
          ({
            ...doctor,
            slug: slugs.get(doctor.id),
            photoUrl:
              photo && settings?.showDoctorPhotos
                ? this.storage.publicUrl(photo.storageKey)
                : null,
            hours: branchHours.map(({ branch, weeklyHours }) => ({
              branch: branch.slug,
              weeklyHours,
            })),
          }) as PublicSiteDoctor,
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
    return { doctors, services: [...services.values()] };
  }

  private async photos(organizationId: string, ids: string[]) {
    if (!ids.length) return {};
    const where: Prisma.MediaAssetWhereInput = {
      organizationId,
      id: { in: ids },
      kind: 'SITE_PHOTO',
      status: 'READY',
    };
    const files = await this.prisma.mediaAsset.findMany({
      where,
      select: { id: true, storageKey: true },
    });
    return Object.fromEntries(
      files.flatMap(({ id, storageKey }) => {
        const url = this.storage.publicUrl(storageKey);
        return url ? [[id, url]] : [];
      }),
    );
  }

  private unavailable() {
    return new NotFoundException('This website is not available');
  }
}
