import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { usePagedList } from '../paged-list/usePagedList';
import {
  fetchPagedMusicRecommendationList,
  fetchPagedViewerMusicCategoryRecommendations,
} from '../api/musicRecommendationsApi';
import {
  fetchPagedPublicArtists,
  fetchPagedViewerRecommendedArtists,
} from '../api/recommendedArtistsApi';
import { fetchPagedSimilarMusicItems } from '../api/musicSimilarApi';
import { fetchPagedViewerDetailRecommend } from '../api/detailRecommendApi';
import { getListenHistory, musicHistoryKeyOf } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';
import { useOptionalMusicApi } from '../context/MusicApiContext';

const STALE_MS = 5 * 60_000;

function useMusicViewerState() {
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
  const canAuthFetch = Boolean(authReady && (!isLoggedIn || Boolean(profileId)));

  return { authReady, isLoggedIn, profileId, localHistory, viewerKey, canAuthFetch };
}

/**
 * Shared wrapper around usePagedList that:
 * 1) Waits until getLimit() > 0 before firing (prevents caching empty 0-limit page while measuring DOM).
 * 2) Applies maxItems cap outside usePagedList so Home (maxItems: 10) and MorePage/Detail (maxItems: null)
 *    can safely share the exact same React Query infinite cache.
 */
function useCappedPagedList({
  queryKey,
  enabled = true,
  ready = true,
  maxItems = null,
  getLimit,
  fetchPage,
  scrollKey,
}) {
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

  const musicApi = useOptionalMusicApi();
  const registerArtists = musicApi?.registerArtists;

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: STALE_MS,
    getLimit: readLimit,
    autoResetOn409: true,
    fetchPage: async (args) => {
      const res = await fetchPage(args);
      if (Array.isArray(res?.artists) && res.artists.length && registerArtists) {
        registerArtists(res.artists);
      }
      return res;
    },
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
      scrollKey,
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
      scrollKey,
    };
  }

  return {
    ...paged,
    items,
    hasMore: effectiveHasMore,
    remainingSlots,
    fetchNextPage,
    scrollKey,
  };
}

/**
 * Public music recommendation list with server offset/limit pagination.
 */
export function usePagedMusicEndpoint({
  queryKey,
  endpoint,
  enabled = true,
  maxItems = null,
  totalLimit = null,
  getLimit,
} = {}) {
  const key = useMemo(() => [...(queryKey || ['music-rec']), 'paged'], [queryKey]);
  return useCappedPagedList({
    queryKey: key,
    enabled: Boolean(enabled && endpoint),
    maxItems,
    getLimit,
    scrollKey: endpoint,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedMusicRecommendationList(endpoint, {
        offset,
        limit,
        totalLimit,
        version,
        signal,
      }),
  });
}

/**
 * Public artist ranking list with server offset/limit pagination.
 */
export function usePagedArtistEndpoint({
  queryKey,
  endpoint,
  enabled = true,
  maxItems = null,
  totalLimit = null,
  getLimit,
} = {}) {
  const key = useMemo(() => [...(queryKey || ['music-artists']), 'paged'], [queryKey]);
  return useCappedPagedList({
    queryKey: key,
    enabled: Boolean(enabled && endpoint),
    maxItems,
    getLimit,
    scrollKey: endpoint,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedPublicArtists(endpoint, {
        offset,
        limit,
        totalLimit,
        version,
        signal,
      }),
  });
}

/**
 * Personalized recommended artists with server offset/limit pagination.
 */
export function usePagedRecommendedArtists({
  enabled = true,
  maxItems = null,
  totalLimit = 40,
  includeTrending = false,
  getLimit,
} = {}) {
  const { isLoggedIn, localHistory, viewerKey, canAuthFetch } = useMusicViewerState();
  const queryKey = useMemo(
    () => [
      'music-recommended-artists',
      'paged',
      includeTrending ? 'blended' : 'personal',
      viewerKey,
    ],
    [includeTrending, viewerKey]
  );

  return useCappedPagedList({
    queryKey,
    enabled,
    ready: canAuthFetch,
    maxItems,
    getLimit,
    scrollKey: `${includeTrending ? 'blended' : 'personal'}:${viewerKey}`,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedViewerRecommendedArtists({
        isLoggedIn,
        localHistory,
        offset,
        limit,
        totalLimit,
        includeTrending,
        version,
        signal,
      }),
  });
}

/**
 * Category + contentType music recommendation section with server offset/limit pagination.
 */
export function usePagedMusicCategory({
  category,
  contentType,
  enabled = true,
  maxItems = null,
  totalLimit = 120,
  getLimit,
} = {}) {
  const { isLoggedIn, localHistory, viewerKey, canAuthFetch } = useMusicViewerState();
  const queryKey = useMemo(
    () => ['music-home-cat-rec', 'paged', String(category || ''), String(contentType || ''), viewerKey],
    [category, contentType, viewerKey]
  );

  return useCappedPagedList({
    queryKey,
    enabled: Boolean(enabled && category && contentType),
    ready: canAuthFetch,
    maxItems,
    getLimit,
    scrollKey: `${String(category || '')}:${String(contentType || '')}:${viewerKey}`,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedViewerMusicCategoryRecommendations({
        category,
        contentType,
        isLoggedIn,
        localHistory,
        offset,
        limit,
        totalLimit,
        version,
        hydrate: false,
        lazy: false,
        signal,
      }),
  });
}

/**
 * Similar music/clip/album items with server offset/limit pagination.
 */
export function usePagedSimilarMusic({
  id,
  type = 'music',
  enabled = true,
  maxItems = null,
  totalLimit = null,
  getLimit,
} = {}) {
  const sourceId = id == null ? '' : String(id).trim();
  const normalizedType = String(type || 'music').trim().toLowerCase();
  const queryKey = useMemo(
    () => ['music-similar', 'paged', normalizedType, sourceId],
    [normalizedType, sourceId]
  );

  return useCappedPagedList({
    queryKey,
    enabled: Boolean(enabled && sourceId),
    maxItems,
    getLimit,
    scrollKey: `${normalizedType}:${sourceId}`,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedSimilarMusicItems(sourceId, {
        type: normalizedType,
        offset,
        limit,
        totalLimit,
        version,
        signal,
      }),
  });
}

/**
 * Detail recommend (songs for video page, clips for music/album page) with server pagination.
 */
export function usePagedDetailRecommend({
  pageType,
  pageId,
  expectedResultType = 'music',
  enabled = true,
  maxItems = null,
  getLimit,
} = {}) {
  const { isLoggedIn, localHistory, viewerKey, canAuthFetch } = useMusicViewerState();
  const typeKey = String(pageType || '').trim();
  const idKey = String(pageId ?? '').trim();
  const queryKey = useMemo(
    () => ['music-detail-recommend', 'paged', expectedResultType, typeKey, idKey, viewerKey],
    [expectedResultType, idKey, typeKey, viewerKey]
  );

  return useCappedPagedList({
    queryKey,
    enabled: Boolean(enabled && typeKey && idKey),
    ready: canAuthFetch,
    maxItems,
    getLimit,
    scrollKey: `${expectedResultType}:${typeKey}:${idKey}:${viewerKey}`,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedViewerDetailRecommend({
        pageType: typeKey,
        pageId: idKey,
        expectedResultType,
        isLoggedIn,
        localHistory,
        offset,
        limit,
        version,
        signal,
      }),
  });
}
