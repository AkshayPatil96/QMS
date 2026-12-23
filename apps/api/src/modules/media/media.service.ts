import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@qms/database';
import { type MediaKind, mediaLimits, mediaProblem } from '@qms/validation';
import type { TenantContext } from '../../common/access.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { STORAGE, Storage } from '../../infrastructure/storage.js';
import type { StartUploadDto } from './media.dto.js';

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

type Asset = {
  id: string;
  kind: MediaKind;
  storageKey: string;
  fileName: string;
};

type Viewer = { userId: string; branchIds: string[] | null };
const usedBy = { uploadedByUserId: true, branches: { select: { id: true } } };

// Staff limited to some branches reach private files of their branches, plus their own files not yet attached.
function canSee(
  { userId, branchIds }: Viewer,
  asset: { uploadedByUserId: string | null; branches: { id: string }[] },
) {
  return (
    !branchIds ||
    asset.branches.some(({ id }) => branchIds.includes(id)) ||
    (!asset.branches.length && asset.uploadedByUserId === userId)
  );
}

// Rejects ids that are not a finished upload of this kind that the viewer may use.
export async function requireMedia(
  tx: Prisma.TransactionClient,
  organizationId: string,
  viewer: Viewer,
  id: string | null | undefined,
  kind: MediaKind,
) {
  if (!id) return;
  const asset = await tx.mediaAsset.findUnique({
    where: { organizationId_id: { organizationId, id } },
    select: { kind: true, status: true, ...usedBy },
  });
  if (
    asset?.kind !== kind ||
    asset.status !== 'READY' ||
    (!mediaLimits[kind].public && !canSee(viewer, asset))
  )
    throw new UnprocessableEntityException(
      'Upload the file before attaching it',
    );
}

@Injectable()
export class MediaService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    @Inject(STORAGE) private readonly storage: Storage,
  ) {}

  async startUpload(
    userId: string,
    { organizationId }: TenantContext,
    { kind, contentType, byteSize, fileName }: StartUploadDto,
  ) {
    const problem = mediaProblem(kind, contentType, byteSize);
    if (problem) throw new BadRequestException(problem);
    const id = randomUUID();
    const folder = kind.toLowerCase().replaceAll('_', '-');
    const storageKey = `org/${organizationId}/${folder}/${id}.${extensions[contentType]}`;
    // Signing first means an unconfigured store fails before a row is written.
    const { url, expiresAt } = await this.storage.uploadUrl(
      this.bucket(kind),
      storageKey,
      contentType,
      byteSize,
    );
    await this.prisma.mediaAsset.create({
      data: {
        id,
        organizationId,
        kind,
        storageKey,
        contentType,
        byteSize,
        fileName,
        uploadedByUserId: userId,
      },
    });
    return {
      assetId: id,
      uploadUrl: url,
      headers: { 'Content-Type': contentType },
      expiresAt,
    };
  }

  async complete({ organizationId }: TenantContext, id: string) {
    const asset = await this.find(organizationId, id);
    if (asset.status === 'READY') return this.result(asset);
    const bucket = this.bucket(asset.kind);
    const stored = await this.storage.head(bucket, asset.storageKey);
    if (!stored)
      throw new UnprocessableEntityException('The file has not been uploaded');
    if (
      stored.byteSize !== asset.byteSize ||
      stored.contentType !== asset.contentType
    ) {
      await this.storage.delete(bucket, asset.storageKey);
      throw new UnprocessableEntityException(
        'The uploaded file does not match its declared size or type',
      );
    }
    const ready = await this.prisma.mediaAsset.update({
      where: { id },
      data: { status: 'READY', completedAt: new Date() },
    });
    return this.result(ready);
  }

  async download(
    userId: string,
    { organizationId, branchIds }: TenantContext,
    id: string,
  ) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { organizationId_id: { organizationId, id } },
      include: { branches: { select: { id: true } } },
    });
    if (!asset || !canSee({ userId, branchIds }, asset))
      throw new NotFoundException('File not found');
    if (mediaLimits[asset.kind].public)
      throw new BadRequestException('This file has a public URL');
    if (asset.status !== 'READY') throw new NotFoundException('File not found');
    return this.storage.downloadUrl(
      this.bucket(asset.kind),
      asset.storageKey,
      asset.fileName,
    );
  }

  private async find(organizationId: string, id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { organizationId_id: { organizationId, id } },
    });
    if (!asset) throw new NotFoundException('File not found');
    return asset;
  }

  private bucket(kind: MediaKind) {
    return this.storage.bucket(mediaLimits[kind].public);
  }

  private result({ id, kind, storageKey, fileName }: Asset) {
    return {
      id,
      kind,
      fileName,
      url: mediaLimits[kind].public ? this.storage.publicUrl(storageKey) : null,
    };
  }
}
