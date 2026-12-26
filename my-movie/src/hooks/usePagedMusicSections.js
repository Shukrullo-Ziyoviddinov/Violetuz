import { useEffect, useMemo, useState } from 'react';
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
  return usePagedList({
    queryKey: key,
    enabled: Boolean(enabled && endpoint),
    maxItems,
    staleTime: STALE_MS,
    getLimit,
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
  return usePagedList({
    queryKey: key,
    enabled: Boolean(enabled && endpoint),
    maxItems,
    staleTime: STALE_MS,
    getLimit,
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
  getLimit,
} = {}) {
  const { isLoggedIn, localHistory, viewerKey, canAuthFetch } = useMusicViewerState();
  const canFetch = Boolean(enabled && canAuthFetch);
  const queryKey = useMemo(
    () => ['music-recommended-artists', 'paged', viewerKey],
    [viewerKey]
  );

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    maxItems,
    staleTime: STALE_MS,
    getLimit,
    fetchPage: ({ offset, limit, version, signal }) =>
      fetchPagedViewerRecommendedArtists({
        isLoggedIn,
        localHistory,
        offset,
        limit,
        totalLimit,
        version,
        signal,
      }),
  });

  if (!enabled) {
    return { ...paged, items: [], hasMore: false, isLoading: false, hasLoaded: false, scrollKey: viewerKey };
  }
  if (!canFetch) {
    return { ...paged, items: [], hasMore: false, isLoading: true, hasLoaded: false, scrollKey: viewerKey };
  }
  return { ...paged, scrollKey: viewerKey };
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
  const canFetch = Boolean(enabled && category && contentType && canAuthFetch);
  const queryKey = useMemo(
    () => ['music-home-cat-rec', 'paged', String(category || ''), String(contentType || ''), viewerKey],
    [category, contentType, viewerKey]
  );

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    maxItems,
    staleTime: STALE_MS,
    getLimit,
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
        lazy: true,
        signal,
      }),
  });

  if (!enabled) {
    return { ...paged, items: [], hasMore: false, isLoading: false, hasLoaded: false, scrollKey: viewerKey };
  }
  if (!canFetch) {
    return { ...paged, items: [], hasMore: false, isLoading: true, hasLoaded: false, scrollKey: viewerKey };
  }
  return { ...paged, scrollKey: viewerKey };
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

  return usePagedList({
    queryKey,
    enabled: Boolean(enabled && sourceId),
    maxItems,
    staleTime: STALE_MS,
    getLimit,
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
  const canFetch = Boolean(enabled && typeKey && idKey && canAuthFetch);
  const queryKey = useMemo(
    () => ['music-detail-recommend', 'paged', expectedResultType, typeKey, idKey, viewerKey],
    [expectedResultType, idKey, typeKey, viewerKey]
  );

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    maxItems,
    staleTime: STALE_MS,
    getLimit,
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

  if (!enabled) {
    return { ...paged, items: [], hasMore: false, isLoading: false, hasLoaded: false, scrollKey: viewerKey };
  }
  if (!canFetch) {
    return { ...paged, items: [], hasMore: false, isLoading: true, hasLoaded: false, scrollKey: viewerKey };
  }
  return { ...paged, scrollKey: viewerKey };
}
