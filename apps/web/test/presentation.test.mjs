import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plural, termsFrom } from '../src/lib/presentation.ts';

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
