import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import TrillerCard, { TrillerCardSkeleton } from './TrillerCard';
import ShowMoreButton, { DEFAULT_LIMIT } from '../ShowMoreButton/ShowMoreButton';
import { usePagedTrillers } from '../../hooks/usePagedTrillers';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import './TrillerSection.css';

const TrillerSection = () => {
  const { t } = useTranslation();
  const sectionRef = useRef(null);
  const itemRef = useRef(null);
  const visible = useSectionInView(sectionRef);
  const count = useVisibleCount(sectionRef, itemRef);
  const getLimit = useCallback(() => Math.min(count, DEFAULT_LIMIT), [count]);
  const { scrollKey, items, hasLoaded, hasMore, isFetchingNextPage, error, fetchNextPage, refresh } =
    usePagedTrillers({ enabled: visible, getLimit });
  const waiting = !hasLoaded && !error;
  const room = Math.max(0, DEFAULT_LIMIT - items.length);
  const skeletonCount = count ? getLimit() : 1;
  const tailCount = waiting ? (visible && count ? DEFAULT_LIMIT - skeletonCount : 0) : hasMore ? room : 0;
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && hasMore && room > 0 && !waiting && !isFetchingNextPage && !error,
    onLoadMore: (slots) => fetchNextPage(Math.min(room, slots)),
  });

  if (!waiting && !error && !items.length) return null;

  return (
    <section className="triller-section" aria-busy={waiting || isFetchingNextPage || undefined}>
      <div className="triller-section-container" ref={sectionRef}>
        <div className="triller-section-header">
          {waiting ? (
            <SkeletonLoader variant="triller-section-title" />
          ) : (
            <h2 className="triller-section-title">Parda ortida</h2>
          )}
          {!waiting && items.length > 0 && (hasMore || items.length > DEFAULT_LIMIT) &&
            <ShowMoreButton to="/recommended/parda-ortida" state={{ continueTrillers: true }} />}
        </div>
        <div className="triller-section-scroll">
          <HorizontalScroll key={scrollKey} pendingSlots={tailCount} onVisibleSlots={notifyNearEnd}>
            {waiting ? Array.from({ length: skeletonCount }, (_, index) => (
              <div key={`loading-${index}`} ref={index === 0 ? itemRef : undefined}><TrillerCardSkeleton /></div>
            )) : items.slice(0, DEFAULT_LIMIT).map((item, index) => (
              <div key={item.id} ref={index === 0 ? itemRef : undefined}><TrillerCard triller={item} /></div>
            ))}
            {Array.from({ length: tailCount }, (_, index) => <TrillerCardSkeleton key={`pending-${index}`} />)}
          </HorizontalScroll>
        </div>
        {error && <button type="button" onClick={refresh}>{t('trillerRecommendations.retry', { defaultValue: 'Qayta urinish' })}</button>}
      </div>
    </section>
  );
};

export default TrillerSection;
