import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import LazyDndProvider from './components/common/LazyDndProvider';
import { initializeUiState, selectDriver, setMobileView, syncPointsSystemForYear, toggleConsensus, toggleOfficialResults as toggleOfficialResultsUI } from './store/slices/uiSlice';
import { getDriverDisplayName, selectDriversByIdMap } from './store/selectors/dataSelectors';
import type { RootState } from './store';
import { hydratePredictions, resetGrid, toggleOfficialResults } from './store/slices/gridSlice';
import { writeDraft } from './utils/predictionDraft';
import { fetchLockedPredictions } from './store/slices/lockedPredictionsSlice';
import { loadPrediction, type UserIdentifier } from './api/predictions';
import useRaceResults from './hooks/useRaceResults';
import { useAutoSave } from './hooks/useAutoSave';
import Layout from './components/layout/Layout';
import StandingsSidebar from './components/standings/StandingsSidebar';
import RaceGrid from './components/grid/RaceGrid';
import MobileRaceCardView from './components/grid/MobileRaceCardView';
import ToastContainer from './components/common/ToastContainer';
import HorizontalScrollBar from './components/common/HorizontalScrollBar';
import VersionHistory from './components/common/VersionHistory';
import ExportModal from './components/common/ExportModal';
import GridSkeleton from './components/common/GridSkeleton';
import DriverSelectionSkeleton from './components/common/DriverSelectionSkeleton';
import PaywallOverlay from './components/common/PaywallOverlay';
import DriverSelection from './components/drivers/DriverSelection';
import GridToolbar from './components/grid/GridToolbar';
import { SandboxGridProvider } from './contexts/GridContext';
import { useAppDispatch } from './store';
import useWindowSize from './hooks/useWindowSize';
import { GA_EVENTS, trackEvent } from './utils/analytics';
import { CURRENT_SEASON } from './utils/constants';


/** A season opened from a My 9 tile carries ?from=my9, so an archive checkout
 *  that starts there is attributed to it (Stripe metadata + GA purchase). */
const paywallSource = (): { source?: string } =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('from') === 'my9' ? { source: 'my9' } : {};

