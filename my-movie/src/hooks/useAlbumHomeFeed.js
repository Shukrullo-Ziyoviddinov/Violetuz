import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import {
  fetchViewerAlbumHomeFeed,
  fetchPagedViewerAlbumHomeFeed,
} from '../api/albumHomeFeedApi';
import { usePagedList } from '../paged-list/usePagedList';
import { getListenHistory, musicHistoryKeyOf } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';

/**
 * Login: cookie. Mehmon: albom localHistory.
 * useMusicHomeFeed va bo'lim tavsiya hookiga ulanmaydi.
 *
 * @param {{ enabled?: boolean }} [opts]
 */
export function useAlbumHomeFeed({ enabled = true } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);

  useEffect(() => {
    const onHistory = () => setGuestHistoryEpoch((n) => n + 1);
    window.addEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
    return () => window.removeEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
  }, []);

  const localHistory = useMemo(
    () => (isLoggedIn ? undefined : getListenHistory()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLoggedIn, guestHistoryEpoch]
  );
  const viewerKey = isLoggedIn
    ? `user:${profileId || ''}`
    : `guest:${musicHistoryKeyOf(localHistory)}`;
  const canFetch = Boolean(enabled && authReady && (!isLoggedIn || Boolean(profileId)));

  const query = useQuery({
    queryKey: ['music-album-home-feed', viewerKey],
    enabled: canFetch,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const result = await fetchViewerAlbumHomeFeed({ isLoggedIn, localHistory });
        return Array.isArray(result.albums) ? result.albums : [];
      } catch {
        return [];
      }
    },
  });

  if (!enabled) return { items: [], isLoading: false };
  if (!canFetch) return { items: [], isLoading: true };

  return {
    items: Array.isArray(query.data) ? query.data : [],
    isLoading: query.isPending,
  };
}

/**
 * Sahifalangan "Siz uchun albomlar" (yon scroll uchun).
 * MAX_ACTIVE = 6 navbatisiz, React Query infinite cache bilan.
 */
export function usePagedAlbumHomeFeed({
  enabled = true,
  maxItems = null,
  getLimit,
} = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);

  useEffect(() => {
    const onHistory = () => setGuestHistoryEpoch((n) => n + 1);
    window.addEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
    return () => window.removeEventListener(GUEST_MUSIC_HISTORY_CHANGED, onHistory);
  }, []);

  const localHistory = useMemo(
    () => (isLoggedIn ? undefined : getListenHistory()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLoggedIn, guestHistoryEpoch]
  );
  const viewerKey = isLoggedIn
    ? `user:${profileId || ''}`
    : `guest:${musicHistoryKeyOf(localHistory)}`;
  const ready = Boolean(authReady && (!isLoggedIn || Boolean(profileId)));
  const lastLimitRef = useRef(0);
  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    if (requested > 0) {
      const floored = Math.floor(requested);
      lastLimitRef.current = floored;
      return floored;
    }
    return lastLimitRef.current;
  }, [getLimit]);
  const limitReady = readLimit() > 0;
  const canFetch = Boolean(enabled && ready && limitReady);
  const queryKey = useMemo(
    () => ['music-album-home-feed', 'paged', viewerKey],
    [viewerKey]
  );

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: 5 * 60_000,
    getLimit: readLimit,
    autoResetOn409: true,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedViewerAlbumHomeFeed({
        isLoggedIn,
        localHistory,
        offset,
        limit,
        version,
        signal,
      }),
  });

  const capped = maxItems != null && paged.items.length >= maxItems;
  const items = maxItems != null ? paged.items.slice(0, maxItems) : paged.items;
  const effectiveHasMore = capped ? false : paged.hasMore;
  const rawTotal = paged.lastPage?.total;
  const serverTotal = rawTotal != null && Number.isFinite(Number(rawTotal)) ? Number(rawTotal) : null;
  const loadedRaw = Number(paged.lastPage?.nextOffset ?? paged.items.length) || paged.items.length;
  const effectiveTotal =
    serverTotal != null
      ? (maxItems != null ? Math.min(maxItems, serverTotal) : serverTotal)
      : maxItems;
  const remainingSlots = !effectiveHasMore
    ? 0
    : effectiveTotal != null
      ? Math.max(0, effectiveTotal - loadedRaw)
      : 1;

  const fetchNextPage = useCallback(
    (limit) => {
      if (maxItems != null && paged.items.length >= maxItems) {
        return Promise.resolve(undefined);
      }
      const requested = Math.max(Number(limit) || 0, readLimit());
      if (!(requested > 0)) return Promise.resolve(undefined);
      const room =
        maxItems == null
          ? Math.floor(requested)
          : Math.min(Math.floor(requested), maxItems - paged.items.length);
      if (!(room > 0)) return Promise.resolve(undefined);
      return paged.fetchNextPage(room);
    },
    [maxItems, paged, readLimit]
  );

  if (!enabled) {
    return {
      ...paged,
      items: [],
      hasMore: false,
      remainingSlots: 0,
      isLoading: false,
      hasLoaded: false,
      fetchNextPage,
      scrollKey: viewerKey,
    };
  }
  if (!ready || !limitReady) {
    return {
      ...paged,
      items,
      hasMore: effectiveHasMore,
      remainingSlots,
      isLoading: !paged.hasLoaded,
      hasLoaded: Boolean(paged.hasLoaded && ready),
      fetchNextPage,
      scrollKey: viewerKey,
    };
  }

  return {
    ...paged,
    items,
    hasMore: effectiveHasMore,
    remainingSlots,
    fetchNextPage,
    scrollKey: viewerKey,
  };
}
