import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { RootState } from '../../store';
import PositionColumn from './PositionColumn';
import RaceColumn from './RaceColumn';
import GridToolbar from './GridToolbar';
import useWindowSize from '../../hooks/useWindowSize';
import { useGridContext } from '../../contexts/GridContext';
import { togglePositionColumnMode, toggleConsensus } from '../../store/slices/uiSlice';
import { selectDriverStandings } from '../../store/selectors/resultsSelectors';
import { selectLockedPredictions } from '../../store/selectors/lockedPredictionsSelectors';
import { useAppDispatch } from '../../store';
import { getActiveSeason, getGridPositions } from '../../utils/constants';
import { getPointsForPositionWithSystem } from '../../data/pointsSystems';
import { getSprintPoints } from '../../data/seasonRules';
import { trackEvent, GA_EVENTS } from '../../utils/analytics';
import type { Race } from '../../types';

interface RaceGridProps {
  scrollRef?: React.RefObject<HTMLDivElement>;
  onReset: () => void;
  onToggleOfficialResults: () => void;
  onOpenHistory: () => void;
  onOpenExport: () => void;
  showOfficialResults: boolean;
  toolbar?: React.ReactNode;
  racesOverride?: Race[];
  gridPositionCount?: number;
  onEmptySlotHoverChange?: (hovering: boolean) => void;
  onEmptySlotNudge?: () => void;
  onAnnounce?: (msg: string) => void;
}

const POSITION_COLUMN_WIDTH = 64;
const HEADER_HEIGHT = 56;
const ROW_HEIGHT = 60;
const GAP = 6;
const OVERSCAN = 2;

