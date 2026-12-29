import { useEffect, useRef, useState } from 'react';
import { measureVisibleCount, measureVisibleScreen } from './visibleCount';

/**
 * Konteyner va bitta karta o‘lchamidan ko‘rinadigan son.
 * Karta hali yo‘q bo‘lsa 0. Ref kechroq (async yuklanishdan keyin) ulansa ham avtomatik qayta o‘lchaydi.
 */
export function useVisibleCount(containerRef, itemRef, watch) {
  const [count, setCount] = useState(0);
  const stateRef = useRef({
    container: null,
    item: null,
    watch: undefined,
    observer: null,
    frame: 0,
  });

  useEffect(() => {
    const container = containerRef?.current || null;
    const item = itemRef?.current || null;
    const prev = stateRef.current;

    if (prev.container === container && prev.item === item && prev.watch === watch) {
      return;
    }

    prev.observer?.disconnect();
    if (prev.frame) cancelAnimationFrame(prev.frame);
    prev.container = container;
    prev.item = item;
    prev.watch = watch;
    prev.observer = null;
    prev.frame = 0;

    const measure = () => {
      const next = measureVisibleCount(containerRef?.current, itemRef?.current);
      setCount((current) => (current === next ? current : next));
      return next;
    };

    const first = measure();
    if (typeof ResizeObserver !== 'undefined' && (container || item)) {
      const observer = new ResizeObserver(() => measure());
      if (container) observer.observe(container);
      if (item) observer.observe(item);
      prev.observer = observer;
    }

    // The card node can attach with 0 width before layout settles; retry briefly.
    if (!(first > 0) && (container || item)) {
      let tries = 0;
      const retry = () => {
        if (stateRef.current.container !== container || stateRef.current.item !== item) return;
        if (tries > 30) return;
        tries += 1;
        const next = measure();
        if (next > 0) return;
        stateRef.current.frame = requestAnimationFrame(retry);
      };
      stateRef.current.frame = requestAnimationFrame(retry);
    }
  });

  useEffect(() => {
    const state = stateRef.current;
    return () => {
      state.observer?.disconnect();
      if (state.frame) cancelAnimationFrame(state.frame);
      state.observer = null;
      state.frame = 0;
    };
  }, []);

  return count;
}

/**
 * Grid konteyner va bitta kartadan bir ekranga sig‘adigan son.
 * Balandlik — oynaning balandligi. Karta yo‘q bo‘lsa 0.
 */
export function useVisibleScreen(containerRef, itemRef, watch) {
  const [count, setCount] = useState(0);
  const stateRef = useRef({
    container: null,
    item: null,
    watch: undefined,
    cleanup: null,
  });

  useEffect(() => {
    const container = containerRef?.current || null;
    const item = itemRef?.current || null;
    const prev = stateRef.current;

    if (prev.container === container && prev.item === item && prev.watch === watch) {
      return;
    }

    prev.cleanup?.();
    prev.container = container;
    prev.item = item;
    prev.watch = watch;
    prev.cleanup = null;

    let measured = 0;
    const measure = () => {
      measured = measureVisibleScreen(containerRef?.current, itemRef?.current, window.innerHeight);
      setCount((current) => (current === measured ? current : measured));
    };
    const measureUntilVisible = () => { if (!measured) measure(); };
    measure();
    if (!container && !item) return;

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measureUntilVisible, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (container) observer?.observe(container);
    if (item) observer?.observe(item);
    prev.cleanup = () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measureUntilVisible);
    };
  });

  useEffect(() => {
    const state = stateRef.current;
    return () => {
      state.cleanup?.();
      state.cleanup = null;
    };
  }, []);

  return count;
}
