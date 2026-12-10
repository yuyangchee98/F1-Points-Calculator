import React, { useState, useRef, useEffect } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../../store';
import { CURRENT_SEASON, getGridPositions, isPaidSeason } from '../../utils/constants';
import { getSeasonRules, SEASON_RULES } from '../../data/seasonRules';
import useWindowSize from '../../hooks/useWindowSize';

// Every season with a rules entry, newest first. Adding a year to SEASON_RULES
// is what puts it in the picker.
const COMPLETED_YEARS = Object.keys(SEASON_RULES)
  .map(Number)
  .filter((y) => y < CURRENT_SEASON)
  .sort((a, b) => b - a);

// Grouped by decade so a year near the floor has a landmark, not 14 bare rows.
const DECADES: { label: string; years: number[] }[] = [];
for (const year of COMPLETED_YEARS) {
  const label = `${Math.floor(year / 10) * 10}s`;
  const last = DECADES[DECADES.length - 1];
  if (last?.label === label) last.years.push(year);
  else DECADES.push({ label, years: [year] });
}

/** Visual row/column of every tile, for arrow-key moves across decade breaks. */
const tileLayout = (cols: number): { row: number; col: number }[] => {
  const layout: { row: number; col: number }[] = [];
  let rowBase = 0;
  for (const decade of DECADES) {
    decade.years.forEach((_, i) => layout.push({ row: rowBase + Math.floor(i / cols), col: i % cols }));
    rowBase += Math.ceil(decade.years.length / cols);
  }
  return layout;
};

/** Index of the tile in `row` nearest to `col`, or -1 if the row doesn't exist. */
const tileInRow = (layout: { row: number; col: number }[], row: number, col: number): number => {
  let best = -1;
  layout.forEach((t, i) => {
    if (t.row === row && t.col <= col) best = i;
  });
  return best;
};

// Seasons after the live one (next year, once it has rules and a calendar),
// newest first. Shown above the current-season card.
const UPCOMING_YEARS = Object.keys(SEASON_RULES)
  .map(Number)
  .filter((y) => y > CURRENT_SEASON)
  .sort((a, b) => b - a);

const getSeasonUrl = (year: number): string =>
  year === CURRENT_SEASON ? '/' : `/${year}`;

function formatStatusStrip(year: number): string {
  const rules = getSeasonRules(year);
  const cars = getGridPositions(year);
  const parts: string[] = [String(year)];
  if (rules.sprintFormat !== 'none') parts.push('SPRINT');
  if (rules.fastestLap) parts.push('FL');
  parts.push(`${cars} CARS`);
  return parts.join(' · ');
}

interface Props {
  activeSeason: number;
}

