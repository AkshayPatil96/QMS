import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@qms/database';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { STORAGE, Storage } from '../../infrastructure/storage.js';
import { publicQueues } from '../queues/queue-session.js';
import { canStart, planAt, planSource } from '../subscriptions/plan.js';

type Texts = Record<string, Record<string, string>>;

const active = { status: 'ACTIVE' } as const;

// Service names, descriptions and the branch fee note translate as one item.
function mergeTranslations(...sources: Prisma.JsonValue[]) {
  const merged: Texts = {};
  for (const source of sources)
    for (const [locale, texts] of Object.entries((source ?? {}) as Texts))
      merged[locale] = { ...merged[locale], ...texts };
  return Object.keys(merged).length ? merged : null;
}

@Injectable()
export class RateCardService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    @Inject(STORAGE) private readonly storage: Storage,
  ) {}

  async rateCard(slug: string, branchSlug?: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug, ...active },
      select: {
        id: true,
        name: true,
        logoUrl: true,
        brandColor: true,
        translations: true,
        updatedAt: true,
        settings: { select: { showDoctorPhotos: true } },
        branches: {
          where: active,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: { slug: true, name: true, translations: true },
        },
        ...planSource,
      },
    });
    const picked = branchSlug ?? organization?.branches[0]?.slug;
    if (!organization || !picked)
      throw new NotFoundException('Rate card is unavailable');
    const {
      id: organizationId,
      branches,
      updatedAt,
      timezone,
      subscription,
      settings,
      ...brand
    } = organization;
    const branch = await this.prisma.branch.findFirst({
      where: { organizationId, slug: picked, ...active },
      select: {
        slug: true,
        name: true,
        addressLine1: true,
        addressLine2: true,
        city: true,
        state: true,
        postalCode: true,
        phone: true,
        establishmentType: true,
        registrationNumber: true,
        registrationAuthority: true,
        registrationValidUntil: true,
        mapsUrl: true,
        weeklyHours: true,
        translations: true,
        updatedAt: true,
        providerHours: {
          select: { providerId: true, weeklyHours: true, updatedAt: true },
        },
        branchServices: {
          where: { ...active, service: active },
          orderBy: [{ service: { name: 'asc' } }, { serviceId: 'asc' }],
          select: {
            feePaise: true,
            feeNote: true,
            translations: true,
            updatedAt: true,
            service: {
              select: {
                id: true,
                name: true,
                description: true,
                translations: true,
                updatedAt: true,
              },
            },
            assignments: {
              where: { ...active, provider: active },
              select: {
                feePaise: true,
                updatedAt: true,
                provider: {
                  select: {
                    id: true,
                    displayName: true,
                    specialization: true,
                    qualifications: true,
                    registrationCouncil: true,
                    registrationNumber: true,
                    translations: true,
                    updatedAt: true,
                    photo: { select: { storageKey: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!branch) throw new NotFoundException('Rate card is unavailable');
    // The booking page covers every branch, so any bookable queue counts.
    const bookingAvailable =
      canStart(planAt({ timezone, subscription }), 'TOKENS') &&
      !!(await this.prisma.queue.findFirst({
        where: { organizationId, ...publicQueues },
        select: { id: true },
      }));
    const {
      branchServices,
      providerHours,
      registrationValidUntil,
      updatedAt: branchUpdatedAt,
      ...details
    } = branch;
    const changes = [updatedAt, branchUpdatedAt];
    const hours = new Map(providerHours.map((row) => [row.providerId, row]));
    const providers = new Map<
      string,
      Omit<
        (typeof branchServices)[number]['assignments'][number]['provider'],
        'photo' | 'updatedAt'
      > & { photoUrl: string | null; weeklyHours: Prisma.JsonValue }
    >();
    const services = branchServices.map((offer) => {
      changes.push(offer.updatedAt, offer.service.updatedAt);
      const providerFees = [];
      for (const { feePaise, updatedAt, provider } of offer.assignments) {
        const { photo, updatedAt: providerUpdatedAt, ...profile } = provider;
        const timings = hours.get(provider.id);
        changes.push(updatedAt, providerUpdatedAt);
        if (timings) changes.push(timings.updatedAt);
        providers.set(provider.id, {
          ...profile,
          photoUrl:
            photo && settings?.showDoctorPhotos
              ? this.storage.publicUrl(photo.storageKey)
              : null,
          weeklyHours: timings?.weeklyHours ?? null,
        });
        if (feePaise !== null && feePaise !== offer.feePaise)
          providerFees.push({ providerId: provider.id, feePaise });
      }
      return {
        id: offer.service.id,
        name: offer.service.name,
        description: offer.service.description,
        feePaise: offer.feePaise,
        feeNote: offer.feeNote,
        providerFees,
        translations: mergeTranslations(
          offer.service.translations,
          offer.translations,
        ),
      };
    });
    return {
      organization: brand,
      branch: {
        ...details,
        registrationValidUntil:
          registrationValidUntil?.toISOString().slice(0, 10) ?? null,
      },
      branches,
      bookingAvailable,
      providers: [...providers.values()].sort((a, b) =>
        a.displayName.localeCompare(b.displayName),
      ),
      services,
      updatedAt: new Date(
        Math.max(...changes.map((date) => date.getTime())),
      ).toISOString(),
    };
  }
}
