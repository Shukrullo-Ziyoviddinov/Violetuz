import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppSelector } from '../store/hooks';
import { selectIsLoggedIn, selectAuthReady, selectProfile } from '../store/slices/userSlice';
import { fetchViewerMusicCategoryRecommendations } from '../api/musicRecommendationsApi';
import { getListenHistory } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';

/** Music Home carousel uchun yetarli */
const HOME_REC_LIMIT = 40;
const HOME_FETCH_CONCURRENCY = 2;
/** Faqat login lazy GET uchun */
const HOME_PENDING_RETRY_DELAYS_MS = [2000, 4000, 8000, 12000, 20000];

/**
 * Cache key: categoryNameMusic + contentType (server scoped cache).
 * @param {string} category
 * @param {string} contentType
 */
export function musicHomeRecKey(category, contentType) {
  return `${String(category || '').trim()}\0${String(contentType || '').trim()}`;
}

/**
 * @template T
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T) => Promise<void>} worker
 */
async function runPool(items, concurrency, worker) {
  let next = 0;
  const runners = Array.from(
    { length: Math.max(1, Math.min(concurrency, items.length || 1)) },
    async () => {
      while (next < items.length) {
        const idx = next;
        next += 1;
        await worker(items[idx]);
      }
    }
  );
  await Promise.all(runners);
}

/**
 * Music Home / detail rails:
 *  - Login → GET (lazy + SWR) — o‘zgarmagan
 *  - Guest → POST /guest (localHistory bo‘sh → trending; bor → blend)
 *
 * @param {Array<{ category: string, contentType: string }>} sectionRequests
 * @returns {{ byKey: Record<string, Array>, isLoading: boolean }}
 */
export function useHomeMusicCategoryRecommendations(sectionRequests = []) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profile = useAppSelector(selectProfile);
  const [byKey, setByKey] = useState({});
  const [loadingByKey, setLoadingByKey] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);
  const fetchedScopeRef = useRef('');
  const doneKeysRef = useRef(new Set());

  useEffect(() => {
    const onHistory = () => setGuestHistoryEpoch((n) => n + 1);
    window.addEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
    return () => window.removeEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
  }, []);

  const requestsKey = useMemo(() => {
    const unique = new Map();
    for (const req of sectionRequests || []) {
      const category = typeof req?.category === 'string' ? req.category.trim() : '';
      const contentType =
        typeof req?.contentType === 'string' ? req.contentType.trim() : '';
      if (!category || !contentType) continue;
      unique.set(musicHomeRecKey(category, contentType), { category, contentType });
    }
    return [...unique.values()]
      .sort((a, b) =>
        musicHomeRecKey(a.category, a.contentType).localeCompare(
          musicHomeRecKey(b.category, b.contentType)
        )
      )
      .map((r) => musicHomeRecKey(r.category, r.contentType))
      .join('|');
  }, [sectionRequests]);

  const requests = useMemo(() => {
    if (!requestsKey) return [];
    return requestsKey.split('|').map((key) => {
      const [category, contentType] = key.split('\0');
      return { category, contentType };
    });
  }, [requestsKey]);

  const scopeKey = `${authReady ? 1 : 0}|${isLoggedIn ? 1 : 0}|${profile?.id || ''}|${guestHistoryEpoch}`;

  useEffect(() => {
    if (fetchedScopeRef.current !== scopeKey) {
      fetchedScopeRef.current = scopeKey;
      doneKeysRef.current = new Set();
      setByKey({});
      setLoadingByKey({});
    }
  }, [scopeKey]);

  useEffect(() => {
    let cancelled = false;
    const retryTimers = [];

    if (!authReady) {
      setIsLoading(requests.length > 0);
      return undefined;
    }

    if (!requests.length) {
      setIsLoading(false);
      return undefined;
    }

    if (isLoggedIn && !profile?.id) {
      setIsLoading(true);
      return undefined;
    }

    const pendingRequests = requests.filter(
      (req) => !doneKeysRef.current.has(musicHomeRecKey(req.category, req.contentType))
    );
    if (!pendingRequests.length) {
      setIsLoading(false);
      return undefined;
    }

    setIsLoading(true);
    setLoadingByKey((prev) => {
      const next = { ...prev };
      pendingRequests.forEach((req) => {
        next[musicHomeRecKey(req.category, req.contentType)] = true;
      });
      return next;
    });

    const guestHistory = isLoggedIn ? null : getListenHistory();

    const applyKey = (key, items) => {
      if (cancelled || !items?.length) return;
      setByKey((prev) => {
        if (prev[key] === items) return prev;
        return { ...prev, [key]: items };
      });
    };

    const markKeyDone = (key) => {
      doneKeysRef.current.add(key);
      if (cancelled) return;
      setLoadingByKey((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    };

    const loadOne = async ({ category, contentType }, attempt = 0) => {
      const key = musicHomeRecKey(category, contentType);
      try {
        const result = await fetchViewerMusicCategoryRecommendations({
          isLoggedIn,
          category,
          contentType,
          limit: HOME_REC_LIMIT,
          lazy: isLoggedIn,
          localHistory: guestHistory ?? undefined,
        });
        if (cancelled) return;

        const items = Array.isArray(result.itemsHydrated) ? result.itemsHydrated : [];
        if (items.length) {
          applyKey(key, items);
          markKeyDone(key);
          if (
            isLoggedIn &&
            attempt === 0 &&
            (result.source === 'cache_stale' || result.queuedRefresh)
          ) {
            const delay = HOME_PENDING_RETRY_DELAYS_MS[0];
            const timer = setTimeout(() => {
              if (!cancelled) void loadOne({ category, contentType }, 1);
            }, delay);
            retryTimers.push(timer);
          }
          return;
        }

        if (!isLoggedIn) {
          markKeyDone(key);
          return;
        }

        const pending =
          result.source === 'pending' || Boolean(result.queuedRefresh);
        if (!pending) {
          markKeyDone(key);
          return;
        }

        const nextAttempt = attempt + 1;
        if (nextAttempt > HOME_PENDING_RETRY_DELAYS_MS.length) {
          markKeyDone(key);
          return;
        }

        const delay =
          HOME_PENDING_RETRY_DELAYS_MS[
            Math.min(attempt, HOME_PENDING_RETRY_DELAYS_MS.length - 1)
          ];
        const timer = setTimeout(() => {
          if (!cancelled) void loadOne({ category, contentType }, nextAttempt);
        }, delay);
        retryTimers.push(timer);
      } catch {
        markKeyDone(key);
      }
    };

    void (async () => {
      await runPool(pendingRequests, HOME_FETCH_CONCURRENCY, (req) => loadOne(req, 0));
      if (!cancelled) setIsLoading(false);
    })();

    return () => {
      cancelled = true;
      retryTimers.forEach((id) => clearTimeout(id));
    };
  }, [authReady, isLoggedIn, profile?.id, scopeKey, requestsKey, requests, guestHistoryEpoch]);

  const isAuthWaiting = !authReady || (isLoggedIn && !profile?.id);
  const hasPendingRequests = requests.some(
    (req) => !doneKeysRef.current.has(musicHomeRecKey(req.category, req.contentType))
  );
  return {
    byKey,
    loadingByKey,
    isLoading: isLoading || hasPendingRequests,
    isAuthWaiting,
  };
}
