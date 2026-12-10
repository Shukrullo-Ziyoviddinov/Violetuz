import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useTrailerFeed } from './TrailerFeedContext';
import { useLoadMoreTrigger } from '../paged-list/useLoadMoreTrigger';
import { useVisibleScreen } from '../paged-list/useVisibleCount';
import { measureVisibleGridEnd } from '../paged-list/visibleCount';
import TrailerHomeCard, { TrailerHomeCardSkeleton } from './TrailerHomeCard';
import '../pages/RecommendedPage.css';
import './TrailerRecommendedPage.css';

export default function TrailerRecommendedPage() {
  const { t } = useTranslation();
  const { items, ready, loading, pendingCount, error, hasMore, loadMore, refresh, setInitialLimit } = useTrailerFeed();
  const gridRef = useRef(null);
  const itemRef = useRef(null);
  const count = useVisibleScreen(gridRef, itemRef, ready);
  useEffect(() => {
    if (count > 0) setInitialLimit((previous) => previous || count);
  }, [count, setInitialLimit]);
  useEffect(() => () => setInitialLimit(0), [setInitialLimit]);
  const canLoadMore = hasMore && !loading && !error && count > 0;
  const { sentinelRef } = useLoadMoreTrigger({
    enabled: canLoadMore,
    rootMargin: '0px',
    watch: items.length,
    onLoadMore: () => {
      const end = measureVisibleGridEnd(gridRef.current, itemRef.current, items.length, window.innerHeight);
      const limit = Math.min(count, Math.max(1, end - items.length));
      if (limit > 0) loadMore(limit);
    },
  });
  return <div className="recommended-page trailer-recommended-page">
    <h1>{t('homeTrailers', { defaultValue: 'Treylerlar' })}</h1>
    <div className="trailer-recommended-grid" ref={gridRef} aria-busy={loading}>
      {items.map((item, index) => <div key={item.key} ref={index === 0 ? itemRef : undefined}><TrailerHomeCard item={item} /></div>)}
      {loading && !error && Array.from({ length: ready ? pendingCount : count || 1 }, (_, index) => (
        <div key={`loading-${index}`} ref={!items.length && index === 0 ? itemRef : undefined}><TrailerHomeCardSkeleton /></div>
      ))}
      {canLoadMore && <div className="trailer-recommended-sentinel" ref={sentinelRef} aria-hidden="true" />}
    </div>
    {ready && !items.length && !error && <p>{t('trailerFeed.empty', { defaultValue: 'Hozircha tavsiyalar yo‘q.' })}</p>}
    {error && <p role="alert">{t('trailerFeed.error', { defaultValue: 'Tavsiyalarni yuklab bo‘lmadi.' })}</p>}
    {error && (
      <button type="button" onClick={refresh}>{t('trailerFeed.refresh', { defaultValue: 'Yangilash' })}</button>
    )}
  </div>;
}
