import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from '../index';
import type { Driver, Team } from '../../types';

const selectDrivers = (state: RootState): Driver[] => state.seasonData.drivers;
const selectPastResults = (state: RootState) => state.seasonData.pastResults;

/**
 * Splits the season's driver list into drivers who have actually raced (or the
 * full entry list before Round 1) and FP1/reserve-only entries who haven't
 * started a race or sprint. Keeps practice-only drivers from crowding the
 * picker while keeping them reachable behind an optional toggle.
 */
export const selectPickerDrivers = createSelector(
  [selectDrivers, selectPastResults],
  (drivers, pastResults): { primary: Driver[]; reserves: Driver[] } => {
    const racedIds = new Set<string>();
    Object.values(pastResults).forEach((results) => {
      results.forEach((r) => racedIds.add(r.driverId));
    });
    if (racedIds.size === 0) {
      return { primary: drivers, reserves: [] };
    }
    const primary: Driver[] = [];
    const reserves: Driver[] = [];
    drivers.forEach((d) => {
      if (racedIds.has(d.id)) primary.push(d);
      else reserves.push(d);
    });
    return primary.length > 0 ? { primary, reserves } : { primary: drivers, reserves: [] };
  }
);

export const selectDriversByIdMap = createSelector(
  [selectDrivers],
  (drivers) => {
    const map: Record<string, Driver> = {};
    drivers.forEach(driver => {
      map[driver.id] = driver;
    });
    return map;
  }
);

export const getDriverLastName = (driverId: string): string => {
  const parts = driverId.split('_');
  const lastName = parts[parts.length - 1];
  return lastName.charAt(0).toUpperCase() + lastName.slice(1);
};

export const getDriverDisplayName = (driver: Driver): string => {
  return driver.familyName.toUpperCase();
};

const getDisplayName = (name: string): string => {
  return name.replace(/\s*F1\s+Team\s*$/i, '').trim();
};

const selectTeams = (state: RootState): Team[] => state.seasonData.teams;

export const selectTeamsByIdMap = createSelector(
  [selectTeams],
  (teams) => {
    const map: Record<string, Team> = {};
    teams.forEach(team => {
      map[team.id] = {
        ...team,
        name: getDisplayName(team.name)
      };
    });
    return map;
  }
);

export const selectRaces = (state: RootState) => state.seasonData.races;
