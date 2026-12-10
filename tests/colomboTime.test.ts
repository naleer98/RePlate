// @vitest-environment node
import { expect, it } from 'vitest';
import { colomboDateTimeInput, colomboDeadlineToIso } from '../src/lib/colomboTime';

it('converts current Sri Lankan wall times to UTC and handles the Colombo date rollover', () => {
  expect(colomboDeadlineToIso('2026-12-10T20:00')).toBe('2026-12-10T14:30:00.000Z');
  const utcEvening = Date.parse('2026-12-10T18:35:00.000Z');
  expect(colomboDateTimeInput(utcEvening)).toBe('2026-12-11T00:05');
  expect(colomboDeadlineToIso(colomboDateTimeInput(utcEvening))).toBe('2026-12-10T18:35:00.000Z');
});

it('rejects invalid wall times instead of normalizing them into a later day', () => {
  expect(() => colomboDeadlineToIso('2026-02-30T20:00')).toThrow('valid deadline');
  expect(() => colomboDeadlineToIso('2026-12-10T20:00Z')).toThrow('valid deadline');
});
