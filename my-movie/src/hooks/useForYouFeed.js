import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchViewerHomeFeedPage } from '../api/homeFeedApi';
import { fetchCategoryRecommendationWindow } from '../api/recommendationsApi';
import { fetchTopRatedMovieWindow } from '../api/moviesApi';
import { getWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';
import { GUEST_MOVIE_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';
import { usePagedList } from '../paged-list/usePagedList';

const historyKeyOf = (history) =>
  (Array.isArray(history) ? history : [])
    .map((row) => `${row?.m ?? ''}:${row?.t ?? ''}:${row?.r ?? ''}`)
    .join(',');

/**
 * Filtrsiz "Siz uchun" lentasi.
 * Home va tavsiya sahifasi bitta keshni o‘qiydi.
 * maxItems berilsa shu ekran o‘sha songacha so‘raydi.
 */
export function useForYouFeed({ enabled = true, maxItems = null, getLimit, preserveOrder = false, category, filters, homePriorityRef } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [historyEpoch, setHistoryEpoch] = useState(0);
  const isTopRated = category === 'topRated';

  useEffect(() => {
    if (isLoggedIn || isTopRated) return undefined;
    const onHistory = () => setHistoryEpoch((value) => value + 1);
    window.addEventListener(GUEST_MOVIE_HISTORY_CHANGED, onHistory);
    return () => window.removeEventListener(GUEST_MOVIE_HISTORY_CHANGED, onHistory);
  }, [isLoggedIn, isTopRated]);

  const localHistory = useMemo(
    () => (isLoggedIn || isTopRated ? undefined : getWatchHistory()),
    [historyEpoch, isLoggedIn, isTopRated]
  );

  const viewerKey = isTopRated ? 'public' : isLoggedIn ? `user:${profileId || ''}` : `guest:${historyKeyOf(localHistory)}`;
  const ready = isTopRated || (authReady && (!isLoggedIn || Boolean(profileId)));

  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    return requested > 0 ? Math.floor(requested) : 0;
  }, [getLimit]);

  const canFetch = Boolean(enabled && ready && readLimit() > 0);
  const filterKey = filters ? JSON.stringify(filters) : '';
  const queryKey = useMemo(
    () => category ? ['category-feed', category, viewerKey, filterKey] : ['for-you-feed', viewerKey],
    [category, viewerKey, filterKey]
  );

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: preserveOrder ? Infinity : 5 * 60_000,
    getLimit: readLimit,
    homePriorityRef,
    fetchPage: async ({ offset, limit, signal, version }) => {
      const fetchPage = isTopRated
        ? fetchTopRatedMovieWindow
        : category ? fetchCategoryRecommendationWindow : fetchViewerHomeFeedPage;
      const page = await fetchPage({
        isLoggedIn,
        localHistory,
        offset,
        limit,
        signal,
        version,
        ...(!category ? { includeGenres: false } : {}),
        ...(category ? { category, filters } : {}),
      });
      return {
        items: page.movies,
        hasMore: page.hasMore,
        nextOffset: page.nextOffset,
        version: page.version,
        loadedAt: Date.now(),
      };
    },
  });

  const capped = maxItems != null && paged.items.length >= maxItems;
  const items = maxItems != null ? paged.items.slice(0, maxItems) : paged.items;

  const fetchNextPage = useCallback((limit) => {
    if (maxItems != null && paged.items.length >= maxItems) return Promise.resolve(undefined);
    const requested = Number(limit ?? readLimit());
    if (!(requested > 0)) return Promise.resolve(undefined);
    const room = maxItems == null
      ? Math.floor(requested)
      : Math.min(Math.floor(requested), maxItems - paged.items.length);
    if (!(room > 0)) return Promise.resolve(undefined);
    return paged.fetchNextPage(room);
  }, [maxItems, paged, readLimit]);

  return {
    scrollKey: JSON.stringify(queryKey),
    items,
    hasMore: capped ? false : paged.hasMore,
    isLoading: Boolean(enabled && (!ready || paged.isLoading)),
    hasLoaded: paged.hasLoaded && ready,
    isFetchingNextPage: paged.isFetchingNextPage,
    fetchNextPage,
    error: paged.error,
    refresh: isTopRated
      ? () => paged.retry(maxItems == null ? Infinity : maxItems - paged.items.length)
      : paged.refresh,
  };
}
