import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import type { Race } from '../../types';
import type { RootState } from '../../store';
import { selectDriversByIdMap, selectTeamsByIdMap, getDriverLastName, getDriverDisplayName } from '../../store/selectors/dataSelectors';
import DriverCard from '../drivers/DriverCard';
import { selectDriver, copyDriver } from '../../store/slices/uiSlice';
import { useConsensus, getTopConsensusDriver } from '../../hooks/useConsensus';
import ConsensusSplit, { consensusTitle } from './ConsensusSplit';
import { driverCode } from '../../utils/titleRace';
import { useGridContext } from '../../contexts/GridContext';
import { selectDriverStandings } from '../../store/selectors/resultsSelectors';
import { useAppDispatch } from '../../store';
import { useDriverDrop } from '../../hooks/useDriverDragDrop';
import { useContextMenu, useLongPress } from '../../hooks/useContextMenu';
import ContextMenu from '../common/ContextMenu';
import type { ContextMenuItem } from '../../types/contextMenu';
import { toastService } from '../common/ToastContainer';
import { getActiveSeason } from '../../utils/constants';
import { hasFastestLapPoint } from '../../data/seasonRules';

interface RaceColumnProps {
  race: Race;
  position: number;
  maxPosition?: number;
  style?: React.CSSProperties;
  isNonScoring?: boolean;
  isPointsCutoff?: boolean;
  isFirstEmptyInRace?: boolean;
  showEmptyP1Hint?: boolean;
  isMobile?: boolean;
  onEmptySlotHoverChange?: (hovering: boolean) => void;
  onEmptySlotNudge?: () => void;
  onAnnounce?: (msg: string) => void;
}

