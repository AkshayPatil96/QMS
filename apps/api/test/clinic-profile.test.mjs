import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  feeLimitPaise,
  normalizeMapsUrl,
  paiseToRupees,
  publishedHoursSchema,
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

test('published hours sort their slots, and an empty week means not given', () => {
  const morning = { open: '09:00', close: '13:00' };
  const evening = { open: '17:00', close: '20:00' };
  const week = (...slots) => [[], slots, [], [], [], [], []];
  assert.deepEqual(
    publishedHoursSchema.parse(week(evening, morning)),
    week(morning, evening),
  );
  assert.equal(publishedHoursSchema.parse(week()), null);
  assert.equal(publishedHoursSchema.parse(null), null);
  for (const bad of [
    week(morning, { open: '12:00', close: '14:00' }),
    week({ open: '13:00', close: '09:00' }),
    [[morning]],
    'daily',
  ])
    assert.equal(publishedHoursSchema.safeParse(bad).success, false);
});

test('only Google Maps links are accepted', () => {
  for (const good of [
    'https://maps.app.goo.gl/AbC123',
    'https://goo.gl/maps/AbC123',
    'https://www.google.com/maps/place/Clinic/@19.07,72.87,17z',
    'https://google.co.in/maps?q=19.07,72.87',
    'https://maps.google.com/?q=19.07,72.87',
  ])
    assert.equal(normalizeMapsUrl(` ${good} `), good);
  assert.equal(
    normalizeMapsUrl('https://www.google.com/maps/x/../place/Clinic'),
    'https://www.google.com/maps/place/Clinic',
    'returns the link a browser would open',
  );
  for (const bad of [
    'http://maps.app.goo.gl/AbC123',
    'https://maps.app.goo.gl.example.test/AbC123',
    'https://google.com@example.test/maps/x',
    'https://www.google.com/url?q=https://example.test',
    'https://goo.gl/AbC123',
    'https://example.test/https://maps.google.com/x',
    'javascript:alert(1)//https://maps.google.com/x',
    'https://www.google.com/maps/../url?q=https://example.test',
    'https://www.google.com/maps/%2e%2e/url?q=https://example.test',
    'https://www.google.com/maps\\..\\url?q=https://example.test',
    'https://maps.google.com/url?q=https://example.test',
    'https://maps.google.com/maps/../url?q=https://example.test',
    'https://goo.gl/maps/../AbC123',
    'https://www.google.com/mapsfake',
    'https://user@www.google.com/maps/x',
    'https://www.google.com:8443/maps/x',
    'https:\\\\example.test\\maps',
    'https://maps.app.goo.gl/',
    `https://www.google.com/maps/${'x'.repeat(2048)}`,
    'constructor',
    '',
  ])
    assert.equal(normalizeMapsUrl(bad), null, bad);
});
