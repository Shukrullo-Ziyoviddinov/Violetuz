import { useEffect, useRef, useState } from 'react';
import { useVisibleCount } from './useVisibleCount';
import { useLoadMoreTrigger } from './useLoadMoreTrigger';

/**
 * Shared horizontal carousel slice paging (UI-only, algorithm-agnostic).
 * Measures visible card capacity and reveals remaining items sequentially on scroll.
 */
export function useHorizontalSlicePaging({
  items = [],
  isWaiting = false,
  fallbackStep = 8,
}) {
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const [renderedCount, setRenderedCount] = useState(0);

  useEffect(() => {
    if (visibleCount > 0) {
      setRenderedCount((prev) => (prev < visibleCount ? visibleCount : prev));
    }
  }, [visibleCount]);

  const total = Array.isArray(items) ? items.length : 0;
  const effectiveLimit = Math.min(total, renderedCount || visibleCount || fallbackStep);
  const shownItems = isWaiting ? [] : items.slice(0, effectiveLimit);
  const pendingSlots = !isWaiting ? Math.max(0, total - shownItems.length) : 0;
  const hasMore = pendingSlots > 0;

  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: !isWaiting && hasMore,
    onLoadMore: (limit) => {
      const step = Math.max(1, Number(limit) || visibleCount || fallbackStep);
      setRenderedCount((prev) => {
        const base = prev || visibleCount || fallbackStep;
        return Math.min(total, base + step);
      });
    },
  });

  return {
    containerRef,
    firstCardRef,
    shownItems,
    pendingSlots,
    hasMore,
    notifyNearEnd,
  };
}
