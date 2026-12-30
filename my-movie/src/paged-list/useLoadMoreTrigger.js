import { useCallback, useEffect, useRef, useState } from 'react';
import { findNearestScrollRoot } from './scrollRoot';

/**
 * Karusel oxirigacha qolgan masofa bitta kartadan kam bo‘lsa signal keladi.
 */
export const isCarouselNearEnd = (remaining, stride) => {
  const left = Number(remaining);
  const step = Number(stride);
  if (!(step > 0) || !Number.isFinite(left)) return false;
  return left < step;
};

/**
 * Bitta yuklash chaqiruvi. Vertikal — kesishma. Gorizontal — karusel signali.
 */
export function useLoadMoreTrigger({
  enabled = true,
  onLoadMore,
  rootMargin = '160px',
  watch,
  useNearestScrollRoot = false,
  rootRef = null,
} = {}) {
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;
  const [node, setNode] = useState(null);

  const request = useCallback((limit) => {
    if (!enabled) return;
    onLoadMoreRef.current?.(limit);
  }, [enabled]);

  const sentinelRef = useCallback((element) => {
    setNode((current) => (current === element ? current : element));
  }, []);

  useEffect(() => {
    if (!node || !enabled || typeof IntersectionObserver === 'undefined') return undefined;
    let active = true;
    const root = rootRef?.current || (useNearestScrollRoot ? findNearestScrollRoot(node) : null);
    const observer = new IntersectionObserver((entries) => {
      if (active && entries.some((entry) => entry.isIntersecting)) request();
    }, { root, rootMargin });
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [node, enabled, request, rootMargin, watch, useNearestScrollRoot, rootRef]);

  const notifyNearEnd = useCallback((limit) => {
    request(limit);
  }, [request]);

  return { sentinelRef, notifyNearEnd };
}
