/**
 * When predictions for a race or sprint lock: 00:00 UTC on the day before its date.
 *
 * The schedule carries dates, not start times (it comes from Wikipedia's calendar,
 * which lists the local race day). Midnight UTC the day before is always before
 * qualifying: across 2026 it fell 27h (Chinese sprint) to 52h (Las Vegas) before
 * the start. Older schedule entries carry a UTC start time; only the date part counts.
 *
 * Enforced in the UI only; the API's lock endpoint does not check it.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/** Epoch ms of 00:00 UTC on the session's date ("2027-03-14" or "2026-03-08T04:00:00Z"). */
export function raceDayStart(date: string): number {
  return Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
}

/** ISO timestamp of the lock deadline, or undefined without a date. */
export function lockDeadline(date: string | undefined): string | undefined {
  if (!date) return undefined;
  const t = raceDayStart(date);
  return Number.isNaN(t) ? undefined : new Date(t - DAY_MS).toISOString();
}

/** True while predictions for this session can still be locked. */
export function isLockOpen(date: string | undefined, now: Date = new Date()): boolean {
  const d = lockDeadline(date);
  return !!d && new Date(d) > now;
}

/** "Sun, Mar 14": the race day itself, read in UTC so it never shifts a day. */
export function formatRaceDay(date: string): string {
  return new Date(raceDayStart(date) + DAY_MS / 2).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
