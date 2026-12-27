// Calendar-date helpers. Trip dates are plain "YYYY-MM-DD" strings in the destination's local calendar;
// they are never shifted through the viewer's timezone.

const DAY_MS = 86_400_000;
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" → Date at UTC midnight (how Prisma stores @db.Date). */
export function parseISODate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** Date (UTC midnight) → "YYYY-MM-DD". */
export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Local calendar date of a JS Date as "YYYY-MM-DD" (for date pickers). */
export function localISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** "YYYY-MM-DD" → Date at local midnight (for date pickers). */
export function isoToLocalDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(iso: string, days: number): string {
  return toISODate(new Date(parseISODate(iso).getTime() + days * DAY_MS));
}

/** Inclusive day count: 1 Jan → 3 Jan is 3 days (2 nights). */
export function daysInclusive(start: string, end: string): number {
  return Math.round((parseISODate(end).getTime() - parseISODate(start).getTime()) / DAY_MS) + 1;
}

/** Today's calendar date in an IANA timezone. */
export function todayInTimezone(timezone?: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone ?? undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
}

export function formatDate(iso: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(parseISODate(iso));
}

export function formatDateRange(start: string, end: string): string {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const first = formatDate(start, sameYear ? { day: "numeric", month: "short" } : undefined);
  return `${first} – ${formatDate(end)}`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString("en")} km`;
}

export function formatMinutes(minutes: number): string {
  return formatDuration(minutes * 60);
}
