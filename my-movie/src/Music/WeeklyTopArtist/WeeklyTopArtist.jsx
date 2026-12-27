import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { usePagedArtistEndpoint } from '../../hooks/usePagedMusicSections';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { topRankSrc } from '../../utils/topRankPreview';
import TopArtistsCarousel from '../TopArtistsCarousel/TopArtistsCarousel';

/**
 * Haftaning Top-10 artistlari — thin product wrapper.
 * UI: TopArtistsCarousel. Data: usePagedArtistEndpoint('weekly-top').
 */
const WeeklyTopArtist = () => {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['artists'] : null);
  const { t } = useTranslation();
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => Math.min(visibleRef.current, 10), []);

  const {
    items,
    hasMore,
    remainingSlots,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
  } = usePagedArtistEndpoint({
    queryKey: ['music-weekly-top-artists', 10],
    endpoint: 'weekly-top',
    enabled: visible,
    maxItems: 10,
    totalLimit: 10,
    getLimit,
  });

  const onLoadMore = useCallback(
    (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || 8);
      fetchNextPage(step);
    },
    [fetchNextPage]
  );

  return (
    <div ref={sectionRef}>
      <TopArtistsCarousel
        title={t('music.haftaningTopArtistlari', 'Haftaning top 10 artistlari')}
        items={items}
        loading={!visible || (!hasLoaded && isLoading)}
        rankSrc={topRankSrc}
        skeletonKey="weekly-top-artist"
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

export default WeeklyTopArtist;
