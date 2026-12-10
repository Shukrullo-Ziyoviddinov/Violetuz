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
  const { items, hasMore, hasLoaded, isLoading, isFetchingNextPage, fetchNextPage, error, refresh } =
    useForYouFeed({ category, enabled: visible, maxItems: DEFAULT_LIMIT, getLimit });
  const waiting = !hasLoaded && !error && (!visible || !count || isLoading);
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && hasMore && !error && !isFetchingNextPage && !waiting,
    onLoadMore: () => fetchNextPage(1),
  });

  return (
    <div ref={sectionRef}>
      <Movies
        sectionType={sectionType}
        filteredMovies={items}
        limit={waiting ? count || 1 : DEFAULT_LIMIT}
        headerTitle={headerTitle}
        moreTo={moreTo}
        moreState={{ continueCategory: category }}
        isLoading={waiting}
        showHorizontalScroll
        gridRef={gridRef}
        itemRef={itemRef}
        tailCount={isFetchingNextPage || (hasMore && !error) ? 1 : 0}
        onNearEnd={notifyNearEnd}
      />
      {error && <button type="button" onClick={refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
    </div>
  );
}
