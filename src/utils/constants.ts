/**
 * The live season: the UTC calendar year, so "/" moves to the new season at
 * 1 Jan 00:00 UTC with no deploy. In the browser this is read at page load.
 *
 * In .astro frontmatter it is the BUILD year, baked into static HTML until the
 * next deploy. Keep it out of static markup where a stale year would mislead
 * (link targets, "current season" labels); link /{year} instead.
 *
 * "Live" is not "has results": from 1 Jan to the first race the live season has
 * none. Driver pages want the newest season with results (see utils/drivers.ts).
 */
export const CURRENT_SEASON = new Date().getUTCFullYear();

export const getActiveSeason = () => window.INITIAL_YEAR || CURRENT_SEASON;

// Keep in sync with PAID_SEASON_THRESHOLD in the API.
// Real enforcement is server-side; this is for UI prelock only.
export const PAID_SEASON_THRESHOLD = 2012;
export const isPaidSeason = (year: number): boolean => year < PAID_SEASON_THRESHOLD;

export const API_BASE_URL = import.meta.env.PUBLIC_API_BASE_URL;

const SEASON_DRIVER_COUNT: { [key: number]: number } = {
  2027: 22,
  2026: 22,
  2025: 20,
  2024: 20,
  2023: 20,
  2022: 20,
  2021: 20,
  2020: 20,
  2019: 20,
  2018: 20,
  2017: 20,
  2016: 22,
  2015: 20,
  2014: 22,
  2013: 22,
  2012: 24,
  2011: 24,
  2010: 24,
  2009: 20,
  2008: 22,
  2007: 22,
  2006: 22,
  2005: 20,
  2004: 20,
  2003: 20,
  2002: 22,
  2001: 22,
  2000: 22,
  1999: 22,
  1998: 22,
  // Pre-qualifying era: large grids. Values are the max classified finishing
  // position that season, so no official result is clipped when seeding the grid.
  1997: 22,
  1996: 22,
  1995: 26,
  1994: 27,
  1993: 26,
  1992: 26,
  1991: 26,
  // 1981–1990 turbo era (from grid-size.ts; max kept finishing position per season).
  1990: 27,
  1989: 26,
  1988: 27,
  1987: 27,
  1986: 27,
  1985: 27,
  1984: 27,
  1983: 26,
  1982: 28,
  1981: 27,
  // 1958–1980 (max kept finishing position per season, from the fixtures). For
  // 1958–60 this is the Grand Prix depth: the Indy 500 classified 33, but nothing
  // below its top five (plus the fastest lap) scored, so clipping it changes no total.
  1980: 26,
  1979: 25,
  1978: 26,
  1977: 26,
  1976: 27,
  1975: 28,
  1974: 31,
  1973: 29,
  1972: 31,
  1971: 29,
  1970: 24,
  1969: 20,
  1968: 23,
  1967: 24,
  1966: 20,
  1965: 23,
  1964: 23,
  1963: 23,
  1962: 26,
  1961: 32,
  1960: 24,
  1959: 24,
  1958: 26,
};

export const getGridPositions = (season: number): number => {
  if (SEASON_DRIVER_COUNT[season]) return SEASON_DRIVER_COUNT[season];
  // A season newer than this table: assume last listed year's grid size.
  const newest = Math.max(...Object.keys(SEASON_DRIVER_COUNT).map(Number));
  return season > newest ? SEASON_DRIVER_COUNT[newest] : SEASON_DRIVER_COUNT[season];
};

export const SKELETON_CONFIG = {
  races: 24,
  drivers: getGridPositions(CURRENT_SEASON),
  teams: CURRENT_SEASON >= 2026 ? 11 : 10,
  year: CURRENT_SEASON
};

export const BREAKPOINTS = {
  mobile: 640,
  tablet: 1024,
} as const;

export const COUNTRY_CODE_MAP: Record<string, string> = {
  'australia': 'au',
  'china': 'cn',
  'japan': 'jp',
  'bahrain': 'bh',
  'saudi arabia': 'sa',
  'usa': 'us',
  'italy': 'it',
  'monaco': 'mc',
  'canada': 'ca',
  'spain': 'es',
  'austria': 'at',
  'uk': 'uk',
  'great britain': 'uk',
  'hungary': 'hu',
  'belgium': 'be',
  'netherlands': 'nl',
  'azerbaijan': 'az',
  'singapore': 'sg',
  'united states': 'us',
  'mexico': 'mx',
  'brazil': 'br',
  'las vegas': 'us',
  'qatar': 'qa',
  'uae': 'ae',
  'united arab emirates': 'ae',
  'france': 'fr',
  'portugal': 'pt',
  'turkey': 'tr',
  'russia': 'ru',
  'germany': 'de',
  'malaysia': 'my',
  'san marino': 'sm',
  'korea': 'kr',
  'india': 'in',
  // Historic-only venues, surfaced once /tracks listed every circuit rather
  // than only the ones on a modern calendar.
  'argentina': 'ar',
  'south africa': 'za',
} as const;