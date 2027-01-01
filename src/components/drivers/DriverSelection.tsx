import React, { useState } from 'react';
import { useDrop } from 'react-dnd';
import { useSelector } from 'react-redux';
import type { RootState } from '../../store';
import { selectDriver } from '../../store/slices/uiSlice';
import DriverCard from './DriverCard';
import { useAppDispatch } from '../../store';
import { getDriverLastName, selectPickerDrivers } from '../../store/selectors/dataSelectors';
import { useGridContext } from '../../contexts/GridContext';
import { ItemTypes, type DriverDragItem } from '../../types/dragTypes';

interface DriverSelectionProps {
  highlighted?: boolean;
}

const DriverSelection: React.FC<DriverSelectionProps> = ({ highlighted = false }) => {
  const dispatch = useAppDispatch();
  const { primary: primaryDrivers, reserves: reserveDrivers } = useSelector(selectPickerDrivers);
  const selectedDriverId = useSelector((state: RootState) => state.ui.selectedDriver);
  // Start open on tablets and desktops (>= 768px); collapsed only on narrow screens.
  const [isExpanded, setIsExpanded] = useState(() => window.innerWidth >= 768);
  const [showReserves, setShowReserves] = useState(false);

  const hasSelectedReserve = !!selectedDriverId && reserveDrivers.some(d => d.id === selectedDriverId);
  const drivers = showReserves || hasSelectedReserve
    ? [...primaryDrivers, ...reserveDrivers]
    : primaryDrivers;

  // Dropping a card from the grid back on the pool takes it out of that race.
  const { clearPosition } = useGridContext();
  const [{ removing }, poolDrop] = useDrop<DriverDragItem, void, { removing: boolean }>({
    accept: ItemTypes.DRIVER,
    canDrop: (item) => !!item.sourceRaceId && !!item.sourcePosition,
    drop: (item) => { clearPosition({ raceId: item.sourceRaceId!, position: item.sourcePosition!, force: true }); },
    collect: (monitor) => ({ removing: monitor.isOver() && monitor.canDrop() }),
  }, [clearPosition]);

  const handleDriverClick = (driverId: string) => {
    if (selectedDriverId === driverId) {
      dispatch(selectDriver(null));
    } else {
      dispatch(selectDriver(driverId));
    }
  };

  return (
    <div ref={poolDrop} className={`mb-1.5 rounded-lg transition-shadow ${removing ? 'ring-2 ring-brand' : ''}`} title={removing ? 'Drop to remove from the race' : undefined}>
      <div className="flex justify-between items-center mb-1">
        <div className="flex items-center gap-2">
          <h2
            className={`text-2xs font-semibold uppercase tracking-wider transition-colors ${
              highlighted ? 'text-interactive' : 'text-ink-muted'
            }`}
          >
            {highlighted ? 'Drivers — drag or click one' : 'Drivers'}
          </h2>
          {reserveDrivers.length > 0 && isExpanded && (
            <button
              type="button"
              onClick={() => setShowReserves(v => !v)}
              className="text-2xs font-medium text-ink-muted hover:text-ink px-1.5 py-0.5 rounded border border-dashed border-carbon-300 transition-colors"
              aria-expanded={showReserves || hasSelectedReserve}
            >
              {showReserves || hasSelectedReserve ? 'Hide reserves' : `+${reserveDrivers.length} reserves`}
            </button>
          )}
        </div>
        <button
          id="driver-toggle-button"
          className="text-xs text-ink-muted hover:text-ink flex items-center gap-1 transition-colors"
          onClick={() => {
            setIsExpanded(!isExpanded);
          }}
        >
          {isExpanded ? (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M5 10a1 1 0 011-1h8a1 1 0 110 2H6a1 1 0 01-1-1z" clipRule="evenodd" />
              </svg>
              Hide
            </>
          ) : (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
              </svg>
              Show
            </>
          )}
        </button>
      </div>
      
      <div 
        id="driver-selection"
        className={`
          grid gap-1
          ${isExpanded ? 'max-h-[25vh] lg:max-h-[35vh] opacity-100 overflow-y-auto' : 'max-h-0 opacity-0'}
          overflow-hidden transition-all duration-200 ease-in-out
          p-1.5 rounded-lg border
          ${highlighted ? 'bg-blue-50/70 border-interactive ring-2 ring-interactive/40' : 'bg-surface-sunken'}
        `}
        style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }}
      >
        {drivers.map(driver => (
          <DriverCard
            key={driver.id}
            driver={driver}
            isSelected={selectedDriverId === driver.id}
            onClick={() => handleDriverClick(driver.id)}
            hideCode
          />
        ))}
      </div>

      {selectedDriverId && (
        <div
          id="mobile-selection-indicator"
          className="fixed bottom-24 left-1/2 transform -translate-x-1/2
                    bg-carbon-900 text-white px-5 py-3 rounded-lg shadow-lg
                    flex items-center space-x-3 z-modal sm:hidden"
        >
          <span className="w-2 h-2 rounded-full bg-brand shrink-0" aria-hidden="true" />
          <span className="selected-driver-name font-medium">
            {selectedDriverId ? getDriverLastName(selectedDriverId) : ''}
          </span>
          <span className="text-sm ml-2 text-carbon-300">Tap highlighted slots to place</span>
          <button 
            className="cancel-selection ml-2 bg-white bg-opacity-20 rounded-full w-7 h-7 
                    flex items-center justify-center transition-all hover:bg-opacity-30"
            onClick={() => {
              dispatch(selectDriver(null));
            }}
            aria-label="Cancel selection"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
};

export default DriverSelection;