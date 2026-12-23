import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ServiceUnavailableException } from '@nestjs/common';
import { mediaProblem } from '@qms/validation';
import { Storage } from '../dist/infrastructure/storage.js';

const megabyte = 1024 * 1024;

test('upload limits depend on the kind of file', () => {
  assert.equal(mediaProblem('LOGO', 'image/webp', 5 * megabyte), null);
  assert.equal(
    mediaProblem('LOGO', 'image/webp', 5 * megabyte + 1),
    'Choose a file up to 5 MB',
  );
  assert.equal(
    mediaProblem('PROVIDER_PHOTO', 'application/pdf', 100),
    'Choose a JPEG, PNG or WEBP file',
  );
  assert.equal(mediaProblem('LOGO', 'image/svg+xml', 100) !== null, true);
  assert.equal(
    mediaProblem('REGISTRATION_CERTIFICATE', 'application/pdf', 10 * megabyte),
    null,
  );
  assert.equal(
    mediaProblem('REGISTRATION_CERTIFICATE', 'application/pdf', 0),
    'The file is empty',
  );
});

test('file requests fail with 503 when storage is not configured', async () => {
  const storage = new Storage({
    STORAGE_REGION: 'auto',
    STORAGE_PUBLIC_BUCKET: 'qms-public',
    STORAGE_PRIVATE_BUCKET: 'qms-private',
  });
  assert.equal(storage.publicUrl('org/a/logo/b.png'), null);
  await assert.rejects(
    storage.uploadUrl('qms-public', 'key', 'image/png', 10),
    ServiceUnavailableException,
  );
  await assert.rejects(
    storage.head('qms-public', 'key'),
    ServiceUnavailableException,
  );
});
