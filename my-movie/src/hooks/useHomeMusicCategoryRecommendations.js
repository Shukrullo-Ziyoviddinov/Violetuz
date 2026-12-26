import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectIsLoggedIn, selectAuthReady, selectProfile } from '../store/slices/userSlice';
import { fetchViewerMusicCategoryRecommendations } from '../api/musicRecommendationsApi';
import { getListenHistory, musicHistoryKeyOf } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';

/** Music Home carousel uchun yetarli */
const HOME_REC_LIMIT = 40;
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

const waitWithAbort = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason || new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

/**
 * Music Home / detail rails:
 *  - Login → GET (lazy + SWR) — o‘zgarmagan
 *  - Guest → POST /guest (localHistory bo‘sh → trending; bor → blend)
 *  - React Query keshida sahifalararo saqlanadi (MAX_ACTIVE navbatisiz).
 *
 * @param {Array<{ category: string, contentType: string }>} sectionRequests
 */
export function useHomeMusicCategoryRecommendations(sectionRequests = []) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profile = useAppSelector(selectProfile);
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);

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

  const isAuthWaiting = !authReady || (isLoggedIn && !profile?.id);
  const canFetch = !isAuthWaiting;
  const localHistory = useMemo(
    () => (isLoggedIn ? undefined : getListenHistory()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLoggedIn, guestHistoryEpoch]
  );
  const viewerKey = isLoggedIn
    ? `user:${profile?.id || ''}`
    : `guest:${musicHistoryKeyOf(localHistory)}`;

  const queries = useQueries({
    queries: requests.map(({ category, contentType }) => ({
      queryKey: ['music-home-rec', viewerKey, category, contentType],
      enabled: canFetch,
      staleTime: 5 * 60_000,
      retry: 1,
      queryFn: async ({ signal }) => {
        const guestHistory = isLoggedIn ? null : localHistory;
        for (let attempt = 0; attempt <= HOME_PENDING_RETRY_DELAYS_MS.length; attempt += 1) {
          if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
          try {
            const result = await fetchViewerMusicCategoryRecommendations({
              isLoggedIn,
              category,
              contentType,
              limit: HOME_REC_LIMIT,
              lazy: isLoggedIn,
              localHistory: guestHistory ?? undefined,
            });
            const items = Array.isArray(result.itemsHydrated) ? result.itemsHydrated : [];
            if (items.length) return items;
            if (!isLoggedIn) return [];
            const pending = result.source === 'pending' || Boolean(result.queuedRefresh);
            if (!pending || attempt >= HOME_PENDING_RETRY_DELAYS_MS.length) return [];
            const delay = HOME_PENDING_RETRY_DELAYS_MS[attempt];
            await waitWithAbort(delay, signal);
          } catch (err) {
            if (err?.name === 'AbortError') throw err;
            return [];
          }
        }
        return [];
      },
    })),
  });

  return useMemo(() => {
    const byKey = {};
    const loadingByKey = {};
    let anyLoading = false;

    requests.forEach(({ category, contentType }, index) => {
      const key = musicHomeRecKey(category, contentType);
      const q = queries[index];
      const items = Array.isArray(q?.data) ? q.data : [];
      if (items.length) {
        byKey[key] = items;
      }
      const keyLoading = isAuthWaiting || Boolean(q?.isPending);
      if (keyLoading) {
        loadingByKey[key] = true;
        anyLoading = true;
      }
    });

    return {
      byKey,
      loadingByKey,
      isLoading: anyLoading,
      isAuthWaiting,
    };
  }, [requests, queries, isAuthWaiting]);
}
