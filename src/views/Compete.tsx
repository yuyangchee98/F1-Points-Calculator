import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { type RootState, useAppDispatch } from '../store';
import { openAuthModal } from '../store/slices/authSlice';
import { fetchLockedPredictions, lockPrediction } from '../store/slices/lockedPredictionsSlice';
import { competeGridClearEverything, competeGridHydrateRace } from '../store/slices/competeGridSlice';
import { selectDriver, setMobileView } from '../store/slices/uiSlice';
import { selectLockedPredictions } from '../store/selectors/lockedPredictionsSelectors';
import {
  getDriverDisplayName,
  getDriverLastName,
  selectDriversByIdMap,
  selectPickerDrivers,
  selectTeamsByIdMap,
} from '../store/selectors/dataSelectors';
import { useAuth } from '../hooks/useAuth';
import useRaceResults from '../hooks/useRaceResults';
import useWindowSize from '../hooks/useWindowSize';
import { CURRENT_SEASON, getGridPositions } from '../utils/constants';
import {
  createLeague,
  getLeagueDetail,
  getLeagueMemberPicks,
  GLOBAL_LEAGUE_ID,
  joinLeague,
  listLeagues,
  type LeagueDetailResponse,
  type LeagueSummary,
  type MemberRaceGrid,
} from '../api/leagues';
import LazyDndProvider from '../components/common/LazyDndProvider';
import ToastContainer, { toastService } from '../components/common/ToastContainer';
import Layout from '../components/layout/Layout';
import DriverSelection from '../components/drivers/DriverSelection';
import TeamColorStripe from '../components/common/TeamColorStripe';
import GridSkeleton from '../components/common/GridSkeleton';
import DriverSelectionSkeleton from '../components/common/DriverSelectionSkeleton';
import { CompeteGridProvider } from '../contexts/GridContext';
import CompeteToolbar from './compete/CompeteToolbar';
import LeagueStandingsSidebar from './compete/LeagueStandingsSidebar';
import CompeteRaceGrid from './compete/CompeteRaceGrid';
import LeagueModal from './compete/LeagueModal';
import InviteJoinBanner from './compete/InviteJoinBanner';
import {
  getCalculatorPicksForRace,
  getOpenWeekendRaces,
  maxCompetePositions,
  shortRaceColumnName,
  shortRaceDate,
} from './compete/competeHelpers';

/**
 * Compete — exact 1:1 structural twin of Calculator (`App.tsx` + `Layout.tsx`):
 *   1) Slim toolbar ([League ▾] · Invite/+ Private League · ? · Lock Weekend)
 *   2) Left white sidebar: League Standings (click any player to inspect their grid)
 *   3) Full-bleed right workspace: DriverSelection tray + chronological CompeteRaceGrid
 */
