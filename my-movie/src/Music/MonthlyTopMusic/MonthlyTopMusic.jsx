import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { usePagedMusicEndpoint } from '../../hooks/usePagedMusicSections';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { monthlyTopRankSrc } from '../../utils/topRankPreview';
import TopMusicChart from '../TopMusicChart/TopMusicChart';

/**
 * Oyning top musiqalari — thin product wrapper.
 * UI: TopMusicChart. Data: usePagedMusicEndpoint('monthly-top').
 */
const MonthlyTopMusic = () => {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['music', 'artists'] : null);
  const { t } = useTranslation();
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => visibleRef.current, []);

  const {
    items,
    hasMore,
    remainingSlots,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
  } = usePagedMusicEndpoint({
    queryKey: ['music-monthly-top'],
    endpoint: 'monthly-top',
    enabled: visible,
    getLimit,
  });

  const onLoadMore = useCallback(
    (limit) => {
      const step = Math.max(1, Number(limit) || visibleRef.current || 6);
      fetchNextPage(step);
    },
    [fetchNextPage]
  );

  return (
    <div ref={sectionRef}>
      <TopMusicChart
        items={items}
        loading={!visible || (!hasLoaded && isLoading)}
        title={t('music.oyningTopMusiqalari', 'Oyning top 10 musiqalari')}
        rankSrc={monthlyTopRankSrc}
        skeletonKey="monthly-top-music"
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

export default MonthlyTopMusic;
