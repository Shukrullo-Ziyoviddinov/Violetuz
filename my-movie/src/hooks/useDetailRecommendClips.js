import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector } from '../store/hooks';
import { selectAuthReady, selectIsLoggedIn, selectProfile } from '../store/slices/userSlice';
import { fetchViewerDetailClips } from '../api/detailRecommendApi';
import { useMusicApi } from '../context/MusicApiContext';
import { getListenHistory, musicHistoryKeyOf } from '../utils/localStorage/guestHistory/musicGuestHistory';
import { GUEST_MUSIC_HISTORY_CHANGED } from '../utils/localStorage/guestHistory/events';

const SECTION_BY_CATEGORY = {
  trendClipsData: 'trend-clips',
  visualBeatsData: 'visual-beats',
  loveAndDesireData: 'sevgi-va-ichq',
  trendVideosData: 'trend-videos',
  stageCreationData: 'sahnadagi-ijod',
  liveStagesData: 'live-stages',
};

const isMusicOrAlbumPage = (pageType) => {
  const type = String(pageType || '').trim().toLowerCase();
  return type === 'music' || type === 'musicalbom' || type === 'album' || type === 'music_album';
};

const isClip = (row) => {
  const type = String(row?.type || '').trim().toLowerCase();
  return type === 'klip' || type === 'clip';
};

/**
 * Musiqa va albom "Tavsiya etilgan kliplar". Natija faqat klip.
 * Konsert bu qatorga kirmaydi. useRecommendedClips ga ulanmaydi.
 *
 * @param {{ enabled?: boolean, pageType?: string, pageId?: string|number }} [opts]
 */
export function useDetailRecommendClips({ enabled = true, pageType, pageId } = {}) {
  const authReady = useAppSelector(selectAuthReady);
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const profileId = useAppSelector(selectProfile)?.id;
  const { allClips, clipsLoading } = useMusicApi();
  const [guestHistoryEpoch, setGuestHistoryEpoch] = useState(0);

  const pageKey = String(pageId ?? '').trim();
  const typeKey = String(pageType || '').trim();
  const active = Boolean(enabled && isMusicOrAlbumPage(typeKey) && pageKey);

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
    queryKey: ['music-detail-recommend-clips', typeKey, pageKey, viewerKey],
    enabled: canFetch,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      try {
        const result = await fetchViewerDetailClips({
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
      (Array.isArray(allClips) ? allClips : [])
        .filter(isClip)
        .map((clip) => [String(clip.id), clip])
    );
    const clips = [];
    for (const row of rows) {
      if (!isClip(row)) continue;
      const full = byId.get(String(row.id));
      const clip = full && isClip(full) ? full : row;
      if (!isClip(clip)) continue;
      clips.push({
        ...clip,
        sectionId: SECTION_BY_CATEGORY[clip.categoryNameMusic] || 'trend-clips',
      });
    }
    return clips;
  }, [allClips, rows]);

  const queryLoading = active && (!canFetch || query.isPending);

  return {
    items,
    isLoading: queryLoading || (active && clipsLoading && items.length === 0),
  };
};