const RaceGrid: React.FC<RaceGridProps> = ({
  scrollRef,
  onReset,
  onToggleOfficialResults,
  onOpenHistory,
  onOpenExport,
  showOfficialResults,
  toolbar,
  racesOverride,
  gridPositionCount,
  onEmptySlotHoverChange,
  onEmptySlotNudge,
  onAnnounce,
}) => {
  const dispatch = useAppDispatch();
  const { positions: gridPositions } = useGridContext();
  const allRaces = useSelector((state: RootState) => state.seasonData.races);
  const races = racesOverride || allRaces;
  const positionColumnMode = useSelector((state: RootState) => state.ui.positionColumnMode);
  const showConsensus = useSelector((state: RootState) => state.ui.showConsensus);
  const selectedPointsSystem = useSelector((state: RootState) => state.ui.selectedPointsSystem);
  const driverStandings = useSelector(selectDriverStandings);
  const lockedPredictions = useSelector(selectLockedPredictions);
  const { isMobile, isTablet } = useWindowSize();

  const [hasInitiallyRendered, setHasInitiallyRendered] = useState(false);

  const internalScrollRef = useRef<HTMLDivElement>(null);
  const actualScrollRef = scrollRef || internalScrollRef;

  const columnWidth = isMobile ? 100 + GAP : isTablet ? 110 + GAP : 120 + GAP;

  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: races.length,
    getScrollElement: () => actualScrollRef.current,
    estimateSize: () => columnWidth,
    overscan: OVERSCAN,
  });

  useEffect(() => {
    if (!actualScrollRef?.current || races.length === 0) return;

    const firstUpcomingRaceIndex = races.findIndex(race => !race.completed);
    if (firstUpcomingRaceIndex === -1) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scrollTimeout = setTimeout(() => {
      columnVirtualizer.scrollToIndex(
        Math.max(0, firstUpcomingRaceIndex - 1),
        { behavior: prefersReducedMotion ? 'auto' : 'smooth', align: 'start' }
      );
    }, 100);

    return () => clearTimeout(scrollTimeout);
  }, [races, columnVirtualizer]);

  useEffect(() => {
    const timer = setTimeout(() => setHasInitiallyRendered(true), 600);
    return () => clearTimeout(timer);
  }, []);

  const virtualColumns = columnVirtualizer.getVirtualItems();
  const totalVirtualWidth = columnVirtualizer.getTotalSize();

  const activeSeason = getActiveSeason();
  const posCount = gridPositionCount ?? getGridPositions(activeSeason);

  // Track first empty slot per race and the first upcoming empty race for gentle P1 hint
  const firstUpcomingRaceId = useMemo(
    () => races.find(r => !r.completed)?.id ?? null,
    [races]
  );

  const { filledCountByRace, firstEmptyByRace } = useMemo(() => {
    const byRace = new Map<string, Set<number>>();
    for (const p of gridPositions) {
      if (!p.driverId) continue;
      let set = byRace.get(p.raceId);
      if (!set) {
        set = new Set<number>();
        byRace.set(p.raceId, set);
      }
      set.add(p.position);
    }
    const counts = new Map<string, number>();
    const firstEmpty = new Map<string, number>();
    for (const race of races) {
      const filled = byRace.get(race.id);
      counts.set(race.id, filled?.size ?? 0);
      let first = -1;
      for (let pos = 1; pos <= posCount; pos++) {
        if (!filled?.has(pos)) {
          first = pos;
          break;
        }
      }
      firstEmpty.set(race.id, first);
    }
    return { filledCountByRace: counts, firstEmptyByRace: firstEmpty };
  }, [gridPositions, races, posCount]);

  // Last scoring position for GPs and Sprints under the active rules, used to
  // draw a clean cutoff line (P8 on modern sprints, P10 on modern GPs) and dim
  // empty non-scoring slots below it.
  let maxGpScoringPos = 0;
  let maxSprintScoringPos = 0;
  for (let p = 1; p <= posCount; p++) {
    if (getPointsForPositionWithSystem(p, selectedPointsSystem) > 0) maxGpScoringPos = p;
    if (getSprintPoints(p, activeSeason) > 0) maxSprintScoringPos = p;
  }

  const toolbarContent = toolbar !== undefined ? toolbar : (
    <GridToolbar
      activeSeason={getActiveSeason()}
      onReset={onReset}
      onToggleOfficialResults={onToggleOfficialResults}
      onOpenHistory={onOpenHistory}
      onOpenExport={onOpenExport}
      showOfficialResults={showOfficialResults}
      onToggleConsensus={() => {
        dispatch(toggleConsensus());
        trackEvent(GA_EVENTS.GRID_ACTIONS.TOGGLE_CONSENSUS, 'Grid Actions', !showConsensus ? 'show' : 'hide');
      }}
      showConsensus={showConsensus}
    />
  );

  return (
    <div className="relative bg-surface shadow-xs rounded-lg border flex flex-col h-full overflow-hidden">
      <div className="shrink-0">{toolbarContent}</div>

      <div
        ref={actualScrollRef}
        id="race-grid"
        className="flex-1 min-h-0 overflow-auto p-2 pr-6"
      >
        <div
          style={{
            width: POSITION_COLUMN_WIDTH + GAP + totalVirtualWidth,
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', marginBottom: GAP, height: HEADER_HEIGHT }}>
            <div
              className="sticky left-0 z-header bg-surface grid-sticky-edge"
              style={{ width: POSITION_COLUMN_WIDTH, height: HEADER_HEIGHT, flexShrink: 0 }}
            >
            <div
              className="position-header cursor-pointer flex flex-col items-center justify-center gap-0.5 group w-full h-full"
              onClick={() => dispatch(togglePositionColumnMode())}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dispatch(togglePositionColumnMode()); } }}
              title={`Click to switch to ${positionColumnMode === 'position' ? 'championship standings' : 'grid positions'} view`}
            >
              <span className="text-2xs font-bold uppercase tracking-wide">
                {positionColumnMode === 'position' ? 'Grid' : 'Driver'}
              </span>
              <span className="text-2xs opacity-70">
                {positionColumnMode === 'position' ? 'Position' : 'Standings'}
              </span>
              <svg
                className="w-3 h-3 opacity-60 group-hover:opacity-100 transition-opacity"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
              </svg>
            </div>
            </div>

            <div style={{ width: GAP, flexShrink: 0 }} />

            <div style={{ position: 'relative', width: totalVirtualWidth, height: HEADER_HEIGHT }}>
              {virtualColumns.map(virtualColumn => {
                const race = races[virtualColumn.index];
                const lockedPrediction = lockedPredictions[race.id];
                const isLocked = !!lockedPrediction;
                const hasScore = lockedPrediction?.score !== undefined;

                const headerContent = (
                  <>
                    <span className={`${isMobile ? 'text-xs' : 'text-sm'} flex items-center justify-center gap-1 min-w-0 max-w-full`}>
                      {race.countryCode && (
                        <img
                          src={`/flags/${race.countryCode}.webp`}
                          alt={race.country}
                          className="flag !mr-0 shrink-0"
                        />
                      )}
                      {(() => {
                        const label = race.name
                          .split('-')
                          .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                          .join(' ');
                        return race.trackSlug ? (
                          <a
                            href={`/tracks/${race.trackSlug}`}
                            className="line-clamp-2 leading-tight underline decoration-dotted decoration-2 decoration-ink/70 underline-offset-2 hover:decoration-solid hover:decoration-ink"
                            onClick={e => e.stopPropagation()}
                            title={`${label} — results by year`}
                          >
                            {label}
                          </a>
                        ) : (
                          <span className="line-clamp-2 leading-tight">{label}</span>
                        );
                      })()}
                    </span>
                    {/* Sprint cutoff cue + Lock/Score badges */}
                    {race.isSprint && maxSprintScoringPos > 0 && (
                      <span
                        className="text-[9px] leading-none font-bold tracking-wide uppercase bg-carbon-700 text-white px-1.5 py-0.5 rounded-sm"
                        title={`Sprint race: top ${maxSprintScoringPos} score points`}
                      >
                        Top {maxSprintScoringPos}
                      </span>
                    )}
                    {hasScore ? (
                      <span
                        className="text-2xs bg-carbon-100 text-ink-secondary px-1.5 py-0.5 rounded-sm font-semibold tnum"
                        title={`You scored ${lockedPrediction.score?.percentage}%`}
                      >
                        {lockedPrediction.score?.percentage}%
                      </span>
                    ) : isLocked ? (
                      <svg
                        className="w-3.5 h-3.5 text-ink-muted"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-label="Prediction locked"
                      >
                        <title>Prediction locked</title>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    ) : race.completed ? (
                      <span className="completed-indicator" title="Completed Race">✓</span>
                    ) : null}
                  </>
                );

                const headerStyle = {
                  position: 'absolute' as const,
                  left: virtualColumn.start,
                  top: 0,
                  width: columnWidth - GAP,
                  height: HEADER_HEIGHT,
                };

                const headerClassName = `race-header ${race.isSprint ? 'sprint' : ''} ${race.completed ? 'completed-race-header' : ''}`;

                return (
                  <div
                    key={race.id}
                    className={headerClassName}
                    style={headerStyle}
                  >
                    {headerContent}
                  </div>
                );
              })}
            </div>
          </div>

          {Array.from({ length: posCount }, (_, i) => i + 1).map(position => {
            const animationClass = !hasInitiallyRendered
              ? `animate-grid-entry grid-row-${Math.min(position, 10)}`
              : '';

            return (
              <div
                key={position}
                className={animationClass}
                style={{
                  display: 'flex',
                  marginBottom: GAP,
                  height: ROW_HEIGHT,
                }}
              >
                <div
                  className="sticky left-0 z-10 bg-surface grid-sticky-edge"
                  style={{
                    width: POSITION_COLUMN_WIDTH,
                    height: ROW_HEIGHT,
                    flexShrink: 0,
                  }}
                >
                  <PositionColumn
                    position={position}
                    mode={positionColumnMode}
                    standings={driverStandings}
                    style={{
                      width: '100%',
                      height: '100%',
                    }}
                  />
                </div>

                <div style={{ width: GAP, flexShrink: 0 }} />

                <div style={{ position: 'relative', width: totalVirtualWidth, height: ROW_HEIGHT }}>
                  {virtualColumns.map(virtualColumn => {
                    const race = races[virtualColumn.index];
                    const cutoffPos = race.isSprint ? maxSprintScoringPos : maxGpScoringPos;
                    const isNonScoring = cutoffPos > 0 && position > cutoffPos;
                    const isPointsCutoff = cutoffPos > 0 && cutoffPos < posCount && position === cutoffPos;
                    const isFirstEmptyInRace = firstEmptyByRace.get(race.id) === position;
                    const showEmptyP1Hint =
                      race.id === firstUpcomingRaceId &&
                      (filledCountByRace.get(race.id) ?? 0) === 0;

                    return (
                      <RaceColumn
                        key={`${race.id}-${position}`}
                        race={race}
                        position={position}
                        maxPosition={posCount}
                        isNonScoring={isNonScoring}
                        isPointsCutoff={isPointsCutoff}
                        isFirstEmptyInRace={isFirstEmptyInRace}
                        showEmptyP1Hint={showEmptyP1Hint}
                        isMobile={isMobile}
                        onEmptySlotHoverChange={onEmptySlotHoverChange}
                        onEmptySlotNudge={onEmptySlotNudge}
                        onAnnounce={onAnnounce}
                        style={{
                          position: 'absolute',
                          left: virtualColumn.start,
                          top: 0,
                          width: columnWidth - GAP,
                          height: ROW_HEIGHT,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle right-edge scroll fade hinting more races continue horizontally */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 bottom-0 w-7 bg-gradient-to-l from-white/90 to-transparent"
      />
    </div>
  );
};

export default RaceGrid;
