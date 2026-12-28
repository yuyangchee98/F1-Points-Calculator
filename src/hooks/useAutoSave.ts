import { useEffect, useRef, useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { getBrowserFingerprint } from '../utils/fingerprint';
import { loadPrediction, savePrediction, type UserIdentifier } from '../api/predictions';
import { setFingerprint, setRestoredFromDraft, setSaveInfo, setSaveStatus } from '../store/slices/predictionSlice';
import { hydratePredictions } from '../store/slices/gridSlice';
import { useAppDispatch } from '../store';
import { toastService } from '../components/common/ToastContainer';
import { getActiveSeason } from '../utils/constants';
import { readDraft, writeDraft } from '../utils/predictionDraft';

export const useAutoSave = (seasonOverride?: number) => {
  const dispatch = useAppDispatch();
  const { positions } = useSelector((state: RootState) => state.grid);
  const { isLoaded, requiresSubscription } = useSelector((state: RootState) => state.seasonData);
  const { selectedPointsSystem } = useSelector((state: RootState) => state.ui);
  const { fingerprint, isDirty, forceNewVersion } = useSelector((state: RootState) => state.predictions);
  const { user } = useSelector((state: RootState) => state.auth);

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedDataRef = useRef<string>('');
  const hadStoredFingerprintRef = useRef<boolean>(false);
  const restoredLocalSeasonRef = useRef<number | null>(null);
  const serverCheckedKeyRef = useRef<string | null>(null);
  const hasRestoredRef = useRef<boolean>(false);
  const isDirtyRef = useRef<boolean>(isDirty);
  isDirtyRef.current = isDirty;

  const [isInitialized, setIsInitialized] = useState(false);

  const activeSeason = seasonOverride ?? getActiveSeason();

  useEffect(() => {
    const init = async () => {
      try {
        // Record whether this browser already had a fingerprint before we create
        // one — avoids firing a guaranteed 404 /api/predictions/load on a brand-new
        // anonymous visit while still recovering server-saved picks for returning users.
        try {
          hadStoredFingerprintRef.current = !!localStorage.getItem('f1_fingerprint');
        } catch {
          hadStoredFingerprintRef.current = false;
        }
        const fp = await getBrowserFingerprint();
        dispatch(setFingerprint(fp));
        setIsInitialized(true);
      } catch {
        // Ignore fingerprint initialization failures
      }
    };

    init();
  }, [dispatch]);

  // Reset restore guards when switching seasons.
  useEffect(() => {
    restoredLocalSeasonRef.current = null;
    serverCheckedKeyRef.current = null;
    hasRestoredRef.current = false;
  }, [activeSeason]);

  // Get identifier - prefer userId if logged in, fallback to fingerprint
  const getIdentifier = useCallback((): UserIdentifier | null => {
    if (user?.id) {
      return { userId: user.id };
    }
    if (fingerprint) {
      return { fingerprint };
    }
    return null;
  }, [user, fingerprint]);

  // Step 1: Instant local draft restore as soon as the season grid is ready
  // (runs after useRaceResults seeds official results, and hydratePredictions
  // never overwrites official results).
  useEffect(() => {
    if (!isLoaded || requiresSubscription || positions.length === 0) return;
    if (restoredLocalSeasonRef.current === activeSeason) return;
    restoredLocalSeasonRef.current = activeSeason;

    const draft = readDraft(activeSeason);
    if (draft && draft.picks.length > 0 && !isDirtyRef.current) {
      dispatch(hydratePredictions(draft.picks));
      dispatch(setRestoredFromDraft({ timestamp: draft.updatedAt }));
      hasRestoredRef.current = true;
    }
  }, [isLoaded, requiresSubscription, positions.length, activeSeason, dispatch]);

  // Step 2: Cloud restore fallback when there is no local draft (e.g. signed-in
  // user on a new device, or returning user whose picks pre-date local drafts).
  useEffect(() => {
    if (!isLoaded || requiresSubscription || positions.length === 0) return;
    if (hasRestoredRef.current || isDirtyRef.current) return;

    const identifier = getIdentifier();
    if (!identifier) return;
    if (!user?.id && !hadStoredFingerprintRef.current) return;

    const checkKey = `${activeSeason}:${user?.id || fingerprint}`;
    if (serverCheckedKeyRef.current === checkKey) return;
    serverCheckedKeyRef.current = checkKey;

    let cancelled = false;
    loadPrediction(identifier, undefined, activeSeason).then((prediction) => {
      if (cancelled || !prediction || !Array.isArray(prediction.grid) || prediction.grid.length === 0) return;
      if (isDirtyRef.current || hasRestoredRef.current) return;

      const userPicks = prediction.grid.filter((p) => p.driverId && !p.isOfficialResult);
      if (userPicks.length === 0) return;

      dispatch(hydratePredictions(userPicks));
      dispatch(setRestoredFromDraft({ timestamp: prediction.timestamp }));
      writeDraft(activeSeason, userPicks, prediction.pointsSystem);
      hasRestoredRef.current = true;
    });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, requiresSubscription, positions.length, activeSeason, user, fingerprint, getIdentifier, dispatch]);

  const save = useCallback(async (force = false) => {
    const identifier = getIdentifier();
    if (!identifier || (!isDirty && !force)) return;

    const currentData = JSON.stringify({ positions, selectedPointsSystem, season: activeSeason });
    if (!force && currentData === lastSavedDataRef.current) {
      return;
    }

    dispatch(setSaveStatus('saving'));

    try {
      const response = await savePrediction(identifier, positions, selectedPointsSystem, activeSeason, forceNewVersion);

      if (response.success) {
        dispatch(setSaveInfo({
          timestamp: response.timestamp,
          version: response.version,
          startedNewVersion: forceNewVersion
        }));
        lastSavedDataRef.current = currentData;
      }
    } catch {
      dispatch(setSaveStatus('error'));
      toastService.addToast('Saved on this device — cloud sync failed', 'warning', 3000, '#ef4444');
    }
  }, [getIdentifier, positions, selectedPointsSystem, activeSeason, isDirty, forceNewVersion, dispatch]);

  useEffect(() => {
    const identifier = getIdentifier();
    if (!identifier || !isDirty) return;

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(() => {
      save();
    }, 2000);

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [getIdentifier, isDirty, save]);

  return { save, isInitialized };
};