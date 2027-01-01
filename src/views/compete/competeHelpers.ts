import type { GridPosition, Race } from '../../types';
import type { PositionScore } from '../../api/predictions';
import { isLockOpen } from '../../utils/lockDeadline';
import { readDraft } from '../../utils/predictionDraft';

/**
 * Returns the sessions (GP, and Sprint if it's a sprint weekend) of the next
 * round whose lock window is still open. Stays open for edits right up until
 * the lock deadline even after the user has locked a pick.
 */
export function getOpenWeekendRaces(races: Race[], now: Date = new Date()): Race[] {
  const ordered = [...races].sort((a, b) => a.order - b.order);
  const firstOpen = ordered.find(r => !r.completed && isLockOpen(r.date, now));
  if (!firstOpen) return [];
  if (firstOpen.round == null) return [firstOpen];
  return ordered.filter(
    r => r.round === firstOpen.round && !r.completed && isLockOpen(r.date, now)
  );
}

/** Max scoring slots for a Compete session (Sprint = Top 8, GP = Top 10). */
export function maxCompetePositions(race: Pick<Race, 'isSprint'>): number {
  return race.isSprint ? 8 : 10;
}

/**
 * Human-readable scored card display:
 *   Top 10 GP / Top 8 Sprint:
 *     Exact (+3 / +2)  → subtitle "Exact"
 *     Off by 1 (+1)    → subtitle "Finished P5"
 *   Back of Grid (P11–P22 GP / P9–P22 Sprint):
 *     Exact (+1)       → subtitle "Exact bonus"
 *   Miss (0)           → subtitle "Finished P8" or "No finish"
 */
export function formatScoredSlot(
  item: PositionScore,
  isSprint: boolean
): { tone: 'hit' | 'near' | 'miss'; subtitle: string; pointsLabel: string } {
  const maxPos = isSprint ? 8 : 10;
  const exactPts = isSprint ? 2 : 3;
  const pts =
    item.points !== undefined
      ? item.points
      : item.position <= maxPos
        ? item.isExact
          ? exactPts
          : item.offset === 1
            ? 1
            : 0
        : item.isExact
          ? 1
          : 0;

  if (item.isExact && item.position <= maxPos) {
    return { tone: 'hit', subtitle: 'Exact', pointsLabel: `+${pts}` };
  }
  if (item.isExact && item.position > maxPos) {
    return { tone: 'hit', subtitle: 'Exact bonus', pointsLabel: `+${pts}` };
  }
  if (pts > 0 && item.actualPosition != null) {
    return { tone: 'near', subtitle: `Finished P${item.actualPosition}`, pointsLabel: `+${pts}` };
  }
  if (item.actualPosition != null) {
    return { tone: 'miss', subtitle: `Finished P${item.actualPosition}`, pointsLabel: '0' };
  }
  return { tone: 'miss', subtitle: 'No finish', pointsLabel: '0' };
}

/**
 * Pulls the user's Calculator picks for a race (checking Redux sandbox grid
 * first, then the saved localStorage draft from `/` since Compete mounts its
 * own fresh Redux store on `/compete`).
 */
export function getCalculatorPicksForRace(
  season: number,
  raceId: string,
  maxSlots: number,
  sandboxPositions: GridPosition[] = []
): Array<{ position: number; driverId: string }> {
  const fromRedux = sandboxPositions
    .filter(p => p.raceId === raceId && p.driverId && !p.isOfficialResult && p.position <= maxSlots)
    .map(p => ({ position: p.position, driverId: p.driverId! }));

  if (fromRedux.length > 0) {
    return fromRedux.sort((a, b) => a.position - b.position);
  }

  const draft = readDraft(season);
  if (!draft) return [];
  return draft.picks
    .filter(p => p.raceId === raceId && p.position <= maxSlots)
    .map(p => ({ position: p.position, driverId: p.driverId }))
    .sort((a, b) => a.position - b.position);
}

/** Short label for column headers ("Bahrain", "Australia" — drops trailing "Sprint"). */
export function shortRaceColumnName(race: Pick<Race, 'name' | 'isSprint'>): string {
  const clean = race.name
    .replace(/-sprint$/i, '')
    .replace(/\s+sprint$/i, '')
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return clean;
}

/** Short calendar date ("Mar 14") for future columns. */
export function shortRaceDate(date: string | undefined): string {
  if (!date) return 'Upcoming';
  const t = Date.parse(`${date.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(t)) return 'Upcoming';
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Compact countdown ("4d left" or "14h left") for active column headers. */
export function compactCountdown(deadlineIso: string | undefined, nowMs: number = Date.now()): string {
  if (!deadlineIso) return 'Open';
  const diffMs = Date.parse(deadlineIso) - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) return 'Closed';
  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  if (hours >= 48) return `${Math.floor(hours / 24)}d left`;
  if (hours >= 1) return `${hours}h left`;
  const mins = Math.max(1, Math.floor(diffMs / (60 * 1000)));
  return `${mins}m left`;
}
