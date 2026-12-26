import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectIsLoggedIn, selectAuthReady, selectProfile } from '../store/slices/userSlice';
import { fetchViewerRecommendedArtists } from '../api/recommendedArtistsApi';
import { getListenHistory, musicHistoryKeyOf } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';

/**
 * RecommendedArtists tartibi (distinct content-key score).
 *  - Login → GET (o‘zgarmagan path)
 *  - Guest → POST /guest + violet_guest_music_v1
 * Empty / xato → null (UI trending bilan to‘ldiradi).
 *
 * @returns {{ ranked: Array<{ artistId: string, score: number }>|null, loading: boolean }}
 */
export function useRecommendedArtistsRanking(enabled = true) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profile = useAppSelector(selectProfile);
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
    ? `user:${profile?.id || ''}`
    : `guest:${musicHistoryKeyOf(localHistory)}`;
  const canFetch = Boolean(enabled && authReady && (!isLoggedIn || Boolean(profile?.id)));

  const query = useQuery({
    queryKey: ['music-recommended-artists', viewerKey],
    enabled: canFetch,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const data = await fetchViewerRecommendedArtists({
          isLoggedIn,
          limit: 40,
          localHistory,
        });
        const list = Array.isArray(data?.artists) ? data.artists : [];
        return list.length ? list : null;
      } catch {
        return null;
      }
    },
  });

  if (!enabled) return { ranked: null, loading: true };
  if (!canFetch) return { ranked: null, loading: true };

  return {
    ranked: query.data ?? null,
    loading: query.isPending,
  };
}
