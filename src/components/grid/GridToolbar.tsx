import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import PointsSystemSelector from '../common/PointsSystemSelector';
import SeasonSelector from '../common/SeasonSelector';
import SegmentedControl from '../ui/SegmentedControl';
import useWindowSize from '../../hooks/useWindowSize';
import { getActiveSeason, CURRENT_SEASON } from '../../utils/constants';
import { setMobileView } from '../../store/slices/uiSlice';
import { useAppDispatch, type RootState } from '../../store';
import type { MobileView } from '../../types';
import Button from '../ui/Button';
import { SECTION_BAR_CLASS } from '../nav/sectionBar';

/**
 * The calculator's section bar — tier 2 of the site chrome.
 *
 * Rendered once by App.tsx directly under the spine, spanning the full width
 * above the sidebar/grid split. It used to live inside each grid view as card
 * chrome and was rendered twice; both views now pass toolbar={null}.
 *
 * Everything here is calculator-scoped on purpose. Site-level navigation went
 * up to the spine, which is also where the old /compete button belonged — that
 * was a promo surface, not a control, and Compete is now a section.
 */
interface GridToolbarProps {
  activeSeason: number;
  onReset: () => void;
  onToggleOfficialResults: () => void;
  onOpenHistory: () => void;
  onOpenExport: () => void;
  onRetrySave?: () => void;
  showOfficialResults: boolean;
  onToggleConsensus: () => void;
  showConsensus: boolean;
}

const MOBILE_VIEWS: { value: MobileView; label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'standings', label: 'Standings' },
];

const GridToolbar: React.FC<GridToolbarProps> = ({
  activeSeason,
  onReset,
  onToggleOfficialResults,
  onOpenHistory,
  onOpenExport,
  onRetrySave,
  showOfficialResults,
  onToggleConsensus,
  showConsensus,
}) => {
  const { isMobile, isTablet } = useWindowSize();
  const isCompact = isMobile || isTablet;
  const isCurrentSeason = getActiveSeason() === CURRENT_SEASON;
  const dispatch = useAppDispatch();
  const mobileView = useSelector((state: RootState) => state.ui.mobileView);
  const saveStatus = useSelector((state: RootState) => state.predictions.saveStatus);
  const isDirty = useSelector((state: RootState) => state.predictions.isDirty);
  const [showHowToUse, setShowHowToUse] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedState = localStorage.getItem('infoBannerExpanded');
    if (savedState === 'true') {
      setShowHowToUse(true);
    }
  }, []);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleHowToUse = () => {
    const newState = !showHowToUse;
    setShowHowToUse(newState);
    localStorage.setItem('infoBannerExpanded', newState.toString());
    setShowMoreMenu(false);
  };

  return (
    <div className="shrink-0">
      <div className={SECTION_BAR_CLASS}>
          {/* Which pane the phone is showing. The bottom bar carries the site's
              sections now, so this pane switch lives here — and only here,
              where there is actually a grid and a standings table to swap. */}
          <div className="sm:hidden shrink-0">
            <SegmentedControl
              options={MOBILE_VIEWS}
              value={mobileView}
              fill={false}
              onChange={(view) => dispatch(setMobileView(view))}
              aria-label="Calculator view"
            />
          </div>

          <div className="shrink-0">
            <SeasonSelector activeSeason={activeSeason} />
          </div>

          {/* View Settings */}
          <div className="flex items-center gap-2 shrink-0">
            {!isCompact && <span className="text-sm text-ink-muted font-medium">Points:</span>}
            <PointsSystemSelector />
          </div>

          <Button
            onClick={onToggleOfficialResults}
            variant="ghost"
            pressed={showOfficialResults}
            iconOnly={isMobile}
            className="shrink-0"
            aria-label={showOfficialResults ? 'Hide Official Results' : 'Show Official Results'}
            title={showOfficialResults ? 'Hide Official Results' : 'Show Official Results'}
          >
            {showOfficialResults ? (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
              </svg>
            )}
            {!isMobile && <span>Results</span>}
          </Button>

          {isCurrentSeason && (
            <Button
              onClick={onToggleConsensus}
              variant="ghost"
              pressed={showConsensus}
              iconOnly={isMobile}
              className="shrink-0"
              aria-label={showConsensus ? 'Hide Consensus' : 'Show what other players predicted'}
              title={showConsensus
                ? 'Hide Consensus'
                : 'Consensus: each empty slot shows the most popular pick by other players, with how their picks split'}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              {!isMobile && <span>Consensus</span>}
            </Button>
          )}

          {/* More Menu */}
          <div className="relative shrink-0" ref={moreMenuRef}>
            <Button
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              variant="ghost"
              iconOnly={isMobile}
              aria-label="More options"
              aria-expanded={showMoreMenu}
              title="More options"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z" />
              </svg>
              {!isMobile && <span>More</span>}
            </Button>

            {showMoreMenu && (
              <div className="absolute left-0 mt-1 w-48 bg-surface rounded-lg shadow-md border py-1 z-overlay">
                <button
                  onClick={() => { onOpenHistory(); setShowMoreMenu(false); }}
                  className="w-full text-left px-4 py-2 text-sm text-ink-secondary hover:bg-carbon-50 hover:text-ink flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Version History
                </button>
                {isCurrentSeason && (
                <button
                  onClick={() => { onOpenExport(); setShowMoreMenu(false); }}
                  className="w-full text-left px-4 py-2 text-sm text-ink-secondary hover:bg-carbon-50 hover:text-ink flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Export Image
                </button>
                )}
                <button
                  onClick={toggleHowToUse}
                  className="w-full text-left px-4 py-2 text-sm text-ink-secondary hover:bg-carbon-50 hover:text-ink flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  How to Use
                </button>
              </div>
            )}
          </div>

          {/* Spacer */}
          <div className="flex-1 min-w-0" />

          {(saveStatus !== 'idle' || isDirty) && (
            saveStatus === 'error' ? (
              <button
                type="button"
                onClick={() => onRetrySave?.()}
                className="shrink-0 inline-flex items-center gap-1 h-7 sm:h-8 px-2 rounded-md text-xs font-medium text-warning bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors"
                title="Saved on this device — click to retry cloud sync"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Retry save</span>
              </button>
            ) : (isDirty || saveStatus === 'saving') ? (
              <span
                className="shrink-0 inline-flex items-center gap-1.5 px-2 text-xs text-ink-muted select-none"
                title="Saving predictions automatically…"
                aria-live="polite"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-carbon-400 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Saving…</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenHistory}
                className="shrink-0 inline-flex items-center gap-1 h-7 sm:h-8 px-2 rounded-md text-xs font-medium text-success hover:bg-carbon-100 transition-colors"
                title="Predictions saved automatically — open Version History"
                aria-label="Predictions saved — open Version History"
              >
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
                <span className="hidden sm:inline">Saved</span>
              </button>
            )
          )}

          <Button
            onClick={onReset}
            variant="danger"
            iconOnly={isMobile}
            className="shrink-0"
            aria-label="Reset Predictions"
            title="Reset Predictions"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            {!isMobile && <span>Reset</span>}
          </Button>
      </div>

      {showHowToUse && (
        <div className="px-3 md:px-4 py-2 border-t bg-surface-sunken">
          <p className="text-ink-secondary text-sm flex items-start gap-2">
            <svg className="w-4 h-4 mt-0.5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Drag drivers from the list to place them in their predicted finishing positions and get live points calculation.</span>
          </p>
        </div>
      )}
    </div>
  );
};

export default GridToolbar;
