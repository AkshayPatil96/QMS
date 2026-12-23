import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  feeLimitPaise,
  paiseToRupees,
  rupeesToPaise,
  translationsSchema,
} from '@qms/validation';

test('rupee amounts convert to paise without floating point drift', () => {
  assert.equal(rupeesToPaise('499.99'), 49_999);
  assert.equal(rupeesToPaise('0.29'), 29);
  assert.equal(rupeesToPaise('500'), 50_000);
  assert.equal(rupeesToPaise('500.5'), 50_050);
  assert.equal(rupeesToPaise(' 0 '), 0);
  assert.equal(rupeesToPaise('1000000'), feeLimitPaise);
  for (const bad of ['', '1.001', '-1', '1e3', 'abc', '1000000.01', '1,000'])
    assert.equal(rupeesToPaise(bad), null, bad);
  assert.equal(paiseToRupees(49_999), '499.99');
  assert.equal(paiseToRupees(50_000), '500');
  assert.equal(paiseToRupees(50_050), '500.50');
  assert.equal(paiseToRupees(5), '0.05');
});

test('translations keep only allowed fields and drop empty values', () => {
  const service = translationsSchema('service');
  assert.deepEqual(
    service.parse({ mr: { name: ' दंत तपासणी ' }, hi: { name: 'दंत जांच' } }),
    { mr: { name: 'दंत तपासणी' }, hi: { name: 'दंत जांच' } },
  );
  assert.deepEqual(service.parse({ mr: { name: '  ' }, hi: {} }), null);
  assert.deepEqual(service.parse({ hi: { description: 'x', name: '' } }), {
    hi: { description: 'x' },
  });
  assert.equal(service.parse(null), null);

  assert.equal(service.safeParse({ fr: { name: 'x' } }).success, false);
  assert.equal(service.safeParse({ mr: { feeNote: 'x' } }).success, false);
  assert.equal(service.safeParse({ mr: { name: 1 } }).success, false);
  assert.equal(
    service.safeParse({ mr: { name: 'x'.repeat(121) } }).success,
    false,
  );
  assert.equal(service.safeParse('mr').success, false);

  assert.equal(
    translationsSchema('provider').safeParse({
      mr: { displayName: 'x', qualifications: 'y', specialization: 'z' },
    }).success,
    true,
  );
  assert.equal(
    translationsSchema('branchService').safeParse({ hi: { feeNote: 'x' } })
      .success,
    true,
  );
});
