import { API_BASE_URL } from '../utils/constants';
import type { LockedPosition, PositionScore } from './predictions';

export const GLOBAL_LEAGUE_ID = 'global';

export interface LeagueSummary {
  id: string;
  code: string | null;
  name: string;
  visibility: 'private' | 'public' | 'global';
  season: number;
  memberCount: number;
  isMember: boolean;
  isOwner: boolean;
}

export interface LeagueStandingRow {
  rank: number;
  userId: string;
  name: string;
  image: string | null;
  points: number;
  exact: number;
  near: number;
  racesScored: number;
  lockedNextRace: boolean;
  isMe: boolean;
}

export interface LeagueDetailResponse {
  league: LeagueSummary;
  nextRaceId: string | null;
  standings: LeagueStandingRow[];
  me: LeagueStandingRow | null;
}

export interface MemberRaceGrid {
  raceId: string;
  isSprint: boolean;
  locked: boolean;
  hidden: boolean;
  positions?: LockedPosition[];
  lockedAt?: string;
  points?: number;
  exact?: number;
  near?: number;
  breakdown?: PositionScore[];
}

export interface LeagueMemberPicksResponse {
  user: { id: string; name: string; image: string | null };
  season: number;
  races: Record<string, MemberRaceGrid>;
}

export async function listLeagues(season: number): Promise<LeagueSummary[]> {
  const res = await fetch(`${API_BASE_URL}/api/leagues?season=${season}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to load leagues');
  const data = (await res.json()) as { leagues: LeagueSummary[] };
  return data.leagues || [];
}

export async function createLeague(params: {
  name: string;
  visibility?: 'private' | 'public';
  season: number;
}): Promise<LeagueSummary> {
  const res = await fetch(`${API_BASE_URL}/api/leagues`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as { league?: LeagueSummary; error?: string };
  if (!res.ok || !data.league) {
    throw new Error(data.error || 'Failed to create league');
  }
  return data.league;
}

export async function joinLeague(params: { code?: string; leagueId?: string }): Promise<LeagueSummary> {
  const res = await fetch(`${API_BASE_URL}/api/leagues/join`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as { league?: LeagueSummary; error?: string };
  if (!res.ok || !data.league) {
    throw new Error(data.error || 'League not found');
  }
  return data.league;
}

export async function getLeagueDetail(idOrCode: string, season: number): Promise<LeagueDetailResponse> {
  const res = await fetch(
    `${API_BASE_URL}/api/leagues/${encodeURIComponent(idOrCode)}?season=${season}`,
    { credentials: 'include' }
  );
  if (!res.ok) throw new Error('League not found');
  return res.json();
}

export async function getLeagueMemberPicks(
  idOrCode: string,
  userId: string,
  season: number
): Promise<LeagueMemberPicksResponse> {
  const res = await fetch(
    `${API_BASE_URL}/api/leagues/${encodeURIComponent(idOrCode)}/member/${encodeURIComponent(userId)}?season=${season}`,
    { credentials: 'include' }
  );
  if (!res.ok) throw new Error('Failed to load member picks');
  return res.json();
}
