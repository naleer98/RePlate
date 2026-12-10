import { APP_TIMEZONE } from '@shared/constants';

const colomboInputFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function colomboDateTimeInput(instantMs: number): string {
  return colomboInputFormat.format(instantMs).replace(' ', 'T');
}

export function colomboDeadlineToIso(value: string): string {
  // RePlate publishes present-day Sri Lankan deadlines. Colombo uses UTC+05:30.
  const instant = new Date(`${value}+05:30`);
  if (!Number.isFinite(instant.getTime()) || colomboDateTimeInput(instant.getTime()) !== value) {
    throw new Error('Enter a valid deadline in Sri Lanka time.');
  }
  return instant.toISOString();
}
