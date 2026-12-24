import { ApiError } from "@/lib/handler";

export function parseDateOnly(value: string, field: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(422, "VALIDATION_ERROR", [{ field, message: "Use the YYYY-MM-DD format" }]);
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new ApiError(422, "VALIDATION_ERROR", [{ field, message: "Invalid calendar date" }]);
  }
  return date;
}

export function parseOptionalDate(
  value: string | null | undefined,
  field: string,
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  return parseDateOnly(value, field);
}

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Inclusive whole-day difference between two date-only values. */
export function inclusiveDays(start: Date, end: Date): number {
  const diff = end.getTime() - start.getTime();
  if (diff < 0) return 0;
  return Math.floor(diff / 86_400_000) + 1;
}

export function eachDate(start: Date, end: Date): Date[] {
  const dates: Date[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    dates.push(new Date(t));
  }
  return dates;
}

export function yearOf(date: Date): number {
  return date.getUTCFullYear();
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function blankToNull(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
