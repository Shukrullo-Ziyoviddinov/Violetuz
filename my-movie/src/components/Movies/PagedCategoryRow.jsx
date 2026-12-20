import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useForYouFeed } from '../../hooks/useForYouFeed';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import { DEFAULT_LIMIT } from '../ShowMoreButton/ShowMoreButton';
import Movies from './Movies';

export default function PagedCategoryRow({ category, sectionType, headerTitle, moreTo }) {
  const { t } = useTranslation();
  const sectionRef = useRef(null);
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const visible = useSectionInView(sectionRef);
  const count = useVisibleCount(gridRef, itemRef);
  const getLimit = useCallback(() => Math.min(count, DEFAULT_LIMIT), [count]);
  const { scrollKey, items, hasMore, hasLoaded, isLoading, isFetchingNextPage, fetchNextPage, error, refresh } =
    useForYouFeed({ category, enabled: visible, maxItems: DEFAULT_LIMIT, getLimit, homePriorityRef: sectionRef });
  const waiting = !hasLoaded && !error && (!visible || !count || isLoading);
  const skeletonCount = count ? Math.min(count, DEFAULT_LIMIT) : 1;
  const initialTail = visible && count ? DEFAULT_LIMIT - skeletonCount : 0;
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && hasMore && !error && !isFetchingNextPage && !waiting,
    onLoadMore: (slots) => fetchNextPage(slots),
  });

  return (
    <div ref={sectionRef}>
      <Movies
        sectionType={sectionType}
        filteredMovies={items}
        limit={waiting ? skeletonCount : DEFAULT_LIMIT}
        headerTitle={headerTitle}
        moreTo={moreTo}
        moreState={{ continueCategory: category }}
        isLoading={waiting}
        showHorizontalScroll
        gridRef={gridRef}
        itemRef={itemRef}
        tailCount={waiting ? initialTail : hasMore && !error ? DEFAULT_LIMIT - items.length : 0}
        onVisibleSlots={notifyNearEnd}
        scrollKey={scrollKey}
      />
      {error && (
        <div role="alert">
          {category === 'topRated' && (error.status === 409
            ? t('movies.recommendationsChanged', 'Tavsiyalar yangilandi.')
            : t('trailerFeed.error', 'Tavsiyalarni yuklab bo‘lmadi.'))}
          {' '}<button type="button" onClick={refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>
        </div>
      )}
    </div>
  );
}
