import React, { useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { usePagedMusicEndpoint } from '../../hooks/usePagedMusicSections';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import TopMusicChart from '../../Music/TopMusicChart/TopMusicChart';
import './ChanelWeeklyTopMusic.css';

/**
 * Kanal sahifasidagi haftaning top musiqalari.
 * Alohida server-hydrated endpoint (/api/music-recommendations/weekly-top/channel/:channelId?offset=&limit=)
 * orqali yon scroll bilan yuklanadi — allMusic chaqirilmaydi.
 */
const ChanelWeeklyTopMusic = ({ channelId }) => {
  const { t } = useTranslation();
  const channel = String(channelId || '').trim();
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  const visibleCount = useVisibleCount(containerRef, firstCardRef, channel);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => visibleRef.current, []);

  const queryKey = useMemo(
    () => ['channel-weekly-top-music', channel],
    [channel]
  );
  const endpoint = channel
    ? `weekly-top/channel/${encodeURIComponent(channel)}`
    : '';

  const {
    items,
    hasMore,
    remainingSlots,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    error,
    fetchNextPage,
  } = usePagedMusicEndpoint({
    queryKey,
    endpoint,
    enabled: Boolean(channel && visible),
    getLimit,
  });

  const onLoadMore = useCallback(
    (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || 6);
      fetchNextPage(step);
    },
    [fetchNextPage]
  );

  if (!channel) return null;

  const waiting =
    !error &&
    items.length === 0 &&
    (!visible || (!hasLoaded && isLoading));

  return (
    <div ref={sectionRef}>
      <TopMusicChart
        key={channel}
        items={items}
        loading={waiting}
        title={t('music.haftaningTopMusiqalari', 'Haftaning top 10 musiqalari')}
        showTextRank
        className="chanel-weekly-top-music"
        skeletonKey="channel-weekly-top-music"
        serverPaging={{
          containerRef,
          firstCardRef,
          visibleCount,
          remainingSlots,
          hasMore,
          isFetchingNextPage,
          onLoadMore,
        }}
      />
    </div>
  );
};

export default ChanelWeeklyTopMusic;
