import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Environment } from '../config/environment.js';

export const STORAGE = Symbol('storage');
const uploadSeconds = 600;
const downloadSeconds = 300;

type StorageEnvironment = Pick<
  Environment,
  | 'STORAGE_ENDPOINT'
  | 'STORAGE_REGION'
  | 'STORAGE_ACCESS_KEY_ID'
  | 'STORAGE_SECRET_ACCESS_KEY'
  | 'STORAGE_PUBLIC_BUCKET'
  | 'STORAGE_PRIVATE_BUCKET'
  | 'STORAGE_PUBLIC_BASE_URL'
>;

// Wraps the S3 API so a missing or unreachable store fails only file requests, with 503.
export class Storage {
  private readonly client?: S3Client;
  private readonly logger = new Logger('Storage');

  constructor(private readonly config: StorageEnvironment) {
    const {
      STORAGE_ENDPOINT: endpoint,
      STORAGE_ACCESS_KEY_ID: accessKeyId,
      STORAGE_SECRET_ACCESS_KEY: secretAccessKey,
    } = config;
    if (endpoint && accessKeyId && secretAccessKey)
      this.client = new S3Client({
        endpoint,
        region: config.STORAGE_REGION,
        credentials: { accessKeyId, secretAccessKey },
        // MinIO serves buckets by path; R2 accepts both styles.
        forcePathStyle: true,
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
  }

  bucket(isPublic: boolean) {
    return isPublic
      ? this.config.STORAGE_PUBLIC_BUCKET
      : this.config.STORAGE_PRIVATE_BUCKET;
  }

  publicUrl(key: string) {
    const base = this.config.STORAGE_PUBLIC_BASE_URL;
    return base ? `${base}/${key}` : null;
  }

  async uploadUrl(
    bucket: string,
    key: string,
    contentType: string,
    byteSize: number,
  ) {
    const url = await this.call(() =>
      getSignedUrl(
        this.require(),
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
          ContentLength: byteSize,
        }),
        {
          expiresIn: uploadSeconds,
          signableHeaders: new Set(['content-type', 'content-length']),
        },
      ),
    );
    return { url, expiresAt: this.expiry(uploadSeconds) };
  }

  async downloadUrl(bucket: string, key: string, fileName: string) {
    const url = await this.call(() =>
      getSignedUrl(
        this.require(),
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        }),
        { expiresIn: downloadSeconds },
      ),
    );
    return { url, expiresAt: this.expiry(downloadSeconds) };
  }

  /** Size and type of a stored object, or null when it does not exist. */
  async head(bucket: string, key: string) {
    const client = this.require();
    try {
      const head = await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: key }),
      );
      return { byteSize: head.ContentLength, contentType: head.ContentType };
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } })
        .$metadata?.httpStatusCode;
      if (status === 404) return null;
      throw this.unavailable(error);
    }
  }

  async delete(bucket: string, key: string) {
    const client = this.require();
    await this.call(() =>
      client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })),
    );
  }

  private require() {
    if (!this.client)
      throw new ServiceUnavailableException('File storage is not configured');
    return this.client;
  }

  private async call<T>(action: () => Promise<T>) {
    try {
      return await action();
    } catch (error) {
      throw this.unavailable(error);
    }
  }

  private unavailable(error: unknown) {
    if (error instanceof ServiceUnavailableException) return error;
    this.logger.warn(
      `Storage request failed: ${error instanceof Error ? error.name : 'unknown error'}`,
    );
    return new ServiceUnavailableException('File storage is unavailable');
  }

  private expiry(seconds: number) {
    return new Date(Date.now() + seconds * 1000).toISOString();
  }
}
