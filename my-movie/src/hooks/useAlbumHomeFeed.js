import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchViewerAlbumHomeFeed } from '../api/albumHomeFeedApi';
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