const App: React.FC<{ year?: string }> = ({ year }) => {
  const dispatch = useAppDispatch();

  const activeSeason = year ? parseInt(year, 10) : CURRENT_SEASON;

  useEffect(() => {
    if (year) {
      (window as any).INITIAL_YEAR = parseInt(year, 10);
    } else {
      delete (window as any).INITIAL_YEAR;
    }
  }, [year]);
  useRaceResults(activeSeason);
  const { save } = useAutoSave(activeSeason);
  const mobileView = useSelector((state: RootState) => state.ui.mobileView);
  const selectedDriverId = useSelector((state: RootState) => state.ui.selectedDriver);
  const driverById = useSelector(selectDriversByIdMap);
  const showOfficialResults = useSelector((state: RootState) => state.ui.showOfficialResults);
  const showConsensus = useSelector((state: RootState) => state.ui.showConsensus);
  const pastResults = useSelector((state: RootState) => state.seasonData.pastResults);
  const isLoading = useSelector((state: RootState) => state.seasonData.isLoading);
  const requiresSubscription = useSelector((state: RootState) => state.seasonData.requiresSubscription);
  const { fingerprint } = useSelector((state: RootState) => state.predictions);
  const { user } = useSelector((state: RootState) => state.auth);
  const { isMobile } = useWindowSize();

  // Get identifier - prefer userId if logged in, fallback to fingerprint
  const getIdentifier = (): UserIdentifier | null => {
    if (user?.id) return { userId: user.id };
    if (fingerprint) return { fingerprint };
    return null;
  };
  const raceGridScrollRef = React.useRef<HTMLDivElement>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [hoverHighlightDrivers, setHoverHighlightDrivers] = useState(false);
  const [pulseHighlightDrivers, setPulseHighlightDrivers] = useState(false);
  const [a11yMessage, setA11yMessage] = useState('');
  const pulseTimerRef = useRef<number | null>(null);

  const highlightDriverTray = !selectedDriverId && (hoverHighlightDrivers || pulseHighlightDrivers);
  const selectedDriverObj = selectedDriverId ? driverById[selectedDriverId] : null;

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
    };
  }, []);

  useEffect(() => {
    if (!selectedDriverId) return;
    const drv = driverById[selectedDriverId];
    if (drv) {
      setA11yMessage(`Selected ${getDriverDisplayName(drv)}. Choose a race position to place.`);
    }
  }, [selectedDriverId, driverById]);
  // Fetch locked predictions when identifier is available
  useEffect(() => {
    const identifier = getIdentifier();
    if (identifier) {
      dispatch(fetchLockedPredictions({ identifier, season: activeSeason }));
    }
  }, [fingerprint, user, activeSeason, dispatch]);

  const handleReset = () => {
    if (window.confirm('Are you sure you want to reset your predictions?')) {
      dispatch(resetGrid());
      trackEvent(GA_EVENTS.GRID_ACTIONS.RESET_PREDICTIONS, 'Grid Actions');
    }
  };

  const handleToggleOfficialResults = () => {
    const newValue = !showOfficialResults;
    dispatch(toggleOfficialResultsUI(newValue));
    dispatch(toggleOfficialResults({ show: newValue, pastResults }));
  };

  // Lifted from RaceGrid/MobileRaceCardView, which each owned a copy while they
  // rendered their own toolbar. The toolbar is the page's section bar now, so
  // the handler belongs at the level that renders it.
  const handleToggleConsensus = () => {
    dispatch(toggleConsensus());
    trackEvent(
      GA_EVENTS.GRID_ACTIONS.TOGGLE_CONSENSUS,
      'Grid Actions',
      !showConsensus ? 'show' : 'hide',
    );
  };

  const handleLoadVersion = async (version: string) => {
    const identifier = getIdentifier();
    if (!identifier) return;

    try {
      const prediction = await loadPrediction(identifier, version, activeSeason);
      if (prediction && prediction.grid) {
        dispatch(resetGrid());
        dispatch(hydratePredictions(prediction.grid));
        writeDraft(activeSeason, prediction.grid, prediction.pointsSystem);

        setShowHistory(false);
      }
    } catch (error) {
    }
  };


  useEffect(() => {
    dispatch(initializeUiState());
  }, [dispatch]);

  // Year-aware default points system: applies the season's native system
  // (e.g. 2003-2009 for 2009) unless the user has explicitly chosen one.
  useEffect(() => {
    dispatch(syncPointsSystemForYear(activeSeason));
  }, [dispatch, activeSeason]);

  useEffect(() => {
    if (!isMobile) {
      if (mobileView !== 'grid') {
        dispatch(setMobileView('grid'));
      }
    }
  }, [isMobile, mobileView, dispatch]);

  return (
    <LazyDndProvider>
      <div className="app">
        <ToastContainer />
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {a11yMessage}
        </div>

        {/* The section bar: full width, above the sidebar/grid split. The old
            header row that sat here is gone — its navigation moved up to the
            spine (components/nav/SiteSpine.astro) and its season selector moved
            into the toolbar, which is the calculator's section bar now. */}
        <GridToolbar
          activeSeason={activeSeason}
          onReset={handleReset}
          onToggleOfficialResults={handleToggleOfficialResults}
          onOpenHistory={() => setShowHistory(true)}
          onOpenExport={() => setShowExport(true)}
          onRetrySave={() => save(true)}
          showOfficialResults={showOfficialResults}
          onToggleConsensus={handleToggleConsensus}
          showConsensus={showConsensus}
        />

        <div className="flex-1 min-h-0">
        <Layout
          sidebar={<StandingsSidebar activeSeason={activeSeason} />}
          content={
            <div className="flex-1 min-h-0 flex flex-col px-2 sm:px-3 pt-2 pb-[var(--bottombar-h)] w-full">
              <div className={`flex-1 min-h-0 flex flex-col ${(mobileView === 'grid' || !isMobile) ? '' : 'hidden'}`}>
                {requiresSubscription ? (
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <PaywallOverlay {...paywallSource()} />
                  </div>
                ) : isLoading ? (
                  <>
                    <div className="shrink-0"><DriverSelectionSkeleton /></div>
                    <div className="shrink-0 w-full py-1 hidden sm:block">
                      <div className="relative w-full h-2 bg-carbon-200/70 rounded-full">
                        <div className="absolute top-0 h-full w-1/4 bg-carbon-300 rounded-full" style={{ left: '0%' }} />
                      </div>
                    </div>
                    <div className="flex-1 min-h-0 overflow-hidden"><GridSkeleton /></div>
                  </>
                ) : (
                  <>
                <SandboxGridProvider>
                {!isMobile && (
                  <div className="shrink min-h-0 overflow-hidden p-0.5 -m-0.5">
                    <DriverSelection highlighted={highlightDriverTray} />
                  </div>
                )}

                {!isMobile && selectedDriverObj && (
                  <div className="shrink-0 mb-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-between gap-2 text-xs font-semibold text-interactive">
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

                  {isMobile ? (
                    <div className="flex-1 min-h-0 overflow-hidden">
                      <MobileRaceCardView
                        onReset={handleReset}
                        onToggleOfficialResults={handleToggleOfficialResults}
                        onOpenHistory={() => setShowHistory(true)}
                        onOpenExport={() => setShowExport(true)}
                        showOfficialResults={showOfficialResults}
                        toolbar={null}
                        onAnnounce={setA11yMessage}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="shrink-0"><HorizontalScrollBar scrollContainerRef={raceGridScrollRef} /></div>
                      <div className="flex-1 min-h-0 overflow-hidden">
                        <RaceGrid
                          scrollRef={raceGridScrollRef}
                          onReset={handleReset}
                          onToggleOfficialResults={handleToggleOfficialResults}
                          onOpenHistory={() => setShowHistory(true)}
                          onOpenExport={() => setShowExport(true)}
                          showOfficialResults={showOfficialResults}
                          toolbar={null}
                          onEmptySlotHoverChange={setHoverHighlightDrivers}
                          onEmptySlotNudge={handleNudgeDriverTray}
                          onAnnounce={setA11yMessage}
                        />
                      </div>
                    </>
                  )}
                </SandboxGridProvider>
                </>
              )}
              </div>
            </div>
          }
        />
        </div>


        {showHistory && (
          <VersionHistory
            onClose={() => setShowHistory(false)}
            onLoadVersion={handleLoadVersion}
          />
        )}

        <ExportModal
          isOpen={showExport}
          onClose={() => setShowExport(false)}
        />



      </div>
    </LazyDndProvider>
  );
};

export default App;