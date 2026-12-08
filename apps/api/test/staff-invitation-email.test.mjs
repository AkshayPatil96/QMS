import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendStaffInvitation } from '../dist/modules/staff-invitations/resend.js';

test('Resend receives a plaintext invitation with its fragment link and idempotency key', async (t) => {
  const settings = {
    apiKey: 'test-key',
    from: 'staff@example.test',
    webUrl: 'https://qms.example.test',
  };
  const invitation = {
    email: 'reception@example.test',
    organizationName: 'Demo Clinic',
    code: 'test-token',
    tokenHash: 'test-digest',
  };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    assert.equal(
      options.headers['Idempotency-Key'],
      'staff-invitation/test-digest',
    );
    const message = JSON.parse(options.body);
    assert.deepEqual(message.to, [invitation.email]);
    assert.equal(message.from, 'QMS <staff@example.test>');
    assert.ok(
      message.text.includes(
        'https://qms.example.test/staff-invite#token=test-token',
      ),
    );
    return new globalThis.Response(null, { status: 200 });
  });
  assert.equal(await sendStaffInvitation(settings, invitation), 'sent');
});

test('Resend errors are reported as a delivery failure', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () => new globalThis.Response(null, { status: 429 }),
  );
  assert.equal(
    await sendStaffInvitation(
      {
        apiKey: 'test-key',
        from: 'staff@example.test',
        webUrl: 'https://qms.example.test',
      },
      {
        email: 'test@example.test',
        organizationName: 'Demo Clinic',
        code: 'test-token',
        tokenHash: 'test-digest',
      },
    ),
    'failed',
  );
});
