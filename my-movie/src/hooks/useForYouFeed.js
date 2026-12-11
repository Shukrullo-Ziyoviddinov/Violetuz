import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchViewerHomeFeedPage } from '../api/homeFeedApi';
import { fetchCategoryRecommendationWindow } from '../api/recommendationsApi';
import { fetchHomeMovieCards, fetchTopRatedMovieWindow } from '../api/moviesApi';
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
export function useForYouFeed({ enabled = true, maxItems = null, getLimit, preserveOrder = false, category, filters } = {}) {
  const queryClient = useQueryClient();
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [historyEpoch, setHistoryEpoch] = useState(0);
  const checkedQuery = useRef(null);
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
    staleTime: Infinity,
    getLimit: readLimit,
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
        ...(category ? { category, filters } : {}),
        ...(isTopRated ? {
          readCatalog: () => queryClient.getQueryData(['movies']) ??
            queryClient.fetchQuery({ queryKey: ['home-movie-cards'], queryFn: fetchHomeMovieCards, staleTime: 60_000 }),
        } : {}),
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

  useEffect(() => {
    if (!canFetch || preserveOrder || checkedQuery.current === queryKey) return;
    checkedQuery.current = queryKey;
    const updatedAt = queryClient.getQueryState(queryKey)?.data?.pages?.[0]?.loadedAt;
    if (updatedAt && Date.now() - updatedAt >= 60_000) {
      queryClient.resetQueries({ queryKey, exact: true });
    }
  }, [canFetch, preserveOrder, queryClient, queryKey]);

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
    refresh: paged.refresh,
  };
}
