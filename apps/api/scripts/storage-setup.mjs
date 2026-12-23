// Creates the local storage buckets: a public one for logos and photos, a private one for certificates.
// Cloudflare R2 is set up in its dashboard instead; see docs/file-storage.md.
import {
  CreateBucketCommand,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { error, log } from 'node:console';
import { existsSync } from 'node:fs';
import { env, exit, loadEnvFile } from 'node:process';
import { URL } from 'node:url';

const file = new URL('../../../.env', import.meta.url);
if (existsSync(file)) loadEnvFile(file);
const {
  STORAGE_ENDPOINT: endpoint,
  STORAGE_ACCESS_KEY_ID: accessKeyId,
  STORAGE_SECRET_ACCESS_KEY: secretAccessKey,
  STORAGE_REGION: region = 'us-east-1',
  STORAGE_PUBLIC_BUCKET: publicBucket = 'qms-public',
  STORAGE_PRIVATE_BUCKET: privateBucket = 'qms-private',
} = env;
if (!endpoint || !accessKeyId || !secretAccessKey) {
  error(
    'Set STORAGE_ENDPOINT, STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY.',
  );
  exit(1);
}
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(endpoint).hostname)) {
  error(
    'This script only sets up local storage. Set up R2 in the Cloudflare dashboard.',
  );
  exit(1);
}

const client = new S3Client({
  endpoint,
  region,
  credentials: { accessKeyId, secretAccessKey },
  forcePathStyle: true,
});
// Local storage answers any origin, so dev servers and browser tests on other ports can upload.
for (const bucket of [publicBucket, privateBucket]) {
  await client
    .send(new CreateBucketCommand({ Bucket: bucket }))
    .catch((failure) => {
      if (
        !['BucketAlreadyOwnedByYou', 'BucketAlreadyExists'].includes(
          failure.name,
        )
      )
        throw failure;
    });
  await client.send(
    new PutBucketCorsCommand({
      Bucket: bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: ['*'],
            AllowedMethods: ['GET', 'PUT', 'HEAD'],
            AllowedHeaders: ['*'],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    }),
  );
}
await client.send(
  new PutBucketPolicyCommand({
    Bucket: publicBucket,
    Policy: JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${publicBucket}/*`],
        },
      ],
    }),
  }),
);
log(
  `Storage ready: ${publicBucket} (public read) and ${privateBucket} (private).`,
);
