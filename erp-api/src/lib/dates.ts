const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Parses YYYY-MM-DD as UTC midnight (or the last millisecond of the day). */
export function parseDateOnly(value: string | undefined, endOfDay = false): Date | undefined {
  if (!value) return undefined;
  if (!DATE_ONLY.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return undefined;
  if (endOfDay) date.setUTCHours(23, 59, 59, 999);
  return date;
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Builds the inclusive calendar-day buckets for the dashboard trend. */
export function lastUtcDays(days: number, now = new Date()): string[] {
  const end = startOfUtcDay(now);
  return Array.from({ length: days }, (_, index) =>
    toDateOnly(addUtcDays(end, index - (days - 1))),
  );
}

export function isDateOnly(value: string | undefined | null): value is string {
  return Boolean(
    value && DATE_ONLY.test(value) && !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime()),
  );
}

export function parseIsoDate(value: string | undefined | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
