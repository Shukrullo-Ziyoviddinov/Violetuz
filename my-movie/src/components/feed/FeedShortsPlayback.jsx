import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const MIN_RATIO = 0.35;
const SWITCH_DELTA = 0.02;

const FeedShortsPlaybackContext = createContext(null);

const pickLeader = (ratios, current) => {
  let bestKey = null;
  let bestRatio = 0;
  ratios.forEach((ratio, key) => {
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestKey = key;
    }
  });
  if (bestRatio < MIN_RATIO || !bestKey) return null;
  if (!current || current === bestKey) return bestKey;
  const currentRatio = ratios.get(current) || 0;
  if (currentRatio >= MIN_RATIO && bestRatio < currentRatio + SWITCH_DELTA) return current;
  return bestKey;
};

export const FeedShortsPlaybackProvider = ({ children }) => {
  const ratiosRef = useRef(new Map());
  const activeRef = useRef(null);
  const [activeKey, setActiveKey] = useState(null);

  const apply = useCallback(() => {
    const next = pickLeader(ratiosRef.current, activeRef.current);
    if (next === activeRef.current) return;
    activeRef.current = next;
    setActiveKey(next);
  }, []);

  const report = useCallback((key, ratio) => {
    if (!key) return;
    ratiosRef.current.set(key, Number(ratio) || 0);
    apply();
  }, [apply]);

  const release = useCallback((key) => {
    if (!key) return;
    ratiosRef.current.delete(key);
    if (activeRef.current === key) activeRef.current = null;
    apply();
  }, [apply]);

  const value = useMemo(() => ({ activeKey, report, release }), [activeKey, report, release]);

  return (
    <FeedShortsPlaybackContext.Provider value={value}>
      {children}
    </FeedShortsPlaybackContext.Provider>
  );
};

export const useFeedShortsActive = (key) => {
  const ctx = useContext(FeedShortsPlaybackContext);

  useEffect(() => {
    if (!ctx || !key) return undefined;
    return () => ctx.release(key);
  }, [ctx, key]);

  if (!ctx || !key) {
    return { isActive: true, report: () => {} };
  }

  return {
    isActive: ctx.activeKey === key,
    report: ctx.report,
  };
};