const SeasonSelector: React.FC<Props> = ({ activeSeason }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedYear, setFocusedYear] = useState<number>(activeSeason);

  // Mobile sheet animation lifecycle
  const [sheetMounted, setSheetMounted] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [popoverVisible, setPopoverVisible] = useState(false);

  // Drag-to-dismiss state
  const [isDragging, setIsDragging] = useState(false);
  const [dragY, setDragY] = useState(0);
  const dragStartY = useRef(0);
  const dragStartT = useRef(0);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const liveRef = useRef<HTMLAnchorElement>(null);
  const nextRef = useRef<HTMLAnchorElement>(null);
  const tilesRef = useRef<Array<HTMLAnchorElement | null>>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const { isMobile } = useWindowSize();
  const races = useSelector((s: RootState) => s.seasonData.races);
  const totalRaces = races.length;
  const completedRaces = races.filter((r) => r.completed).length;

  // Click-outside (desktop only)
  useEffect(() => {
    if (!isOpen || isMobile) return;
    const handler = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen, isMobile]);

  // Escape closes
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen]);

  // Body scroll lock on mobile
  useEffect(() => {
    if (!(isOpen && isMobile)) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen, isMobile]);

  // Open/close lifecycle: mount + visibility transitions
  useEffect(() => {
    if (isOpen) {
      if (isMobile) setSheetMounted(true);
      const raf = requestAnimationFrame(() => {
        if (isMobile) setSheetVisible(true);
        else setPopoverVisible(true);
      });
      return () => {
        cancelAnimationFrame(raf);
        setSheetVisible(false);
        setPopoverVisible(false);
      };
    }
    setSheetVisible(false);
    setPopoverVisible(false);
  }, [isOpen, isMobile]);

  // Unmount sheet after exit animation
  useEffect(() => {
    if (sheetVisible || !sheetMounted) return;
    const t = window.setTimeout(() => setSheetMounted(false), 260);
    return () => window.clearTimeout(t);
  }, [sheetVisible, sheetMounted]);

  // Focus management on open / restore on close
  useEffect(() => {
    if (!isOpen) return;
    const triggerEl = triggerRef.current;
    setFocusedYear(activeSeason);
    const raf = requestAnimationFrame(() => {
      if (activeSeason === CURRENT_SEASON) {
        liveRef.current?.focus();
      } else if (UPCOMING_YEARS.includes(activeSeason)) {
        nextRef.current?.focus();
      } else {
        const idx = COMPLETED_YEARS.indexOf(activeSeason);
        (idx >= 0 ? tilesRef.current[idx] : tilesRef.current[0])?.focus();
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      triggerEl?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const cols = isMobile ? 4 : 5;
  const total = COMPLETED_YEARS.length;
  const layout = tileLayout(cols);

  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    const currentIdx = COMPLETED_YEARS.indexOf(focusedYear);
    if (currentIdx < 0) return;
    let next = currentIdx;
    switch (e.key) {
      case 'ArrowRight':
        next = Math.min(currentIdx + 1, total - 1);
        break;
      case 'ArrowLeft':
        next = Math.max(currentIdx - 1, 0);
        break;
      case 'ArrowDown': {
        const { row, col } = layout[currentIdx];
        const below = tileInRow(layout, row + 1, col);
        if (below >= 0) next = below;
        break;
      }
      case 'ArrowUp': {
        const { row, col } = layout[currentIdx];
        if (row === 0) {
          e.preventDefault();
          liveRef.current?.focus();
          return;
        }
        next = tileInRow(layout, row - 1, col);
        break;
      }
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = total - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    const nextYear = COMPLETED_YEARS[next];
    setFocusedYear(nextYear);
    tilesRef.current[next]?.focus();
  };

  const handleLiveKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const idx = Math.max(0, COMPLETED_YEARS.indexOf(focusedYear));
      const target = idx >= 0 && idx < total ? idx : 0;
      setFocusedYear(COMPLETED_YEARS[target]);
      tilesRef.current[target]?.focus();
    }
  };

  // Sheet drag handlers
  const onSheetTouchStart = (e: React.TouchEvent) => {
    setIsDragging(true);
    dragStartY.current = e.touches[0].clientY;
    dragStartT.current = Date.now();
  };
  const onSheetTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    const dy = e.touches[0].clientY - dragStartY.current;
    setDragY(Math.max(0, dy));
  };
  const onSheetTouchEnd = () => {
    if (!isDragging) return;
    const dy = dragY;
    const dt = Date.now() - dragStartT.current;
    const velocity = dt > 0 ? dy / dt : 0;
    setIsDragging(false);
    if (dy > 80 || velocity > 0.5) {
      setIsOpen(false);
    }
    setDragY(0);
  };

  const sheetContents = (
    <SheetContents
      activeSeason={activeSeason}
      totalRaces={totalRaces}
      completedRaces={completedRaces}
      focusedYear={focusedYear}
      setFocusedYear={setFocusedYear}
      handleGridKeyDown={handleGridKeyDown}
      handleLiveKeyDown={handleLiveKeyDown}
      liveRef={liveRef}
      nextRef={nextRef}
      tilesRef={tilesRef}
      isMobile={isMobile}
    />
  );

  // Red dot while next season is open but "/" still shows this one (until
  // 1 Jan). Not shown to people already on the next season's page.
  const showNextDot = UPCOMING_YEARS.length > 0 && !UPCOMING_YEARS.includes(activeSeason);

  return (
    <div className="season-selector relative" ref={containerRef}>
      <button
        ref={triggerRef}
        onClick={() => setIsOpen((o) => !o)}
        className={`flex items-center gap-1.5 h-7 sm:h-8 px-2 sm:px-2.5 text-xs sm:text-sm bg-white border rounded-md hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 transition-colors ${
          isOpen ? 'border-gray-400 bg-gray-50' : 'border-gray-300'
        }`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`Choose season, currently ${activeSeason}${showNextDot ? `, ${UPCOMING_YEARS[0]} now open` : ''}`}
      >
        <span className="text-gray-900">{activeSeason}</span>
        {showNextDot && <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden="true" />}
        <svg
          className={`h-3 w-3 text-gray-500 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Desktop popover */}
      {isOpen && !isMobile && (
        <div
          role="dialog"
          aria-label="Choose season"
          className={`absolute z-30 left-0 top-full mt-1 w-[280px] bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden origin-top-left transition-all duration-150 ease-out motion-reduce:transition-none ${
            popoverVisible
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 -translate-y-1'
          }`}
        >
          {sheetContents}
        </div>
      )}

      {/* Mobile bottom sheet */}
      {sheetMounted && isMobile && (
        <>
          <div
            className={`fixed inset-0 z-[60] bg-black/40 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
              sheetVisible ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Choose season"
            aria-modal="true"
            className="fixed z-[70] left-0 right-0 bottom-0 max-h-[88dvh] bg-white rounded-t-2xl shadow-2xl flex flex-col overflow-hidden motion-reduce:transition-none"
            style={{
              transform: sheetVisible
                ? `translateY(${dragY}px)`
                : 'translateY(100%)',
              transition: isDragging
                ? 'none'
                : 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)',
            }}
          >
            <div
              className="py-2 touch-none cursor-grab active:cursor-grabbing"
              onTouchStart={onSheetTouchStart}
              onTouchMove={onSheetTouchMove}
              onTouchEnd={onSheetTouchEnd}
              onTouchCancel={onSheetTouchEnd}
            >
              <div
                className="mx-auto w-9 h-1 rounded-full bg-gray-300"
                aria-hidden="true"
              />
            </div>
            <div className="px-4 pb-2 flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-gray-900">
                Choose season
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="w-11 h-11 -mr-3 flex items-center justify-center text-gray-600 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded"
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            {sheetContents}
          </div>
        </>
      )}
    </div>
  );
};