const RaceColumn: React.FC<RaceColumnProps> = ({
  race,
  position,
  maxPosition = 22,
  style,
  isNonScoring = false,
  isPointsCutoff = false,
  isFirstEmptyInRace = false,
  showEmptyP1Hint = false,
  isMobile = false,
  onEmptySlotHoverChange,
  onEmptySlotNudge,
  onAnnounce,
}) => {
  const dispatch = useAppDispatch();
  const {
    positions,
    sliceName,
    placeDriver,
    clearPosition,
    fillRestOfSeason,
    resetGrid,
    clearEverything,
    setFastestLap,
  } = useGridContext();

  const driverId = (() => {
    const pos = positions.find(p => p.raceId === race.id && p.position === position);
    return pos ? pos.driverId : null;
  })();

  const selectedDriverId = useSelector((state: RootState) => state.ui.selectedDriver);
  const copiedDriverId = useSelector((state: RootState) => state.ui.copiedDriver);
  const showConsensus = useSelector((state: RootState) => state.ui.showConsensus) && sliceName !== 'competeGrid';
  const driverById = useSelector(selectDriversByIdMap);
  const teamById = useSelector(selectTeamsByIdMap);
  const driverStandings = useSelector(selectDriverStandings);
  const races = useSelector((state: RootState) => state.seasonData.races);

  // Consensus data for hints
  const { data: consensusData } = useConsensus(race.id, showConsensus && !driverId);
  const topConsensus = getTopConsensusDriver(consensusData, position);

  const [isHighlighted, setIsHighlighted] = useState(false);
  const [prevDriverId, setPrevDriverId] = useState<string | null>(null);

  const contextMenu = useContextMenu();

  const { drop, isOver, canDrop } = useDriverDrop({
    raceId: race.id,
    position,
  });

  useEffect(() => {
    if (driverId && driverId !== prevDriverId) {
      setIsHighlighted(true);
      const timer = setTimeout(() => setIsHighlighted(false), 800);
      return () => clearTimeout(timer);
    }
    setPrevDriverId(driverId);
  }, [driverId, prevDriverId]);

  const gridPosition = positions.find(p =>
    p.raceId === race.id && p.position === position
  );
  const isOfficialResult = gridPosition?.isOfficialResult || false;

  const driver = driverId ? driverById[driverId] : null;

  const buildContextMenuItems = (): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [];

    if (driverId && driver) {
      items.push({
        id: 'copy',
        label: 'Copy Driver',
        icon: '📋',
        onClick: () => {
          dispatch(copyDriver(driverId));
          toastService.addToast(`Copied ${getDriverDisplayName(driver)}`, 'info');
        },
      });

      if (hasFastestLapPoint(getActiveSeason())) {
        const hasFastestLap = gridPosition?.hasFastestLap || false;
        if (!hasFastestLap) {
          items.push({
            id: 'fastest-lap',
            label: 'Set Fastest Lap',
            icon: '⚡',
            onClick: () => {
              setFastestLap({
                raceId: race.id,
                driverId: driverId
              });
              toastService.addToast(
                `Set fastest lap for ${getDriverDisplayName(driver)}`,
                'info'
              );
            },
          });
        }
      }

      if (!isOfficialResult) {
        items.push({
          id: 'remove',
          label: 'Remove Driver',
          icon: '✕',
          onClick: () => {
            clearPosition({ raceId: race.id, position });
            toastService.addToast(`Removed ${getDriverDisplayName(driver)} from P${position}`, 'info');
          },
        });

        items.push({
          id: 'fill-rest',
          label: 'Repeat for Remaining Races',
          icon: '📅',
          onClick: () => {
            const raceIds = races.map(r => r.id);
            fillRestOfSeason({
              driverId,
              position,
              startRaceId: race.id,
              raceIds,
            });

            const remainingCount = raceIds.slice(raceIds.indexOf(race.id)).length;
            toastService.addToast(
              `Filled ${getDriverDisplayName(driver)} at P${position} for ${remainingCount} remaining races`,
              'success'
            );
          },
        });
      }
    } else if (!driverId && !isOfficialResult) {
      if (copiedDriverId) {
        const copiedDriver = driverById[copiedDriverId];
        if (copiedDriver) {
          items.push({
            id: 'paste',
            label: 'Paste Driver',
            icon: '📋',
            onClick: () => {
              placeDriver({
                raceId: race.id,
                position,
                driverId: copiedDriverId,
              });
              toastService.addToast(`Pasted ${getDriverDisplayName(copiedDriver)} at P${position}`, 'success');
            },
          });
        }
      }

      const driverSubmenu: ContextMenuItem[] = [];
      const groupBoundaries = [5, 10, 15];

      driverStandings.forEach((standing, index) => {
        if (groupBoundaries.includes(index)) {
          driverSubmenu.push({
            id: `divider-${index}`,
            label: '',
            divider: true,
          });
        }

        const standingDriver = driverById[standing.driverId];
        const team = standingDriver ? teamById[standingDriver.team] : null;
        driverSubmenu.push({
          id: `place-p${standing.position}`,
          label: getDriverDisplayName(standingDriver),
          groupLabel: `P${standing.position} · ${standing.points} pts`,
          icon: team?.color,
          onClick: () => {
            placeDriver({
              raceId: race.id,
              position,
              driverId: standing.driverId,
            });
            toastService.addToast(
              `Placed ${getDriverDisplayName(standingDriver)} at P${position}`,
              'success'
            );
          },
        });
      });

      items.push({
        id: 'place-driver',
        label: 'Place Driver',
        icon: '🏁',
        submenu: driverSubmenu,
        searchable: true,
      });
    }

    if (items.length > 0) {
      items.push({
        id: 'divider-clear',
        label: '',
        divider: true,
        onClick: () => {},
      });

      items.push({
        id: 'clear-all',
        label: 'Clear All...',
        icon: '🗑️',
        submenu: [
          {
            id: 'clear-predictions',
            label: 'Clear Predictions Only',
            onClick: () => {
              resetGrid();
              toastService.addToast('Cleared all predictions', 'info');
            },
          },
          {
            id: 'clear-everything',
            label: 'Clear Everything (Including Official Results)',
            onClick: () => {
              clearEverything();
              toastService.addToast('Cleared everything', 'warning');
            },
          },
        ],
      });
    }

    return items;
  };

  const handleContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();

    const items = buildContextMenuItems();
    if (items.length > 0) {
      contextMenu.open(event, items);
    }
  };

  const longPressHandlers = useLongPress((event: React.TouchEvent) => {
    const items = buildContextMenuItems();
    if (items.length > 0) {
      contextMenu.open(event, items);
    }
  });

  const handleSlotClick = () => {
    if (selectedDriverId) {
      const picked = driverById[selectedDriverId];
      placeDriver({
        raceId: race.id,
        position,
        driverId: selectedDriverId
      });
      dispatch(selectDriver(null));
      if (picked && onAnnounce) {
        onAnnounce(`Placed ${getDriverDisplayName(picked)} in P${position}.`);
      }
      return;
    }
    if (!driverId && !isOfficialResult) {
      onEmptySlotNudge?.();
    }
  };

  const handleQuickClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!driverId || isOfficialResult) return;
    const prevName = driver ? getDriverDisplayName(driver) : driverId;
    clearPosition({ raceId: race.id, position });
    onAnnounce?.(`Removed ${prevName} from P${position}.`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const nextPos = e.key === 'ArrowDown' ? position + 1 : position - 1;
      if (nextPos >= 1 && nextPos <= maxPosition) {
        e.preventDefault();
        const nextEl = document.querySelector<HTMLElement>(
          `[data-race-id="${race.id}"][data-position="${nextPos}"]`
        );
        nextEl?.focus();
      }
      return;
    }
    if ((e.key === 'Backspace' || e.key === 'Delete') && driverId && !isOfficialResult) {
      e.preventDefault();
      clearPosition({ raceId: race.id, position });
      onAnnounce?.(`Removed driver from P${position}.`);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleSlotClick();
    }
  };

  const isLandingPad = !!selectedDriverId && !driver && !isOfficialResult;

  const slotClasses = [
    'group race-slot',
    race.isSprint ? 'sprint' : '',
    isNonScoring && !driver ? 'non-scoring-slot' : '',
    isPointsCutoff ? 'points-cutoff-slot' : '',
    selectedDriverId ? 'highlight-slot' : '',
    isLandingPad ? '!border-dashed !border-interactive !bg-blue-50/90' : '',
    isLandingPad && isFirstEmptyInRace ? 'compete-slot-pad-next' : '',
    isOfficialResult ? 'official-result-styling' : '',
    race.completed ? 'completed-race' : '',
    isHighlighted ? 'animate-slot-highlight' : '',
    isOver ? 'drag-over' : '',
    canDrop ? 'can-drop' : '',
    selectedDriverId || (!driver && !isOfficialResult) ? 'cursor-pointer' : '',
  ].filter(Boolean).join(' ');

  const hasFastestLap = gridPosition?.hasFastestLap || false;
  const shouldShowFastestLapBorder = hasFastestLap && hasFastestLapPoint(getActiveSeason());

  return (
    <>
      <div
        className={slotClasses}
        data-testid="race-slot"
        data-race-id={race.id}
        data-position={position}
        onClick={handleSlotClick}
        onKeyDown={handleKeyDown}
        onMouseEnter={() => {
          if (!driverId && !isOfficialResult && !selectedDriverId) {
            onEmptySlotHoverChange?.(true);
          }
        }}
        onMouseLeave={() => {
          if (!driverId && !isOfficialResult) {
            onEmptySlotHoverChange?.(false);
          }
        }}
        onContextMenu={handleContextMenu}
        {...longPressHandlers}
        ref={drop}
        role="button"
        aria-label={driver ? `Position ${position}: ${getDriverLastName(driver.id)}` : `Empty position ${position}`}
        title={!driver && showConsensus && consensusData ? consensusTitle(consensusData, position) : undefined}
        tabIndex={0}
        style={{
          ...style,
          ...(shouldShowFastestLapBorder ? { border: '3px solid #7D428E' } : {})
        }}
      >
        {driver ? (
          <div className="relative animate-placement grid-card-wrapper">
            <DriverCard
              driver={driver}
              isOfficialResult={isOfficialResult}
              raceId={race.id}
              position={position}
              hideCode={true}
              overrideTeamId={gridPosition?.teamId}
            />
            {!isOfficialResult && (
              <button
                type="button"
                onClick={handleQuickClear}
                aria-label={`Remove ${getDriverDisplayName(driver)} from P${position}`}
                title="Remove driver"
                className={`absolute top-1 right-1 z-10 w-5 h-5 rounded bg-surface/90 border border-carbon-200 flex items-center justify-center text-xs leading-none text-carbon-500 hover:bg-brand-subtle hover:text-brand-strong hover:border-brand/30 transition-opacity ${
                  isMobile
                    ? 'opacity-85'
                    : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                }`}
              >
                ×
              </button>
            )}
          </div>
        ) : isLandingPad ? (
          <span className="w-full text-center text-[10.5px] font-semibold text-interactive px-1 truncate">
            {isFirstEmptyInRace ? `Tap for P${position}` : `P${position}`}
          </span>
        ) : showConsensus && topConsensus && driverById[topConsensus.driverId] ? (
          <div className="consensus-hint flex-col gap-1 w-full px-1.5">
            <span className="text-xs font-display font-bold tracking-wide">
              {driverCode(driverById[topConsensus.driverId], topConsensus.driverId)}
            </span>
            <ConsensusSplit entries={consensusData?.positions?.[position] ?? []} />
          </div>
        ) : showEmptyP1Hint && position === 1 ? (
          <span className="w-full text-center text-[10px] font-semibold text-ink-muted px-1 leading-tight">
            {isMobile ? '↑ Tap driver' : '↑ Drag or click'}
          </span>
        ) : null}
      </div>

      <ContextMenu
        isOpen={contextMenu.isOpen}
        position={contextMenu.position}
        items={contextMenu.items}
        onClose={contextMenu.close}
      />
    </>
  );
};

export default React.memo(RaceColumn);
