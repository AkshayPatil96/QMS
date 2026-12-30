import { createHash, createHmac } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import type { Environment } from '../../config/environment.js';

type Keys = Environment['PUBLIC_TRACKING_KEYS'];

const lifetimeMs = 48 * 60 * 60 * 1000;

export const hashCredential = (credential: string) =>
  createHash('sha256').update(credential).digest('hex');

/** The private key in a patient's tracking link. Only its hash is stored. */
export function trackingCredential(keys: Keys, id: string, version: number) {
  const secret = keys?.[String(version)];
  if (!secret)
    throw new ServiceUnavailableException(
      'Tracking is temporarily unavailable',
    );
  return createHmac('sha256', secret)
    .update(`qms:tracking:${version}:${id}`)
    .digest('base64url');
}

export function newTracking(keys: Keys, id: string, now: Date) {
  const version = Math.max(...Object.keys(keys ?? {}).map(Number));
  return {
    trackingKeyVersion: version,
    trackingKeyHash: hashCredential(trackingCredential(keys, id, version)),
    trackingExpiresAt: new Date(now.getTime() + lifetimeMs),
  };
}