interface SheetContentsProps {
  activeSeason: number;
  totalRaces: number;
  completedRaces: number;
  focusedYear: number;
  setFocusedYear: (y: number) => void;
  handleGridKeyDown: (e: React.KeyboardEvent) => void;
  handleLiveKeyDown: (e: React.KeyboardEvent) => void;
  liveRef: React.RefObject<HTMLAnchorElement>;
  nextRef: React.RefObject<HTMLAnchorElement>;
  tilesRef: React.MutableRefObject<Array<HTMLAnchorElement | null>>;
  isMobile: boolean;
}

const SheetContents: React.FC<SheetContentsProps> = ({
  activeSeason,
  totalRaces,
  completedRaces,
  focusedYear,
  setFocusedYear,
  handleGridKeyDown,
  handleLiveKeyDown,
  liveRef,
  nextRef,
  tilesRef,
  isMobile,
}) => {
  const statusText = formatStatusStrip(focusedYear);
  const isCurrentSelected = activeSeason === CURRENT_SEASON;

  return (
    <>
      {/* Next-season cards: the coming year, open before it goes live */}
      {UPCOMING_YEARS.map((year, i) => {
        const isSelected = activeSeason === year;
        return (
          <React.Fragment key={year}>
            <a
              ref={i === 0 ? nextRef : undefined}
              href={getSeasonUrl(year)}
              onMouseEnter={() => setFocusedYear(year)}
              onFocus={() => setFocusedYear(year)}
              aria-current={isSelected ? 'page' : undefined}
              className={`relative block pl-[14px] pr-3.5 py-3 hover:bg-gray-50 focus-visible:outline-none focus-visible:bg-gray-50 transition-colors ${
                isSelected ? 'bg-gray-50' : ''
              }`}
            >
              {isSelected && (
                <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-red-600" aria-hidden="true" />
              )}
              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-gray-500">
                Next
                {!isSelected && <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden="true" />}
              </span>
              <div className={`${isMobile ? 'text-[17px]' : 'text-[15px]'} font-semibold text-gray-900 mt-0.5`}>
                {year} Season
              </div>
            </a>
            <div className="h-px bg-gray-200" aria-hidden="true" />
          </React.Fragment>
        );
      })}

      {/* Current-season card */}
      <div className="relative">
        <span
          className="absolute left-0 top-0 bottom-0 w-[3px] bg-red-600"
          aria-hidden="true"
        />
        <a
          ref={liveRef}
          href={getSeasonUrl(CURRENT_SEASON)}
          onMouseEnter={() => setFocusedYear(CURRENT_SEASON)}
          onFocus={() => setFocusedYear(CURRENT_SEASON)}
          onKeyDown={handleLiveKeyDown}
          aria-current={isCurrentSelected ? 'page' : undefined}
          className={`block pl-[14px] pr-3.5 py-3 hover:bg-gray-50 focus-visible:outline-none focus-visible:bg-gray-50 transition-colors ${
            isCurrentSelected ? 'bg-gray-50' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-gray-500">
              Current
            </span>
            {isCurrentSelected && totalRaces > 0 && (
              <span className="text-xs text-gray-500">
                {completedRaces} / {totalRaces}
              </span>
            )}
          </div>
          <div
            className={`${
              isMobile ? 'text-[17px]' : 'text-[15px]'
            } font-semibold text-gray-900 mt-0.5`}
          >
            {CURRENT_SEASON} Season
          </div>
        </a>
      </div>

      <div className="h-px bg-gray-200" aria-hidden="true" />

      {/* Year grid */}
      <div className={isMobile ? 'flex-1 min-h-0 flex flex-col px-4 pt-3 pb-3' : 'px-2.5 pt-2.5 pb-2.5'}>
        <div className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-500">
          Completed
        </div>
        <div
          role="group"
          aria-label="Completed seasons"
          className={isMobile ? 'flex-1 min-h-0 overflow-y-auto' : 'max-h-[260px] overflow-y-auto'}
          onKeyDown={handleGridKeyDown}
        >
          {DECADES.map((decade, decadeIdx) => (
            <div key={decade.label}>
              <div
                className={`px-1 ${decadeIdx === 0 ? 'pt-0' : 'pt-2'} pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400`}
                aria-hidden="true"
              >
                {decade.label}
              </div>
              <div className={`grid ${isMobile ? 'grid-cols-4 gap-2' : 'grid-cols-5 gap-1'}`}>
                {decade.years.map((year) => {
                  const idx = COMPLETED_YEARS.indexOf(year);
                  const isSelected = year === activeSeason;
                  const isFocusedTile = year === focusedYear;
                  const isPaid = isPaidSeason(year);
                  return (
                    <a
                      key={year}
                      ref={(el) => {
                        tilesRef.current[idx] = el;
                      }}
                      href={getSeasonUrl(year)}
                      tabIndex={isFocusedTile ? 0 : -1}
                      aria-current={isSelected ? 'page' : undefined}
                      aria-label={isPaid ? `${year} (premium)` : String(year)}
                      onMouseEnter={() => setFocusedYear(year)}
                      onFocus={() => setFocusedYear(year)}
                      className={`relative ${
                        isMobile ? 'h-[52px] text-[17px] gap-1' : 'h-10 text-[15px]'
                      } flex items-center justify-center rounded font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 transition-colors ${
                        isSelected
                          ? 'bg-gray-900 text-white border border-gray-900'
                          : 'bg-white text-gray-900 border border-gray-200 hover:bg-gray-50 hover:border-gray-300'
                      }`}
                    >
                      {isSelected && (
                        <span
                          className="absolute left-0 top-0 bottom-0 w-[3px] bg-red-600 rounded-l"
                          aria-hidden="true"
                        />
                      )}
                      <span>{year}</span>
                      {isPaid && (
                        <svg
                          className={`${
                            isMobile
                              ? 'relative w-3 h-3'
                              : 'absolute top-0.5 right-0.5 w-2.5 h-2.5'
                          } ${isSelected ? 'text-white' : 'text-gray-400'}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          aria-hidden="true"
                        >
                          <rect x="5" y="11" width="14" height="9" rx="2" />
                          <path strokeLinecap="round" d="M8 11V8a4 4 0 1 1 8 0v3" />
                        </svg>
                      )}
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Status strip */}
      <div
        className={`border-t border-gray-200 bg-gray-50 ${
          isMobile ? 'px-4 py-2 text-[12px]' : 'px-3.5 py-1.5 text-[11px]'
        } text-gray-500 whitespace-nowrap overflow-hidden`}
        aria-live="polite"
      >
        {statusText}
      </div>
    </>
  );
};

export default SeasonSelector;
