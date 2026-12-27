import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectIsLoggedIn, selectAuthReady, selectProfile } from '../store/slices/userSlice';
import { fetchViewerRecommendedActors } from '../api/recommendedActorsApi';
import { getWatchHistory } from '../utils/localStorage/guestHistory/movieGuestHistory';
import { GUEST_MOVIE_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';

const historyKeyOf = (history) =>
  (Array.isArray(history) ? history : [])
    .map((row) => `${row?.m ?? ''}:${row?.t ?? ''}:${row?.r ?? ''}`)
    .join(',');

/**
 * RecommendedActors tartibi (distinct watched-movie score).
 *  - Login → GET (o‘zgarmagan path)
 *  - Guest → POST /guest + violet_guest_movies_v1
 * Empty / xato → null (UI trending bilan to‘ldiradi).
 *
 * @returns {{ ranked: Array<{ actorId: string, score: number }>|null, loading: boolean }}
 */
export function useRecommendedActorsRanking() {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profile = useAppSelector(selectProfile);
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);

  useEffect(() => {
    const onHistory = () => setGuestHistoryEpoch((n) => n + 1);
    window.addEventListener(GUEST_MOVIE_HISTORY_CHANGED, onHistory);
    return () => window.removeEventListener(GUEST_MOVIE_HISTORY_CHANGED, onHistory);
  }, []);

  const localHistory = useMemo(
    () => (isLoggedIn ? undefined : getWatchHistory()),
    [guestHistoryEpoch, isLoggedIn]
  );

  const ready = Boolean(authReady && (!isLoggedIn || profile?.id));
  const viewerKey = isLoggedIn
    ? `user:${profile?.id || ''}`
    : `guest:${historyKeyOf(localHistory)}`;

  const query = useQuery({
    queryKey: ['movie-recommended-actors', viewerKey],
    enabled: ready,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: ({ signal }) =>
      fetchViewerRecommendedActors({
        isLoggedIn,
        limit: 40,
        localHistory,
        signal,
      }),
  });

  const list = Array.isArray(query.data?.actors) ? query.data.actors : [];
  const ranked = list.length ? list : null;
  const loading = !ready || query.isPending;

  return { ranked, loading };
}
