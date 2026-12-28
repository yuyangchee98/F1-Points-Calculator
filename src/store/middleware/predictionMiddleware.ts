import { type Middleware, isAction } from '@reduxjs/toolkit';
import { markDirty, requestNewVersion } from '../slices/predictionSlice';
import { writeDraft } from '../../utils/predictionDraft';
import { getActiveSeason } from '../../utils/constants';
import type { GridPosition } from '../../types';

const GRID_EDIT_ACTIONS = new Set([
  'grid/moveDriver',
  'grid/placeDriver',
  'grid/clearPosition',
  'grid/fillRestOfSeason',
  'grid/setFastestLap',
  'grid/resetGrid',
  'grid/clearEverything',
]);

const NEW_VERSION_ACTIONS = new Set([
  'grid/resetGrid',
  'grid/clearEverything',
]);

export const predictionMiddleware: Middleware = (store) => (next) => (action) => {
  const result = next(action);

  if (!isAction(action)) {
    return result;
  }

  if (GRID_EDIT_ACTIONS.has(action.type)) {
    // Reset, "Clear Predictions Only", "Clear Everything" and restoring a version
    // all reset the grid; save the result as a new version rather than over the
    // current one so the previous state stays recoverable in history.
    if (NEW_VERSION_ACTIONS.has(action.type)) {
      store.dispatch(requestNewVersion());
    }
    store.dispatch(markDirty());

    // Mirror picks synchronously to localStorage so closing the tab or an iOS
    // Safari memory eviction never loses edits made within the 2s debounce.
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const state = store.getState() as {
        grid?: { positions: GridPosition[] };
        ui?: { selectedPointsSystem?: string };
      };
      if (state.grid?.positions) {
        writeDraft(getActiveSeason(), state.grid.positions, state.ui?.selectedPointsSystem);
      }
    }
  }

  return result;
};