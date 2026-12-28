import type { GridPosition } from '../types';

export interface SavedPick {
  raceId: string;
  position: number;
  driverId: string;
  hasFastestLap?: boolean;
}

export interface SavedDraft {
  picks: SavedPick[];
  updatedAt: string;
  pointsSystem?: string;
}

export const draftStorageKey = (season: number): string => `f1-draft-${season}`;

export function extractPicks(positions: GridPosition[]): SavedPick[] {
  const picks: SavedPick[] = [];
  for (const pos of positions) {
    if (!pos.driverId || pos.isOfficialResult) continue;
    picks.push(
      pos.hasFastestLap
        ? { raceId: pos.raceId, position: pos.position, driverId: pos.driverId, hasFastestLap: true }
        : { raceId: pos.raceId, position: pos.position, driverId: pos.driverId }
    );
  }
  return picks;
}

export function readDraft(season: number): SavedDraft | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(draftStorageKey(season));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    if (!Array.isArray(parsed.picks)) return null;
    const picks = parsed.picks.filter(
      (p): p is SavedPick =>
        !!p &&
        typeof p.raceId === 'string' &&
        typeof p.position === 'number' &&
        typeof p.driverId === 'string' &&
        p.driverId.length > 0
    );
    if (picks.length === 0) return null;
    return {
      picks,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      pointsSystem: typeof parsed.pointsSystem === 'string' ? parsed.pointsSystem : undefined,
    };
  } catch {
    return null;
  }
}

export function writeDraft(season: number, positions: GridPosition[], pointsSystem?: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const picks = extractPicks(positions);
    const key = draftStorageKey(season);
    if (picks.length === 0) {
      localStorage.removeItem(key);
      return;
    }
    const draft: SavedDraft = {
      picks,
      updatedAt: new Date().toISOString(),
      ...(pointsSystem ? { pointsSystem } : {}),
    };
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function clearDraft(season: number): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(draftStorageKey(season));
  } catch {
    // Ignore storage errors
  }
}
