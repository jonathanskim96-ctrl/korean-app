// Local calendar days. Never use toISOString() for a day: that is UTC.
export function dayKey(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** Local midnight, n calendar days after d. Safe across DST changes. */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

const utc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
};

/** Whole calendar days from one day key to another. UTC, so clock changes can't make part days. */
export const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / 86_400_000);

/** The day key n days after another. */
export const addDayKey = (day: string, n: number): string => new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10);

/** Local midnight of the Monday of d's week. */
export function weekStart(d: Date): Date {
  return addDays(d, -((d.getDay() + 6) % 7));
}
