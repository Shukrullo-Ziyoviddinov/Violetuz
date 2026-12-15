import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const MIN_RATIO = 0.18;
const SWITCH_DELTA = 0.02;
const MUTE_STORAGE_KEY = 'feed-shorts-muted';

const readStoredMuted = () => {
  try {
    const raw = sessionStorage.getItem(MUTE_STORAGE_KEY);
    if (raw === '0') return false;
    if (raw === '1') return true;
  } catch {
    /* ignore */
  }
  return true;
};

const writeStoredMuted = (muted) => {
  try {
    sessionStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    /* ignore */
  }
};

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
  const [muted, setMutedState] = useState(readStoredMuted);

  const setMuted = useCallback((next) => {
    setMutedState((prev) => {
      const value = typeof next === 'function' ? next(prev) : Boolean(next);
      writeStoredMuted(value);
      return value;
    });
  }, []);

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

  const value = useMemo(
    () => ({ activeKey, report, release, muted, setMuted }),
    [activeKey, report, release, muted, setMuted]
  );

  return (
    <FeedShortsPlaybackContext.Provider value={value}>
      {children}
    </FeedShortsPlaybackContext.Provider>
  );
};

export const useFeedShortsActive = (key) => {
  const ctx = useContext(FeedShortsPlaybackContext);
  const releaseRef = useRef(ctx?.release);
  releaseRef.current = ctx?.release;

  useEffect(() => {
    if (!key) return undefined;
    return () => releaseRef.current?.(key);
  }, [key]);

  if (!ctx || !key) {
    return { isActive: true, report: () => {}, muted: true, setMuted: () => {} };
  }

  return {
    isActive: ctx.activeKey === key,
    report: ctx.report,
    muted: ctx.muted,
    setMuted: ctx.setMuted,
  };
};
