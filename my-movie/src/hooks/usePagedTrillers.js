import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchTrillerWindow } from '../api/trillersApi';
import { GUEST_MOVIE_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';
import { getWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';
import { getGuestTrillerProgress } from '../utils/localStorage/trillerGuestProgress';
import { usePagedList } from '../paged-list/usePagedList';

export function usePagedTrillers({
  enabled,
  getLimit,
  preserveOrder = false,
  homePriorityRef,
  retry,
  retryDelay,
}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const accountId = useAppSelector(selectProfile)?.id;
  const queryClient = useQueryClient();
  const checkedKey = useRef(null);
  const [historyEpoch, setHistoryEpoch] = useState(0);
  useEffect(() => {
    if (isLoggedIn) return undefined;
    const update = () => setHistoryEpoch((epoch) => epoch + 1);
    window.addEventListener(GUEST_MOVIE_HISTORY_CHANGED, update);
    return () => window.removeEventListener(GUEST_MOVIE_HISTORY_CHANGED, update);
  }, [isLoggedIn]);
  const history = useMemo(() => isLoggedIn ? null : ({
    localHistory: getWatchHistory(),
    videoProgress: getGuestTrillerProgress(),
  }), [isLoggedIn, historyEpoch]);

  const viewer = isLoggedIn ? `account:${accountId || ''}` : `guest:${JSON.stringify(history)}`;
  const queryKey = useMemo(() => ['paged-trillers', viewer], [viewer]);
  const ready = authReady && (!isLoggedIn || Boolean(accountId));
  const canFetch = enabled && ready && getLimit() > 0;
  const page = usePagedList({
    queryKey,
    enabled: canFetch,
    staleTime: Infinity,
    getLimit,
    homePriorityRef,
    retry,
    retryDelay,
    fetchPage: async (options) => ({
      ...await fetchTrillerWindow({ ...options, isLoggedIn, ...(!isLoggedIn ? history : {}) }),
      loadedAt: Date.now(),
    }),
  });
  useEffect(() => {
    if (!canFetch || preserveOrder || checkedKey.current === queryKey) return;
    checkedKey.current = queryKey;
    const loadedAt = queryClient.getQueryData(queryKey)?.pages?.[0]?.loadedAt;
    if (loadedAt && Date.now() - loadedAt >= 60_000) {
      queryClient.resetQueries({ queryKey, exact: true });
    }
  }, [canFetch, preserveOrder, queryClient, queryKey]);

  return { ...page, ready, scrollKey: viewer };
}
