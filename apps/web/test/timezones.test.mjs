import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timeZoneOptions } from '../src/lib/presentation.ts';

test('timezone options use current IANA names with common zones first', () => {
  const values = timeZoneOptions.map(({ value }) => value);
  assert.equal(values[0], 'Asia/Kolkata');
  assert.ok(!values.includes('Asia/Calcutta'));
  assert.equal(new Set(values).size, values.length);
});
