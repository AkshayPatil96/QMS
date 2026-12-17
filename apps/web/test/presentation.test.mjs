import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  plural,
  termsFrom,
  tokenAnnouncement,
} from '../src/lib/presentation.ts';
import { brandStyle } from '../src/lib/utils.ts';

test('pluralizes organization terminology', () => {
  assert.equal(plural('Doctor'), 'Doctors');
  assert.equal(plural('Facility'), 'Facilities');
  assert.equal(plural('Day'), 'Days');
  assert.equal(plural('Bus'), 'Buses');
  assert.equal(plural('Branch'), 'Branches');
  assert.deepEqual(
    termsFrom({
      customerLabel: 'Patient',
      providerLabel: 'Doctor',
      serviceLabel: 'Consultation',
    }),
    {
      customer: 'Patient',
      customers: 'Patients',
      provider: 'Doctor',
      providers: 'Doctors',
      service: 'Consultation',
      services: 'Consultations',
    },
  );
});

test('brand colors pick readable text and ignore bad values', () => {
  assert.deepEqual(brandStyle('#0f766e'), {
    '--primary': '#0f766e',
    '--primary-foreground': '#ffffff',
  });
  assert.equal(brandStyle('#fde047')['--primary-foreground'], '#0f172a');
  assert.equal(brandStyle(null), undefined);
  assert.equal(brandStyle('red'), undefined);
});

test('reads token labels aloud letter by letter with a plain number', () => {
  assert.equal(
    tokenAnnouncement('GC1-012', 'Dr. Mehta'),
    'Token G C 1, 12. Please go to Dr. Mehta.',
  );
  assert.equal(
    tokenAnnouncement('A7', null),
    'Token A 7. Please go to reception.',
  );
});
