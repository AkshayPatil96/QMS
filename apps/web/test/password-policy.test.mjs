import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizePhone, passwordProblem } from '@qms/validation';

test('rejects guessable passwords and accepts reasonable ones', () => {
  for (const weak of ['short', 'password', 'aaaaaaaa1', 'abababab', '12121212'])
    assert.ok(passwordProblem(weak), weak);
  assert.ok(passwordProblem('rita.tester99', 'rita.tester@example.test'));
  // A short, generic mailbox name is not a hint about the password.
  assert.equal(
    passwordProblem('Sunrise-Owner-2026', 'owner@sunrise-health.test'),
    null,
  );
  for (const fine of ['Abcd@1234', 'Lantern-Orbit-42'])
    assert.equal(passwordProblem(fine), null, fine);
});

test('normalizes formatted phone numbers', () => {
  assert.equal(normalizePhone('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhone('(020) 2612.3456'), '02026123456');
});
