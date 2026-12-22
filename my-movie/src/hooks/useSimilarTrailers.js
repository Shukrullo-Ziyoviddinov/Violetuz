import { useCallback, useEffect, useState } from 'react';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchSimilarTrailerWindow } from '../api/similarTrailersApi';
import { GUEST_MOVIE_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';
import { usePagedList } from '../paged-list/usePagedList';

const DEFAULT_PAGE_SIZE = 6;

/**
 * .similar-trailers-list
 * Hisob cookie bilan. Mehmon local tarix bilan. Local hisobga yozilmaydi.
 */
export function useSimilarTrailers({ limit = DEFAULT_PAGE_SIZE } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const [guestEpoch, setGuestEpoch] = useState(0);

  useEffect(() => {
    if (isLoggedIn) return undefined;
    const bump = () => setGuestEpoch((value) => value + 1);
    window.addEventListener(GUEST_MOVIE_HISTORY_CHANGED, bump);
    return () => window.removeEventListener(GUEST_MOVIE_HISTORY_CHANGED, bump);
  }, [isLoggedIn]);

  const ready = authReady && (!isLoggedIn || Boolean(profileId));
  const viewerKey = isLoggedIn ? `account:${profileId || ''}` : `guest:${guestEpoch}`;
  const readLimit = useCallback(() => limit, [limit]);

  const paged = usePagedList({
    queryKey: ['similar-trailers', viewerKey],
    enabled: ready,
    staleTime: 5 * 60_000,
    getLimit: readLimit,
    retry: (count, error) => count < 2 && ![409, 410].includes(error?.status),
    retryDelay: (attemptIndex, error) =>
      error?.status === 429 ? 1500 : Math.min(800 * (attemptIndex + 1), 2500),
    fetchPage: ({ offset, limit: take, signal, version }) =>
      fetchSimilarTrailerWindow({ isLoggedIn, offset, limit: take, version, signal }),
  });

  return {
    ...paged,
    data: paged.items,
    isPending: !ready || (!paged.hasLoaded && paged.isLoading),
  };
}
