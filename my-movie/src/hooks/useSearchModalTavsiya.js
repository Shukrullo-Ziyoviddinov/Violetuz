import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import {
  fetchSearchModalTavsiyaPage,
  fetchChannelSearchTavsiyaPage,
  isHomeFeedCard,
} from '../api/homeFeedApi';
import { getWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';
import { GUEST_MOVIE_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';
import { usePagedList } from '../paged-list/usePagedList';

const historyKeyOf = (history) =>
  (Array.isArray(history) ? history : [])
    .map((row) => `${row?.m ?? ''}:${row?.t ?? ''}:${row?.r ?? ''}`)
    .join(',');

/**
 * Qidiruv modali "Tavsiya etamiz" (.search-modal-tavsiya-list) uchun alohida paged hook.
 * Home ("for-you-feed") keshiga aralashmaydi. Login va guest alohida viewerKey da.
 */
export function useSearchModalTavsiya({ enabled = true, channelId = '', getLimit } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [guestHistory, setGuestHistory] = useState(() => getWatchHistory());
  const channel = String(channelId || '').trim();

  useEffect(() => {
    if (isLoggedIn) return undefined;
    const syncHistory = () => setGuestHistory(getWatchHistory());
    syncHistory();
    window.addEventListener(GUEST_MOVIE_HISTORY_CHANGED, syncHistory);
    return () => window.removeEventListener(GUEST_MOVIE_HISTORY_CHANGED, syncHistory);
  }, [isLoggedIn]);

  const localHistory = isLoggedIn ? undefined : guestHistory;

  const viewerKey = isLoggedIn
    ? `user:${profileId || ''}`
    : `guest:${historyKeyOf(localHistory)}`;
  const ready = authReady && (!isLoggedIn || Boolean(profileId));

  const readLimit = useCallback(() => {
    const requested = Number(getLimit?.() ?? 0);
    return requested > 0 ? Math.floor(requested) : 0;
  }, [getLimit]);

  const queryKey = useMemo(
    () => (channel
      ? ['channel-search-tavsiya', channel, viewerKey]
      : ['search-modal-tavsiya', viewerKey]),
    [channel, viewerKey]
  );

  const canFetch = Boolean(enabled && ready && readLimit() > 0);

  const paged = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: 2 * 60_000,
    autoResetOn409: true,
    getLimit: readLimit,
    fetchPage: async ({ offset, limit, signal, version }) => {
      const page = channel
        ? await fetchChannelSearchTavsiyaPage({
            channelId: channel,
            isLoggedIn,
            localHistory,
            offset,
            limit,
            version,
            signal,
          })
        : await fetchSearchModalTavsiyaPage({
            isLoggedIn,
            localHistory,
            offset,
            limit,
            version,
            signal,
          });
      const hydrated = (Array.isArray(page.movies) ? page.movies : []).filter(isHomeFeedCard);
      return {
        items: hydrated,
        hasMore: page.hasMore,
        nextOffset: page.nextOffset,
        version: page.version,
        loadedAt: Date.now(),
      };
    },
  });

  const items = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const movie of paged.items) {
      if (!movie || movie.id == null) continue;
      const key = String(movie.id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(movie);
    }
    return out;
  }, [paged.items]);

  return {
    items,
    hasMore: paged.hasMore,
    isLoading: Boolean(enabled && (!ready || paged.isLoading)),
    hasLoaded: paged.hasLoaded && ready,
    isFetchingNextPage: paged.isFetchingNextPage,
    fetchNextPage: paged.fetchNextPage,
    error: paged.error,
    refresh: paged.refresh,
  };
}
