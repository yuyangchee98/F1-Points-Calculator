import React, { useEffect, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import type { Race } from '../../types';
import type { LockedPrediction } from '../../api/predictions';
import type { MemberRaceGrid } from '../../api/leagues';
import type { RootState } from '../../store';
import { useAppDispatch } from '../../store';
import { selectDriver } from '../../store/slices/uiSlice';
import {
  getDriverDisplayName,
  selectDriversByIdMap,
  selectTeamsByIdMap,
} from '../../store/selectors/dataSelectors';
import { useGridContext } from '../../contexts/GridContext';
import { useDriverDrag, useDriverDrop } from '../../hooks/useDriverDragDrop';
import TeamColorStripe from '../../components/common/TeamColorStripe';
import RaceFlag from '../../components/compete/RaceFlag';
import { CURRENT_SEASON, getGridPositions } from '../../utils/constants';
import { lockDeadline } from '../../utils/lockDeadline';
import {
  compactCountdown,
  formatScoredSlot,
  maxCompetePositions,
  shortRaceColumnName,
  shortRaceDate,
} from './competeHelpers';

interface CompeteRaceGridProps {
  races: Race[];
  openRaceIds: Set<string>;
  isViewingSelf: boolean;
  isMobile: boolean;
  lockedByRace: Record<string, LockedPrediction>;
  justLockedRaceIds: Set<string>;
  pulseOpenColumns?: boolean;
  friendRaces: Record<string, MemberRaceGrid> | null;
  friendName?: string;
  calculatorAvailableByRace: Record<string, boolean>;
  onCopyFromCalculator: (raceId: string) => void;
  onAnnounce?: (msg: string) => void;
  onEmptySlotHoverChange?: (hovering: boolean) => void;
  onEmptySlotNudge?: () => void;
}

const GRID_POSITIONS = Array.from(
  { length: getGridPositions(CURRENT_SEASON) },
  (_, i) => i + 1
);

const LockIcon: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2.2}
      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
    />
  </svg>
);