const Compete: React.FC = () => {
  const dispatch = useAppDispatch();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { isMobile } = useWindowSize();

  useRaceResults(CURRENT_SEASON);

  const races = useSelector((state: RootState) => state.seasonData.races);
  const seasonLoading = useSelector((state: RootState) => state.seasonData.isLoading);
  const racesLoaded = useSelector((state: RootState) => state.seasonData.isLoaded);
  const lockedByRace = useSelector(selectLockedPredictions);
  const locksFetched = useSelector((state: RootState) => state.lockedPredictions.hasFetched);
  const competePositions = useSelector((state: RootState) => state.competeGrid.positions);
  const sandboxPositions = useSelector((state: RootState) => state.grid.positions);
  const mobileView = useSelector((state: RootState) => state.ui.mobileView);
  const selectedDriverId = useSelector((state: RootState) => state.ui.selectedDriver);
  const { primary: primaryDrivers } = useSelector(selectPickerDrivers);
  const driverById = useSelector(selectDriversByIdMap);
  const teamById = useSelector(selectTeamsByIdMap);

  const [leagues, setLeagues] = useState<LeagueSummary[]>([]);
  const [activeLeagueId, setActiveLeagueId] = useState<string>(GLOBAL_LEAGUE_ID);
  const [leagueDetail, setLeagueDetail] = useState<LeagueDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [friendRaces, setFriendRaces] = useState<Record<string, MemberRaceGrid> | null>(null);
  const [friendName, setFriendName] = useState<string>('');

  const [showLeagueModal, setShowLeagueModal] = useState(false);
  const [isLockingWeekend, setIsLockingWeekend] = useState(false);
  const [justLockedRaceIds, setJustLockedRaceIds] = useState<Set<string>>(new Set());
  const [lockConfirmMessage, setLockConfirmMessage] = useState<string | null>(null);
  const [a11yMessage, setA11yMessage] = useState<string>('');
  const [hoverHighlightDrivers, setHoverHighlightDrivers] = useState(false);
  const [pulseHighlightDrivers, setPulseHighlightDrivers] = useState(false);
  const [pulseOpenColumns, setPulseOpenColumns] = useState(false);
  const pulseTimerRef = useRef<number | null>(null);
  const colPulseTimerRef = useRef<number | null>(null);

  const fullGridCount = getGridPositions(CURRENT_SEASON);

  const handleNudgeDriverTray = useCallback(() => {
    setPulseHighlightDrivers(true);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setPulseHighlightDrivers(false);
      pulseTimerRef.current = null;
    }, 900);
  }, []);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (colPulseTimerRef.current) window.clearTimeout(colPulseTimerRef.current);
    };
  }, []);

  // Invite link banner (?join=CODE)
  const [invitePreview, setInvitePreview] = useState<LeagueSummary | null>(null);
  const [joiningInvite, setJoiningInvite] = useState(false);
  const hydratedLocksRef = useRef(false);
  const prevUserIdRef = useRef<string | undefined>(undefined);

  const openWeekendRaces = useMemo(() => getOpenWeekendRaces(races), [races]);
  const openRaceIds = useMemo(() => new Set(openWeekendRaces.map(r => r.id)), [openWeekendRaces]);
  const isViewingSelf = !viewingUserId || (!!user?.id && viewingUserId === user.id);
  const highlightDriverTray =
    isViewingSelf && !selectedDriverId && (hoverHighlightDrivers || pulseHighlightDrivers);

  // Reset lock hydration when signing out or switching accounts in the same tab
  useEffect(() => {
    if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== user?.id) {
      hydratedLocksRef.current = false;
      dispatch(competeGridClearEverything());
      setLockConfirmMessage(null);
      setViewingUserId(null);
    }
    prevUserIdRef.current = user?.id;
  }, [user?.id, dispatch]);

  // Announce driver selection to screen readers
  useEffect(() => {
    if (!selectedDriverId) return;
    const drv = driverById[selectedDriverId];
    if (drv) {
      setA11yMessage(`Selected ${getDriverDisplayName(drv)}. Choose a position from P1 to P10.`);
    }
  }, [selectedDriverId, driverById]);

  // Fetch user's locked predictions for current season
  useEffect(() => {
    if (user?.id) {
      dispatch(fetchLockedPredictions({ identifier: { userId: user.id }, season: CURRENT_SEASON }));
    }
  }, [user?.id, dispatch]);

  // Hydrate open weekend columns with the user's already-locked picks (so edits before lock are seamless)
  useEffect(() => {
    if (!racesLoaded || !locksFetched || hydratedLocksRef.current) return;
    if (openWeekendRaces.length === 0) return;
    for (const race of openWeekendRaces) {
      const existing = lockedByRace[race.id];
      if (existing && existing.positions.length > 0) {
        dispatch(competeGridHydrateRace({ raceId: race.id, picks: existing.positions }));
      }
    }
    hydratedLocksRef.current = true;
  }, [racesLoaded, locksFetched, openWeekendRaces, lockedByRace, dispatch]);

  // Keep desktop always on grid view (matches App.tsx)
  useEffect(() => {
    if (!isMobile && mobileView !== 'grid') {
      dispatch(setMobileView('grid'));
    }
  }, [isMobile, mobileView, dispatch]);

  // Load user's leagues (plus Global); select first joined private/public league or Global
  const refreshLeagues = useCallback(async (preferId?: string) => {
    try {
      const list = await listLeagues(CURRENT_SEASON);
      setLeagues(list);
      setActiveLeagueId(prev => {
        if (preferId && list.some(l => l.id === preferId)) return preferId;
        if (list.some(l => l.id === prev) && prev !== GLOBAL_LEAGUE_ID) return prev;
        const firstJoined = list.find(l => l.isMember && l.id !== GLOBAL_LEAGUE_ID);
        return firstJoined ? firstJoined.id : GLOBAL_LEAGUE_ID;
      });
    } catch {
      setLeagues([
        {
          id: GLOBAL_LEAGUE_ID,
          code: null,
          name: `${CURRENT_SEASON} Global`,
          visibility: 'global',
          season: CURRENT_SEASON,
          memberCount: 0,
          isMember: true,
          isOwner: false,
        },
      ]);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    refreshLeagues();
  }, [authLoading, user?.id, refreshLeagues]);

  // Handle ?join=CODE invite URL parameter
  useEffect(() => {
    if (authLoading || typeof window === 'undefined') return;
    const code = new URLSearchParams(window.location.search).get('join');
    if (!code) return;
    let cancelled = false;
    getLeagueDetail(code, CURRENT_SEASON)
      .then(detail => {
        if (cancelled) return;
        if (detail.league.isMember) {
          setActiveLeagueId(detail.league.id);
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.delete('join');
          window.history.replaceState({}, '', nextUrl.toString());
        } else {
          setInvitePreview(detail.league);
        }
      })
      .catch(() => {
        if (!cancelled) toastService.addToast('Invite link is invalid or expired.', 'warning');
      });
    return () => { cancelled = true; };
  }, [authLoading, user?.id]);

  // Load active league detail & standings
  const refreshLeagueDetail = useCallback(async (leagueId: string) => {
    setDetailLoading(true);
    try {
      const detail = await getLeagueDetail(leagueId, CURRENT_SEASON);
      setLeagueDetail(detail);
    } catch {
      setLeagueDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    refreshLeagueDetail(activeLeagueId);
  }, [activeLeagueId, authLoading, user?.id, refreshLeagueDetail]);

  // Load friend's picks when clicking a friend in the left sidebar
  useEffect(() => {
    if (!viewingUserId || (user?.id && viewingUserId === user.id)) {
      setFriendRaces(null);
      return;
    }
    let cancelled = false;
    getLeagueMemberPicks(activeLeagueId, viewingUserId, CURRENT_SEASON)
      .then(res => {
        if (cancelled) return;
        setFriendRaces(res.races);
        setFriendName(res.user.name);
      })
      .catch(() => {
        if (!cancelled) {
          setFriendRaces({});
          toastService.addToast('Could not load member picks.', 'warning');
        }
      });
    return () => { cancelled = true; };
  }, [viewingUserId, activeLeagueId, user?.id]);

  // Check which open columns have picks waiting in Calculator (for inline "Copy from Calculator")
  const calculatorAvailableByRace = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const race of openWeekendRaces) {
      const picks = getCalculatorPicksForRace(
        CURRENT_SEASON,
        race.id,
        fullGridCount,
        sandboxPositions
      );
      map[race.id] = picks.length > 0;
    }
    return map;
  }, [openWeekendRaces, sandboxPositions, fullGridCount]);

  const handleCopyFromCalculator = (raceId: string) => {
    const race = openWeekendRaces.find(r => r.id === raceId);
    if (!race) return;
    const picks = getCalculatorPicksForRace(
      CURRENT_SEASON,
      raceId,
      fullGridCount,
      sandboxPositions
    );
    if (picks.length === 0) return;
    dispatch(competeGridHydrateRace({ raceId, picks }));
    const msg = `Copied ${shortRaceColumnName(race)} picks from Calculator`;
    setA11yMessage(msg);
    toastService.addToast(msg, 'success');
  };

  // Compute Lock button label, progress fill & ready state across the open weekend (Sprint + GP)
  const openSessionsSummary = useMemo(() => {
    return openWeekendRaces.map(race => {
      const scoringCutoff = maxCompetePositions(race);
      const picks = competePositions
        .filter(p => p.raceId === race.id && p.driverId && p.position <= fullGridCount)
        .map(p => ({ position: p.position, driverId: p.driverId! }))
        .sort((a, b) => a.position - b.position);
      const locked = lockedByRace[race.id];
      const unchanged =
        !!locked &&
        locked.positions.length === picks.length &&
        locked.positions.every((lp, i) => lp.position === picks[i]?.position && lp.driverId === picks[i]?.driverId);
      const targetDenom = picks.length > scoringCutoff ? fullGridCount : scoringCutoff;
      return { race, scoringCutoff, maxPos: targetDenom, picks, isLocked: !!locked, unchanged };
    });
  }, [openWeekendRaces, competePositions, lockedByRace, fullGridCount]);

  const totalFilledSessions = openSessionsSummary.filter(s => s.picks.length > 0);
  const allFilledAlreadyLockedAndUnchanged =
    totalFilledSessions.length > 0 && totalFilledSessions.every(s => s.unchanged);

  // Auto-clear green confirmation strip as soon as the user modifies a pick
  useEffect(() => {
    if (lockConfirmMessage && !allFilledAlreadyLockedAndUnchanged) {
      setLockConfirmMessage(null);
    }
  }, [lockConfirmMessage, allFilledAlreadyLockedAndUnchanged]);

  const primaryOpenSession = useMemo(
    () => openSessionsSummary.find(s => !s.race.isSprint) ?? openSessionsSummary[0] ?? null,
    [openSessionsSummary]
  );

  // Used driver IDs in the primary open race (for dimming placed mobile chips)
  const usedInPrimaryOpen = useMemo(() => {
    const set = new Set<string>();
    if (!primaryOpenSession) return set;
    for (const p of primaryOpenSession.picks) set.add(p.driverId);
    return set;
  }, [primaryOpenSession]);

  const { lockLabel, lockProgress, lockReady } = useMemo(() => {
    if (openWeekendRaces.length === 0 || !primaryOpenSession) {
      return { lockLabel: 'Season Closed', lockProgress: 0, lockReady: false };
    }
    const gpName = shortRaceColumnName(primaryOpenSession.race);
    if (allFilledAlreadyLockedAndUnchanged) {
      return { lockLabel: `${gpName} Locked ✓`, lockProgress: 1, lockReady: false };
    }
    if (totalFilledSessions.length === 0) {
      return {
        lockLabel: isMobile
          ? `Pick (0/${primaryOpenSession.maxPos})`
          : `Pick drivers (0/${primaryOpenSession.maxPos})`,
        lockProgress: 0,
        lockReady: false,
      };
    }
    if (openWeekendRaces.length > 1 && totalFilledSessions.length > 1) {
      const filledTotal = totalFilledSessions.reduce((acc, s) => acc + s.picks.length, 0);
      const maxTotal = totalFilledSessions.reduce((acc, s) => acc + s.maxPos, 0);
      const allScoringZoneFull = totalFilledSessions.every(s => s.picks.length >= s.scoringCutoff);
      const anyLocked = totalFilledSessions.some(s => s.isLocked);
      return {
        lockLabel: anyLocked
          ? `Update Weekend (${filledTotal}/${maxTotal})`
          : `Lock Weekend (${filledTotal}/${maxTotal})`,
        lockProgress: maxTotal > 0 ? Math.min(1, filledTotal / maxTotal) : 0,
        lockReady: allScoringZoneFull,
      };
    }
    const target = totalFilledSessions[0];
    const targetName = target.race.isSprint
      ? `${shortRaceColumnName(target.race)} Sprint`
      : shortRaceColumnName(target.race);
    const scoringZoneFull = target.picks.length >= target.scoringCutoff;
    return {
      lockLabel: target.isLocked
        ? `Update ${targetName} (${target.picks.length}/${target.maxPos})`
        : `Lock ${targetName} (${target.picks.length}/${target.maxPos})`,
      lockProgress: target.maxPos > 0 ? Math.min(1, target.picks.length / target.maxPos) : 0,
      lockReady: scoringZoneFull,
    };
  }, [
    openWeekendRaces.length,
    primaryOpenSession,
    allFilledAlreadyLockedAndUnchanged,
    totalFilledSessions,
    isMobile,
  ]);

  const handleLockWeekend = async () => {
    if (!isAuthenticated || !user?.id) {
      dispatch(openAuthModal('signup'));
      return;
    }
    const toLock = openSessionsSummary.filter(s => s.picks.length > 0 && !s.unchanged);
    if (toLock.length === 0) return;

    setIsLockingWeekend(true);
    try {
      for (const session of toLock) {
        await dispatch(
          lockPrediction({
            identifier: { userId: user.id },
            season: CURRENT_SEASON,
            raceId: session.race.id,
            positions: session.picks,
          })
        ).unwrap();
      }
      await dispatch(fetchLockedPredictions({ identifier: { userId: user.id }, season: CURRENT_SEASON }));
      await refreshLeagueDetail(activeLeagueId);
      await refreshLeagues(activeLeagueId);

      // Trigger crisp green lock-in flash on locked columns + inline cross-league confirmation
      const lockedIds = new Set(toLock.map(s => s.race.id));
      setJustLockedRaceIds(lockedIds);
      window.setTimeout(() => setJustLockedRaceIds(new Set()), 1200);

      const firstDate = shortRaceDate(toLock[0].race.date);
      const confirmMsg = `Locked for all your leagues · Editable until ${firstDate}`;
      setLockConfirmMessage(confirmMsg);
      setA11yMessage(confirmMsg);
      toastService.addToast(confirmMsg, 'success');
    } catch {
      toastService.addToast('Could not lock prediction. Try again.', 'warning');
    } finally {
      setIsLockingWeekend(false);
    }
  };

  const activeLeague = useMemo(
    () => leagueDetail?.league ?? leagues.find(l => l.id === activeLeagueId) ?? null,
    [leagueDetail, leagues, activeLeagueId]
  );

  const handleCopyInvite = async () => {
    if (!activeLeague?.code || typeof window === 'undefined') return;
    const inviteUrl = `${window.location.origin}/compete?join=${activeLeague.code}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toastService.addToast(`Invite link copied (${activeLeague.code})`, 'success');
    } catch {
      toastService.addToast(`Invite code: ${activeLeague.code}`, 'info');
    }
  };

  const handleCreateLeague = async (name: string, visibility: 'private' | 'public') => {
    if (!isAuthenticated) {
      dispatch(openAuthModal('signup'));
      throw new Error('Sign in to create a league.');
    }
    const created = await createLeague({ name, visibility, season: CURRENT_SEASON });
    await refreshLeagues(created.id);
    setActiveLeagueId(created.id);
    setViewingUserId(null);
    if (created.code && typeof window !== 'undefined') {
      const inviteUrl = `${window.location.origin}/compete?join=${created.code}`;
      navigator.clipboard?.writeText(inviteUrl).catch(() => {});
      toastService.addToast(`Created ${created.name} — invite link copied (${created.code})`, 'success');
    }
  };

  const handleJoinLeague = async (code: string) => {
    if (!isAuthenticated) {
      dispatch(openAuthModal('signup'));
      throw new Error('Sign in to join a league.');
    }
    const joined = await joinLeague({ code });
    await refreshLeagues(joined.id);
    setActiveLeagueId(joined.id);
    setViewingUserId(null);
    toastService.addToast(`Joined ${joined.name}`, 'success');
  };

  const handleAcceptInviteBanner = async () => {
    if (!invitePreview) return;
    if (!isAuthenticated) {
      dispatch(openAuthModal('signup'));
      return;
    }
    setJoiningInvite(true);
    try {
      const joined = await joinLeague({ leagueId: invitePreview.id });
      setInvitePreview(null);
      if (typeof window !== 'undefined') {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('join');
        window.history.replaceState({}, '', nextUrl.toString());
      }
      await refreshLeagues(joined.id);
      setActiveLeagueId(joined.id);
      toastService.addToast(`Joined ${joined.name}`, 'success');
    } catch {
      toastService.addToast('Could not join league.', 'warning');
    } finally {
      setJoiningInvite(false);
    }
  };

  const handleSelectSidebarUser = (uid: string) => {
    if (user?.id && uid === user.id) {
      setViewingUserId(null);
    } else {
      setViewingUserId(uid);
      const found = leagueDetail?.standings.find(s => s.userId === uid);
      if (found) setFriendName(found.name);
    }
    if (isMobile) dispatch(setMobileView('grid'));
  };

  const handlePromptEnterGrid = () => {
    setViewingUserId(null);
    if (isMobile) dispatch(setMobileView('grid'));
    handleNudgeDriverTray();
    setPulseOpenColumns(true);
    if (colPulseTimerRef.current) window.clearTimeout(colPulseTimerRef.current);
    colPulseTimerRef.current = window.setTimeout(() => {
      setPulseOpenColumns(false);
      colPulseTimerRef.current = null;
    }, 1000);
    const firstOpen = openWeekendRaces[0];
    if (firstOpen) {
      window.setTimeout(() => {
        const slot = document.querySelector<HTMLElement>(`[data-compete-slot="${firstOpen.id}::1"]`);
        slot?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        slot?.focus();
      }, 40);
    }
  };

  const selectedDriverObj = selectedDriverId ? driverById[selectedDriverId] : null;
  const nextRaceName = primaryOpenSession
    ? shortRaceColumnName(primaryOpenSession.race)
    : openWeekendRaces[0]
      ? shortRaceColumnName(openWeekendRaces[0])
      : undefined;

  return (
    <LazyDndProvider>
      <div className="app bg-surface-sunken">
        <ToastContainer />
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {a11yMessage}
        </div>

        <CompeteToolbar
          leagues={leagues}
          activeLeagueId={activeLeagueId}
          activeLeague={activeLeague}
          onSelectLeague={id => {
            setActiveLeagueId(id);
            setViewingUserId(null);
          }}
          onOpenLeagueModal={() => setShowLeagueModal(true)}
          onCopyInvite={handleCopyInvite}
          lockLabel={lockLabel}
          lockProgress={lockProgress}
          lockReady={lockReady}
          lockDisabled={
            openWeekendRaces.length === 0 ||
            totalFilledSessions.length === 0 ||
            allFilledAlreadyLockedAndUnchanged
          }
          isLocking={isLockingWeekend}
          showLockButton={isViewingSelf && openWeekendRaces.length > 0}
          onLock={handleLockWeekend}
          mobileView={mobileView}
          onMobileViewChange={v => dispatch(setMobileView(v))}
          myRank={leagueDetail?.me?.rank ?? null}
        />

        <div className="flex-1 min-h-0">
          <Layout
            sidebar={
              <LeagueStandingsSidebar
                detail={leagueDetail}
                loading={detailLoading}
                viewingUserId={viewingUserId}
                currentUserId={user?.id}
                currentUserName={user?.name}
                nextRaceName={nextRaceName}
                onSelectUser={handleSelectSidebarUser}
                onPromptEnterGrid={handlePromptEnterGrid}
                onCopyInvite={activeLeague?.code ? handleCopyInvite : undefined}
                onOpenLeagueModal={() => setShowLeagueModal(true)}
              />
            }
            content={
              <div className="flex-1 min-h-0 flex flex-col px-2 sm:px-3 pt-2 pb-[var(--bottombar-h)] w-full">
                <div className={`flex-1 min-h-0 flex flex-col ${mobileView === 'grid' || !isMobile ? '' : 'hidden'}`}>
                  {seasonLoading && !racesLoaded ? (
                    <>
                      <div className="shrink-0"><DriverSelectionSkeleton /></div>
                      <div className="flex-1 min-h-0 overflow-hidden mt-2"><GridSkeleton /></div>
                    </>
                  ) : (
                    <CompeteGridProvider>
                      {isViewingSelf ? (
                        isMobile ? (
                          <div
                            className={`shrink-0 mb-2 rounded-lg p-1.5 max-h-28 overflow-y-auto border transition-all duration-200 ${
                              highlightDriverTray
                                ? 'bg-blue-50/70 border-interactive ring-2 ring-interactive/40'
                                : 'bg-surface'
                            }`}
                          >
                            <div className="flex flex-wrap gap-1.5">
                              {primaryDrivers.map(driver => {
                                const team = teamById[driver.team];
                                const selected = selectedDriverId === driver.id;
                                const placed = usedInPrimaryOpen.has(driver.id);
                                return (
                                  <button
                                    key={driver.id}
                                    type="button"
                                    onClick={() => dispatch(selectDriver(selected ? null : driver.id))}
                                    className={`relative overflow-hidden inline-flex items-center py-1.5 pr-2.5 rounded text-xs font-semibold border transition-all ${
                                      selected
                                        ? 'border-interactive bg-blue-50 text-interactive ring-1 ring-interactive/30'
                                        : placed
                                          ? 'border-carbon-200 bg-surface text-ink opacity-45'
                                          : 'border-carbon-200 bg-surface text-ink'
                                    }`}
                                    style={{ paddingLeft: '10px' }}
                                  >
                                    <TeamColorStripe team={team} widthPx={3} />
                                    <span>{getDriverLastName(driver.id)}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="shrink min-h-0 overflow-hidden p-0.5 -m-0.5">
                            <DriverSelection highlighted={highlightDriverTray} />
                          </div>
                        )
                      ) : (
                        <div className="shrink-0 mb-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-between gap-3 text-sm">
                          <span className="text-ink truncate">
                            Viewing <strong>{friendName || 'Member'}</strong>&apos;s {CURRENT_SEASON} picks
                          </span>
                          <button
                            type="button"
                            onClick={() => setViewingUserId(null)}
                            className="shrink-0 px-2.5 py-1 rounded-md bg-brand hover:bg-brand-strong text-white text-xs font-semibold"
                          >
                            Back to You
                          </button>
                        </div>
                      )}

                      {/* Active driver placement banner (desktop click-to-place & mobile tap-to-place) */}
                      {isViewingSelf && selectedDriverObj && (
                        <div className="shrink-0 mb-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-between gap-2 text-xs font-semibold text-interactive">
                          <span className="truncate">
                            Tap any highlighted slot to place{' '}
                            <strong>{getDriverDisplayName(selectedDriverObj)}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => dispatch(selectDriver(null))}
                            className="shrink-0 px-2 py-0.5 rounded bg-surface border border-blue-200 text-ink-secondary hover:text-ink text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {/* Inline cross-league lock confirmation strip */}
                      {isViewingSelf && lockConfirmMessage && (
                        <div className="shrink-0 mb-2 px-3 py-1.5 rounded-lg bg-[#e8f6ee] border border-[#9cdbb8] flex items-center justify-between gap-2 text-xs font-semibold text-[#0b6e3d]">
                          <span className="truncate">✓ {lockConfirmMessage}</span>
                          <button
                            type="button"
                            onClick={() => setLockConfirmMessage(null)}
                            aria-label="Dismiss confirmation"
                            className="shrink-0 px-1.5 py-0.5 rounded hover:bg-[#d5f0e0] text-[#0b6e3d]"
                          >
                            ×
                          </button>
                        </div>
                      )}

                      <CompeteRaceGrid
                        races={races}
                        openRaceIds={openRaceIds}
                        isViewingSelf={isViewingSelf}
                        isMobile={isMobile}
                        lockedByRace={lockedByRace}
                        justLockedRaceIds={justLockedRaceIds}
                        pulseOpenColumns={pulseOpenColumns}
                        friendRaces={friendRaces}
                        friendName={friendName}
                        calculatorAvailableByRace={calculatorAvailableByRace}
                        onCopyFromCalculator={handleCopyFromCalculator}
                        onAnnounce={setA11yMessage}
                        onEmptySlotHoverChange={setHoverHighlightDrivers}
                        onEmptySlotNudge={handleNudgeDriverTray}
                      />
                    </CompeteGridProvider>
                  )}
                </div>
              </div>
            }
          />
        </div>

        {showLeagueModal && (
          <LeagueModal
            onClose={() => setShowLeagueModal(false)}
            onCreate={handleCreateLeague}
            onJoin={handleJoinLeague}
          />
        )}

        {invitePreview && (
          <InviteJoinBanner
            league={invitePreview}
            nextRaceName={nextRaceName}
            isAuthenticated={isAuthenticated}
            joining={joiningInvite}
            onJoin={handleAcceptInviteBanner}
            onDismiss={() => setInvitePreview(null)}
          />
        )}
      </div>
    </LazyDndProvider>
  );
};

export default Compete;
