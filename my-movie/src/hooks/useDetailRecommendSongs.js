import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchViewerDetailRecommend } from '../api/detailRecommendApi';
import { useMusicApi } from '../context/MusicApiContext';
import { getListenHistory, musicHistoryKeyOf } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';

const SECTION_BY_CATEGORY = {
  trendMusicData: 'trend',
  discoverMusicData: 'discover-music',
  musicLibraryData: 'music-library',
  musicHubData: 'music-hub',
  bassMusicData: 'bass-music',
  topNasheedsData: 'top-nasheeds',
};

const isVideoPage = (pageType) => {
  const type = String(pageType || '').trim().toLowerCase();
  return type === 'klip' || type === 'clip' || type === 'konsert' || type === 'concert';
};

const isSong = (row) => {
  const type = String(row?.type || 'music').trim().toLowerCase();
  return type === 'music' || type === '';
};

/**
 * Klip va konsert "Tavsiya etilgan musiqalar". Natija faqat qo'shiq.
 * useSimilarSongs va home-feed hooklariga ulanmaydi.
 *
 * @param {{ enabled?: boolean, pageType?: string, pageId?: string|number }} [opts]
 */
export function useDetailRecommendSongs({ enabled = true, pageType, pageId } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const { allMusic, musicLoading } = useMusicApi();
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);

  const pageKey = String(pageId ?? '').trim();
  const typeKey = String(pageType || '').trim();
  const active = Boolean(enabled && isVideoPage(typeKey) && pageKey);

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
  const canFetch = Boolean(active && authReady && (!isLoggedIn || Boolean(profileId)));

  const query = useQuery({
    queryKey: ['music-detail-recommend-songs', typeKey, pageKey, viewerKey],
    enabled: canFetch,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const result = await fetchViewerDetailRecommend({
          pageType: typeKey,
          pageId: pageKey,
          isLoggedIn,
          localHistory,
        });
        return Array.isArray(result.items) ? result.items : [];
      } catch {
        return [];
      }
    },
  });

  const rows = useMemo(
    () => (active && Array.isArray(query.data) ? query.data : []),
    [active, query.data]
  );

  const items = useMemo(() => {
    const byId = new Map(
      (Array.isArray(allMusic) ? allMusic : []).map((track) => [String(track.id), track])
    );
    const songs = [];
    for (const row of rows) {
      if (!isSong(row)) continue;
      const full = byId.get(String(row.id));
      const song = full && isSong(full) ? full : row;
      if (!isSong(song)) continue;
      songs.push({
        ...song,
        sectionId: SECTION_BY_CATEGORY[song.categoryNameMusic] || 'trend',
      });
    }
    return songs;
  }, [allMusic, rows]);

  const queryLoading = active && (!canFetch || query.isPending);

  return {
    items,
    isLoading: queryLoading || (active && musicLoading && items.length === 0),
  };
}
