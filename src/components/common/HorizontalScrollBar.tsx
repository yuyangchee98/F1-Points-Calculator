import React, { useEffect, useState, useRef, memo, useCallback } from 'react';

interface HorizontalScrollBarProps {
  scrollContainerRef: React.RefObject<HTMLDivElement>;
}

const HorizontalScrollBar: React.FC<HorizontalScrollBarProps> = ({ scrollContainerRef }) => {
  const [scrollPercentage, setScrollPercentage] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollBarRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragThumbPosition, setDragThumbPosition] = useState<number | null>(null);
  const [scrollBarWidth, setScrollBarWidth] = useState(0);
  const [viewportRatio, setViewportRatio] = useState(0.2);

  useEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    const scrollBar = scrollBarRef.current;
    if (!scrollContainer) return;

    const updateScrollBar = () => {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainer;
      const maxScroll = scrollWidth - clientWidth;

      setIsVisible(maxScroll > 1);
      setViewportRatio(scrollWidth > 0 ? clientWidth / scrollWidth : 1);
      setCanScrollLeft(scrollLeft > 2);
      setCanScrollRight(maxScroll - scrollLeft > 2);

      if (maxScroll > 0) {
        const percentage = (scrollLeft / maxScroll) * 100;
        setScrollPercentage(percentage);
      } else {
        setScrollPercentage(0);
      }

      // Track scrollbar width for GPU-accelerated transforms
      if (scrollBar) {
        setScrollBarWidth(scrollBar.clientWidth);
      }
    };

    updateScrollBar();

    scrollContainer.addEventListener('scroll', updateScrollBar, { passive: true });

    const resizeObserver = new ResizeObserver(updateScrollBar);
    resizeObserver.observe(scrollContainer);
    if (scrollBar) {
      resizeObserver.observe(scrollBar);
    }

    return () => {
      scrollContainer.removeEventListener('scroll', updateScrollBar);
      resizeObserver.disconnect();
    };
  }, [scrollContainerRef]);

  const scrollToClientX = useCallback((clientX: number, trackDrag: boolean) => {
    const scrollBar = scrollBarRef.current;
    const scrollContainer = scrollContainerRef.current;
    if (!scrollBar || !scrollContainer) return;

    const rect = scrollBar.getBoundingClientRect();
    const ratio = scrollContainer.clientWidth / scrollContainer.scrollWidth;
    const thumbWidth = Math.max(0.2, Math.min(0.9, ratio)) * scrollBar.clientWidth;
    const maxThumbPosition = scrollBar.clientWidth - thumbWidth;
    if (maxThumbPosition <= 0) return;

    const pointerX = clientX - rect.left;
    const newThumbPosition = Math.max(0, Math.min(maxThumbPosition, pointerX - thumbWidth / 2));

    if (trackDrag) {
      setDragThumbPosition(newThumbPosition + thumbWidth / 2);
    }

    const thumbPercentage = newThumbPosition / maxThumbPosition;
    const maxScroll = scrollContainer.scrollWidth - scrollContainer.clientWidth;
    scrollContainer.scrollLeft = thumbPercentage * maxScroll;
  }, [scrollContainerRef]);

  // Unified pointer events so both mouse dragging and iPad/touch dragging work.
  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    scrollToClientX(e.clientX, true);
    e.preventDefault();
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    scrollToClientX(e.clientX, true);
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    setDragThumbPosition(null);
  };

  const stepScroll = (direction: -1 | 1) => {
    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;
    const step = Math.max(240, Math.round(scrollContainer.clientWidth * 0.7));
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollContainer.scrollBy({
      left: direction * step,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  // Use state-based viewportRatio to avoid forced reflow during render
  const thumbWidthPercentage = Math.max(20, Math.min(90, viewportRatio * 100));

  const maxThumbTravel = 100 - thumbWidthPercentage;
  let thumbPosition = (scrollPercentage / 100) * maxThumbTravel;

  if (isDragging && dragThumbPosition !== null && scrollBarWidth > 0) {
    const thumbCenterPercent = (dragThumbPosition / scrollBarWidth) * 100;
    thumbPosition = Math.max(0, Math.min(maxThumbTravel, thumbCenterPercent - thumbWidthPercentage / 2));
  }

  const thumbOffsetPx = (thumbPosition / 100) * scrollBarWidth;

  return (
    <div
      className={`w-full py-1 hidden sm:flex items-center gap-1.5 transition-opacity duration-200 ${
        !isVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <button
        type="button"
        onClick={() => stepScroll(-1)}
        disabled={!canScrollLeft}
        className="w-6 h-6 shrink-0 flex items-center justify-center rounded border border-carbon-200 bg-surface text-ink-secondary hover:bg-carbon-50 hover:text-ink disabled:opacity-35 disabled:pointer-events-none transition-colors"
        aria-label="Scroll to previous races"
        title="Previous races"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      <div
        ref={scrollBarRef}
        className="relative flex-1 py-1.5 cursor-pointer touch-none select-none"
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        onPointerCancel={handleTrackPointerUp}
        role="scrollbar"
        aria-orientation="horizontal"
        aria-controls="race-grid"
        aria-valuenow={Math.round(scrollPercentage)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="relative w-full h-2 bg-carbon-200/70 rounded-full">
          <div
            ref={thumbRef}
            className={`absolute top-0 left-0 h-full bg-carbon-400 hover:bg-carbon-500 rounded-full transition-transform ${
              isDragging ? '' : 'duration-200'
            } cursor-grab active:cursor-grabbing hover:shadow-md will-change-transform`}
            style={{
              width: `${thumbWidthPercentage}%`,
              transform: `translateX(${thumbOffsetPx}px)`
            }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => stepScroll(1)}
        disabled={!canScrollRight}
        className="w-6 h-6 shrink-0 flex items-center justify-center rounded border border-carbon-200 bg-surface text-ink-secondary hover:bg-carbon-50 hover:text-ink disabled:opacity-35 disabled:pointer-events-none transition-colors"
        aria-label="Scroll to next races"
        title="Next races"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  );
};

export default memo(HorizontalScrollBar);