const OpenDropSlot: React.FC<{
  race: Race;
  position: number;
  maxPos: number;
  scoringCutoff: number;
  driverId: string | null;
  isMobile: boolean;
  isFirstEmpty: boolean;
  isColumnEmpty: boolean;
  isJustLocked: boolean;
  showCopyLink: boolean;
  onCopyFromCalculator: () => void;
  onAnnounce?: (msg: string) => void;
  onEmptySlotHoverChange?: (hovering: boolean) => void;
  onEmptySlotNudge?: () => void;
}> = ({
  race,
  position,
  maxPos,
  scoringCutoff,
  driverId,
  isMobile,
  isFirstEmpty,
  isColumnEmpty,
  isJustLocked,
  showCopyLink,
  onCopyFromCalculator,
  onAnnounce,
  onEmptySlotHoverChange,
  onEmptySlotNudge,
}) => {
  const dispatch = useAppDispatch();
  const { placeDriver, clearPosition } = useGridContext();
  const selectedDriverId = useSelector((state: RootState) => state.ui.selectedDriver);
  const driverById = useSelector(selectDriversByIdMap);
  const teamById = useSelector(selectTeamsByIdMap);

  const { drop, isOver } = useDriverDrop({ raceId: race.id, position });
  const { drag, isDragging } = useDriverDrag(driverId || '', race.id, position);

  const driver = driverId ? driverById[driverId] : null;
  const team = driver ? teamById[driver.team] : undefined;

  const setRef = (node: HTMLDivElement | null) => {
    drop(node);
    if (driverId) drag(node);
  };

  const handleClick = () => {
    if (selectedDriverId) {
      const picked = driverById[selectedDriverId];
      placeDriver({ raceId: race.id, position, driverId: selectedDriverId });
      dispatch(selectDriver(null));
      if (picked && onAnnounce) {
        onAnnounce(`Placed ${getDriverDisplayName(picked)} in P${position} for ${shortRaceColumnName(race)}.`);
      }
      return;
    }
    if (!driverId) {
      onEmptySlotNudge?.();
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!driverId) return;
    const prevName = driver ? getDriverDisplayName(driver) : driverId;
    clearPosition({ raceId: race.id, position, force: true });
    onAnnounce?.(`Removed ${prevName} from P${position}.`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const nextPos = e.key === 'ArrowDown' ? position + 1 : position - 1;
      if (nextPos >= 1 && nextPos <= maxPos) {
        e.preventDefault();
        const nextEl = document.querySelector<HTMLElement>(
          `[data-compete-slot="${race.id}::${nextPos}"]`
        );
        nextEl?.focus();
      }
      return;
    }
    if ((e.key === 'Backspace' || e.key === 'Delete') && driverId) {
      e.preventDefault();
      clearPosition({ raceId: race.id, position, force: true });
      onAnnounce?.(`Removed driver from P${position}.`);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  };

  const isLandingPad = !!selectedDriverId && !driver;
  const isBonusZone = position > scoringCutoff;
  const isCutoffRow = position === scoringCutoff;

  return (
    <div
      ref={setRef}
      data-compete-slot={`${race.id}::${position}`}
      onClick={handleClick}
      onMouseEnter={() => {
        if (!driverId && !selectedDriverId) onEmptySlotHoverChange?.(true);
      }}
      onMouseLeave={() => {
        if (!driverId) onEmptySlotHoverChange?.(false);
      }}
      role="button"
      tabIndex={0}
      aria-label={
        driver
          ? `P${position} ${shortRaceColumnName(race)}: ${getDriverDisplayName(driver)}`
          : selectedDriverId
            ? `Place selected driver in P${position} for ${shortRaceColumnName(race)}`
            : `Empty P${position} slot for ${shortRaceColumnName(race)}`
      }
      onKeyDown={handleKeyDown}
      title={
        driver
          ? `${getDriverDisplayName(driver)} — drag to swap or click × to remove`
          : selectedDriverId
            ? `Place selected driver in P${position}`
            : isBonusZone
              ? `Optional bonus slot (P${position}): +1 pt for exact hit`
              : `Drop or click a driver for P${position}`
      }
      className={`group relative h-12 rounded-md border flex items-center justify-between gap-1 px-2 pl-2.5 overflow-hidden select-none transition-all ${
        isCutoffRow ? 'border-b-2 border-b-carbon-400' : ''
      } ${
        isOver
          ? 'border-interactive bg-blue-50 ring-1 ring-interactive'
          : driver
            ? `bg-surface border hover:border-interactive cursor-grab ${
                isJustLocked ? 'compete-lock-flash' : ''
              }`
            : isLandingPad
              ? `border-dashed border-interactive bg-blue-50/90 cursor-pointer ${
                  isFirstEmpty ? 'compete-slot-pad-next border-[1.5px]' : ''
                }`
              : isBonusZone
                ? 'bg-surface-sunken/60 border-dashed border-carbon-200 hover:border-interactive hover:bg-blue-50/40 cursor-pointer'
                : 'bg-surface-sunken border-dashed border-strong hover:border-interactive hover:bg-blue-50/40 cursor-pointer'
      } ${isDragging ? 'opacity-40' : ''}`}
    >
      {driver && <TeamColorStripe team={team} widthPx={4} />}
      {driver ? (
        <>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-ink truncate leading-tight">
              {getDriverDisplayName(driver)}
            </div>
            <div className="text-[10.5px] text-ink-muted truncate leading-tight">
              {team?.name || driver.team}
            </div>
          </div>
          <button
            type="button"
            onClick={handleClear}
            aria-label={`Remove ${getDriverDisplayName(driver)} from P${position}`}
            title="Remove"
            className={`w-6 h-6 rounded flex items-center justify-center text-sm leading-none text-carbon-400 hover:bg-brand-subtle hover:text-brand-strong shrink-0 transition-opacity ${
              isMobile
                ? 'opacity-85'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
          >
            ×
          </button>
        </>
      ) : isLandingPad ? (
        <span className="w-full text-center text-[11px] font-semibold text-interactive truncate">
          {isFirstEmpty ? `Tap for P${position}` : `P${position}`}
        </span>
      ) : showCopyLink ? (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onCopyFromCalculator();
          }}
          className="w-full h-full text-[11px] font-semibold text-interactive hover:underline inline-flex items-center justify-center gap-1"
        >
          <span>Copy from Calculator</span>
        </button>
      ) : isColumnEmpty && position === 1 ? (
        <span className="w-full text-center text-[10.5px] font-semibold text-ink-muted leading-tight">
          {isMobile ? '↑ Tap driver, then P1' : '↑ Drag or click driver'}
        </span>
      ) : position === scoringCutoff + 1 ? (
        <span className="w-full text-center text-[10px] font-medium text-carbon-400 leading-tight">
          Optional · +1 exact
        </span>
      ) : null}
    </div>
  );
};

const CompeteRaceGrid: React.FC<CompeteRaceGridProps> = ({
  races,
  openRaceIds,
  isViewingSelf,
  isMobile,
  lockedByRace,
  justLockedRaceIds,
  pulseOpenColumns = false,
  friendRaces,
  friendName,
  calculatorAvailableByRace,
  onCopyFromCalculator,
  onAnnounce,
  onEmptySlotHoverChange,
  onEmptySlotNudge,
}) => {
  const { positions } = useGridContext();
  const driverById = useSelector(selectDriversByIdMap);
  const teamById = useSelector(selectTeamsByIdMap);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasAutoScrolledRef = useRef(false);

  const orderedRaces = useMemo(
    () => [...races].sort((a, b) => a.order - b.order),
    [races]
  );

  // Map competeGrid picks by `${raceId}::${position}` for O(1) lookup
  const draftByCell = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of positions) {
      if (p.driverId) map.set(`${p.raceId}::${p.position}`, p.driverId);
    }
    return map;
  }, [positions]);

  // Auto-scroll once so the active open weekend sits right in view alongside the most recent scored column
  useEffect(() => {
    if (hasAutoScrolledRef.current || !scrollRef.current || orderedRaces.length === 0) return;
    const firstOpenIdx = orderedRaces.findIndex(r => openRaceIds.has(r.id));
    if (firstOpenIdx > 1) {
      const targetCol = Math.max(0, firstOpenIdx - 2);
      scrollRef.current.scrollLeft = targetCol * 152;
    }
    hasAutoScrolledRef.current = true;
  }, [orderedRaces, openRaceIds]);

  const nowMs = Date.now();

  return (
    <div className="relative flex-1 min-h-0 flex">
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 bg-surface border rounded-lg shadow-xs overflow-auto p-2 pr-6"
      >
        <div className="flex gap-1.5 items-start w-max">
          {/* Sticky Position Column (exact PositionColumn.tsx visual grammar) */}
          <div className="sticky left-0 z-10 w-[56px] shrink-0 grid gap-1.5 bg-surface pr-1">
            <div className="h-14 rounded-md bg-carbon-900 text-white flex flex-col items-center justify-center text-[10px] font-display font-bold uppercase tracking-wider leading-tight">
              <span>Grid</span>
              <span className="opacity-75">Pos</span>
            </div>
            {GRID_POSITIONS.map(pos => (
              <div
                key={pos}
                className={`h-12 rounded-md border flex items-center justify-center font-display font-bold text-sm tnum ${
                  pos <= 3
                    ? 'bg-carbon-800 border-carbon-800 text-white'
                    : pos <= 10
                      ? 'bg-surface-sunken border text-carbon-700'
                      : 'bg-surface-sunken/60 border-carbon-200 text-carbon-400'
                } ${pos === 10 ? 'border-b-2 border-b-carbon-400' : ''}`}
              >
                {pos}
              </div>
            ))}
          </div>

          {/* Chronological Race Columns */}
          {orderedRaces.map(race => {
            const isOpen = openRaceIds.has(race.id);
            const scoringCutoff = maxCompetePositions(race);
            const maxPos = GRID_POSITIONS.length;
            const selfLock = lockedByRace[race.id];
            const friendEntry = friendRaces?.[race.id];
            const isScored = race.completed;
            const isFuture = !isScored && !isOpen;

            // Active Open Weekend Column — Spotlighted to separate Compete from Calculator
            if (isOpen) {
              const isLockedForSelf = !!selfLock;
              const isJustLocked = justLockedRaceIds.has(race.id);
              const firstEmptyPos =
                GRID_POSITIONS.find(p => p <= maxPos && !draftByCell.get(`${race.id}::${p}`)) ?? -1;
              const isColumnEmpty = !GRID_POSITIONS.some(
                p => p <= maxPos && !!draftByCell.get(`${race.id}::${p}`)
              );
              const countdown = compactCountdown(lockDeadline(race.date), nowMs);

              return (
                <div
                  key={race.id}
                  className={`w-[172px] shrink-0 grid gap-1.5 rounded-lg p-1 -my-1 border transition-shadow ${
                    pulseOpenColumns
                      ? 'ring-2 ring-brand bg-brand/[0.06] border-brand'
                      : !isViewingSelf
                        ? 'bg-blue-50/40 border-blue-200/80'
                        : isLockedForSelf
                          ? 'bg-[#f2fbf6]/60 border-[#9cdbb8]'
                          : 'bg-brand/[0.035] border-brand/30 shadow-[0_2px_10px_rgba(225,6,0,0.06)]'
                  }`}
                >
                  <div
                    className={`h-14 rounded-md border px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center ${
                      !isViewingSelf
                        ? 'bg-blue-50 border-blue-300 border-t-[3px] border-t-interactive'
                        : isLockedForSelf
                          ? 'bg-[#e8f6ee] border-[#9cdbb8] border-t-[3px] border-t-success'
                          : 'bg-surface border-brand/60 border-t-[3px] border-t-brand shadow-xs'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 max-w-full">
                      <RaceFlag race={race} size="sm" />
                      <span className="font-display font-bold text-xs text-ink truncate">
                        {shortRaceColumnName(race)}
                      </span>
                      {race.isSprint && (
                        <span className="px-1 py-0.5 rounded-[3px] bg-carbon-800 text-white text-[9px] font-display font-extrabold uppercase tracking-wider shrink-0">
                          Sprint
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[10.5px] font-semibold tnum inline-flex items-center gap-1 ${
                        !isViewingSelf
                          ? 'text-interactive'
                          : isLockedForSelf
                            ? 'text-success'
                            : 'text-brand-strong'
                      }`}
                    >
                      {!isViewingSelf ? (
                        <span>
                          {friendEntry?.locked
                            ? `${friendName ? `${friendName.split(' ')[0]} · ` : ''}Locked ✓`
                            : 'Not locked'}
                        </span>
                      ) : isLockedForSelf ? (
                        <>
                          <LockIcon className="w-2.5 h-2.5 shrink-0" />
                          <span>Locked ✓ · {countdown}</span>
                        </>
                      ) : (
                        <>
                          <i className="compete-live-dot" aria-hidden="true" />
                          <span>OPEN · {countdown}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Friend viewing an open race: show their locked picks read-only right away */}
                  {!isViewingSelf ? (
                    friendEntry?.positions && friendEntry.positions.length > 0 ? (
                      (() => {
                        const friendPosMap = new Map(
                          friendEntry.positions.map(p => [p.position, p.driverId])
                        );
                        return GRID_POSITIONS.map(pos => {
                          const isCutoffRow = pos === scoringCutoff;
                          const fDriverId = friendPosMap.get(pos);
                          const fDriver = fDriverId ? driverById[fDriverId] : null;
                          const fTeam = fDriver ? teamById[fDriver.team] : undefined;
                          if (!fDriver) {
                            return (
                              <div
                                key={pos}
                                className={`h-12 rounded-md border border-dashed border-carbon-200 bg-surface-sunken/60 flex items-center justify-center text-[11px] text-carbon-400 ${
                                  pos > scoringCutoff ? 'opacity-50' : ''
                                } ${isCutoffRow ? 'border-b-2 border-b-carbon-400' : ''}`}
                              >
                                —
                              </div>
                            );
                          }
                          return (
                            <div
                              key={pos}
                              className={`relative h-12 rounded-md border bg-surface flex items-center gap-1 px-2 pl-2.5 overflow-hidden select-none ${
                                isCutoffRow ? 'border-b-2 border-b-carbon-400' : ''
                              }`}
                            >
                              <TeamColorStripe team={fTeam} widthPx={4} />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-ink truncate leading-tight">
                                  {getDriverDisplayName(fDriver)}
                                </div>
                                <div className="text-[10.5px] text-ink-muted truncate leading-tight">
                                  {fTeam?.name || fDriver.team}
                                </div>
                              </div>
                            </div>
                          );
                        });
                      })()
                    ) : (
                      <div
                        className="rounded-md border border-dashed border-carbon-300 bg-surface/80 flex flex-col items-center justify-center text-center px-3 gap-1.5"
                        style={{ height: `${10 * 48 + 9 * 6}px` }}
                      >
                        <div className="text-xs font-display font-bold text-ink">
                          No pick locked yet
                        </div>
                        <div className="text-[11px] text-ink-muted leading-snug">
                          Open until {shortRaceDate(race.date)}
                        </div>
                      </div>
                    )
                  ) : (
                    GRID_POSITIONS.map(pos => {
                      const driverId = draftByCell.get(`${race.id}::${pos}`) ?? null;
                      const showCopy =
                        isColumnEmpty && pos === 1 && !!calculatorAvailableByRace[race.id];
                      return (
                        <OpenDropSlot
                          key={pos}
                          race={race}
                          position={pos}
                          maxPos={maxPos}
                          scoringCutoff={scoringCutoff}
                          driverId={driverId}
                          isMobile={isMobile}
                          isFirstEmpty={pos === firstEmptyPos}
                          isColumnEmpty={isColumnEmpty}
                          isJustLocked={isJustLocked}
                          showCopyLink={showCopy}
                          onCopyFromCalculator={() => onCopyFromCalculator(race.id)}
                          onAnnounce={onAnnounce}
                          onEmptySlotHoverChange={onEmptySlotHoverChange}
                          onEmptySlotNudge={onEmptySlotNudge}
                        />
                      );
                    })
                  )}
                </div>
              );
            }

            // Completed / Scored Column (self or friend) — Colorblind-safe badges
            if (isScored) {
              const breakdown = isViewingSelf
                ? selfLock?.breakdown
                : friendEntry?.breakdown;
              const totalPts = isViewingSelf
                ? selfLock?.points
                : friendEntry?.points;
              const byPos = new Map((breakdown ?? []).map(b => [b.position, b]));

              return (
                <div key={race.id} className="w-[156px] shrink-0 grid gap-1.5">
                  <div
                    className={`h-14 rounded-md border px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center ${
                      race.isSprint ? 'bg-carbon-100' : 'bg-surface-sunken'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 max-w-full">
                      <RaceFlag race={race} size="sm" />
                      <span className="font-display font-bold text-xs text-ink truncate">
                        {shortRaceColumnName(race)}
                      </span>
                      {race.isSprint && (
                        <span className="px-1 py-0.5 rounded-[3px] bg-carbon-700 text-white text-[9px] font-display font-extrabold uppercase tracking-wider shrink-0">
                          Sprint
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[10.5px] font-semibold tnum ${
                        totalPts !== undefined ? 'text-success' : 'text-ink-muted'
                      }`}
                    >
                      {totalPts !== undefined ? `+${totalPts} pts` : 'No pick'}
                    </div>
                  </div>

                  {GRID_POSITIONS.map(pos => {
                    const item = byPos.get(pos);
                    const isCutoffRow = pos === scoringCutoff;
                    if (!item) {
                      return (
                        <div
                          key={pos}
                          className={`h-12 rounded-md border border-dashed border-carbon-200 bg-surface-sunken/60 flex items-center justify-center text-[11px] text-carbon-400 ${
                            pos > scoringCutoff ? 'opacity-50' : ''
                          } ${isCutoffRow ? 'border-b-2 border-b-carbon-400' : ''}`}
                        >
                          —
                        </div>
                      );
                    }
                    const driver = driverById[item.predictedDriverId];
                    const team = driver ? teamById[driver.team] : undefined;
                    const formatted = formatScoredSlot(item, race.isSprint);
                    const slotTone =
                      formatted.tone === 'hit'
                        ? 'bg-[#f2fbf6] border-[#9cdbb8]'
                        : formatted.tone === 'near'
                          ? 'bg-[#fffbf2] border-[#f0cf89]'
                          : 'bg-surface border opacity-75';
                    const subTone =
                      formatted.tone === 'hit'
                        ? 'text-[#0b6e3d] font-semibold'
                        : formatted.tone === 'near'
                          ? 'text-[#92400e] font-semibold'
                          : 'text-ink-muted';
                    const badgeTone =
                      formatted.tone === 'hit'
                        ? 'bg-[#e8f6ee] text-[#0e8a4d]'
                        : formatted.tone === 'near'
                          ? 'bg-[#fef6e4] text-[#b45309]'
                          : 'bg-carbon-100 text-ink-muted';
                    const badgePrefix =
                      formatted.tone === 'hit'
                        ? '✓ '
                        : formatted.tone === 'near'
                          ? '±1 '
                          : '— ';

                    return (
                      <div
                        key={pos}
                        className={`relative h-12 rounded-md border flex items-center justify-between gap-1 px-1.5 pl-2.5 overflow-hidden ${slotTone} ${
                          isCutoffRow ? 'border-b-2 border-b-carbon-400' : ''
                        }`}
                      >
                        <TeamColorStripe team={team} widthPx={4} />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-ink truncate leading-tight">
                            {driver ? getDriverDisplayName(driver) : item.predictedDriverId}
                          </div>
                          <div className={`text-[10px] truncate leading-tight ${subTone}`}>
                            {formatted.subtitle}
                          </div>
                        </div>
                        <span
                          className={`px-1 py-0.5 rounded text-[10px] font-display font-extrabold tnum shrink-0 ${badgeTone}`}
                        >
                          {badgePrefix}
                          {formatted.pointsLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            }

            // Future Upcoming Column — clearly locked with diagonal hatch & padlock (never looks broken)
            return (
              <div
                key={race.id}
                className={`w-[138px] shrink-0 grid gap-1.5 ${isFuture ? 'opacity-80' : ''}`}
                title={`${shortRaceColumnName(race)} opens after the current weekend`}
              >
                <div className="h-14 rounded-md border bg-carbon-100/90 px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center">
                  <div className="flex items-center justify-center gap-1 max-w-full">
                    <RaceFlag race={race} size="sm" />
                    <span className="font-display font-bold text-xs text-carbon-600 truncate">
                      {shortRaceColumnName(race)}
                    </span>
                    {race.isSprint && (
                      <span className="px-1 py-0.5 rounded-[3px] bg-carbon-600 text-white text-[9px] font-display font-extrabold uppercase tracking-wider shrink-0">
                        Sprint
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-medium text-ink-muted inline-flex items-center gap-1">
                    <LockIcon className="w-2.5 h-2.5 shrink-0" />
                    <span>{shortRaceDate(race.date)}</span>
                  </div>
                </div>

                {GRID_POSITIONS.map(pos => (
                  <div
                    key={pos}
                    className={`h-12 rounded-md border flex items-center justify-center text-carbon-400 ${
                      pos > scoringCutoff
                        ? 'border-carbon-200 compete-future-slot opacity-55'
                        : 'border-carbon-200 compete-future-slot'
                    } ${pos === scoringCutoff ? 'border-b-2 border-b-carbon-400' : ''}`}
                  >
                    {pos === 1 && <LockIcon className="w-3.5 h-3.5 text-carbon-400" />}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle right-edge scroll fade so mobile & narrow screens see more races continue to the right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-px right-px bottom-px w-7 rounded-r-lg bg-gradient-to-l from-white/95 to-transparent"
      />
    </div>
  );
};

export default CompeteRaceGrid;
