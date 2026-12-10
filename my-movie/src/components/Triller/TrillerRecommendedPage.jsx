import React, { useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePagedTrillers } from '../../hooks/usePagedTrillers';
import { useVisibleScreen } from '../../paged-list/useVisibleCount';
import { measureVisibleGridEnd } from '../../paged-list/visibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import TrillerCard, { TrillerCardSkeleton } from './TrillerCard';
import '../../pages/RecommendedPage.css';
import './TrillerSection.css';
import './TrillerRecommendedPage.css';

export default function TrillerRecommendedPage() {
  const { t } = useTranslation();
  const { state } = useLocation();
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const requested = useRef(0);
  const count = useVisibleScreen(gridRef, itemRef);
  const getLimit = useCallback(() => Math.min(40, count), [count]);
  const { items, hasLoaded, hasMore, isLoading, isFetchingNextPage, error, fetchNextPage, refresh } =
    usePagedTrillers({ enabled: true, getLimit, preserveOrder: state?.continueTrillers === true });
  const waiting = !hasLoaded && !error;
  const loadingCount = waiting ? getLimit() || 1 : isFetchingNextPage ? requested.current : 0;
  const canLoad = hasMore && !waiting && !error && !isFetchingNextPage && count > 0;
  const { sentinelRef } = useLoadMoreTrigger({
    enabled: canLoad,
    rootMargin: '0px',
    watch: items.length,
    onLoadMore: () => {
      const end = measureVisibleGridEnd(gridRef.current, itemRef.current, items.length, window.innerHeight);
      requested.current = Math.min(getLimit(), Math.max(1, end - items.length));
      if (requested.current > 0) fetchNextPage(requested.current);
    },
  });
  return <div className="recommended-page triller-recommended-page">
    <div className="triller-section-container">
      <h1 className="triller-section-title">Parda ortida</h1>
      <div className="triller-recommended-grid" ref={gridRef} aria-busy={waiting || isFetchingNextPage || undefined}>
        {items.map((item, index) => (
          <div key={item.id} ref={index === 0 ? itemRef : undefined}><TrillerCard triller={item} /></div>
        ))}
        {Array.from({ length: loadingCount }, (_, index) => (
          <div key={`loading-${index}`} ref={waiting && index === 0 ? itemRef : undefined}><TrillerCardSkeleton /></div>
        ))}
        {hasMore && <div className="triller-recommended-sentinel" ref={sentinelRef} aria-hidden="true" />}
      </div>
      {hasLoaded && !error && !items.length && <p>{t('trillerRecommendations.empty', { defaultValue: 'Hozircha videolar yo‘q.' })}</p>}
      {error && <div role="alert">
        <p>{t('trillerRecommendations.error', { defaultValue: 'Videolarni yuklab bo‘lmadi.' })}</p>
        <button type="button" onClick={refresh} disabled={isLoading || isFetchingNextPage}>
          {t('trillerRecommendations.retry', { defaultValue: 'Qayta urinish' })}
        </button>
      </div>}
    </div>
  </div>;
}
