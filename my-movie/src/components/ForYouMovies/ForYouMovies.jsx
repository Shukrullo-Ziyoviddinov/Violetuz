import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import ShowMoreButton from '../ShowMoreButton/ShowMoreButton';
import { useForYouFeed } from '../../hooks/useForYouFeed';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import ForYouMovieCard, { ForYouMovieCardSkeleton } from './ForYouMovieCard';
import './ForYouMovies.css';

const HOME_MAX = 10;

const ForYouMovies = () => {
  const { t } = useTranslation();
  const containerRef = useRef(null);
  const itemRef = useRef(null);
  const inView = useSectionInView(containerRef);
  const visibleCount = useVisibleCount(containerRef, itemRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => Math.min(visibleRef.current, HOME_MAX), []);
  const {
    scrollKey,
    items,
    hasMore,
    isLoading,
    hasLoaded,
    isFetchingNextPage,
    fetchNextPage,
    error,
    refresh,
  } = useForYouFeed({ enabled: inView, maxItems: HOME_MAX, getLimit, homePriorityRef: containerRef });

  const room = Math.max(0, HOME_MAX - items.length);
  const nextChunk = Math.min(visibleCount, room);
  const loadMore = useCallback((visibleSlots) => {
    const limit = Math.min(Number.isFinite(visibleSlots) ? visibleSlots : visibleRef.current, HOME_MAX - items.length);
    if (limit > 0) fetchNextPage(limit);
  }, [fetchNextPage, items.length]);
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: inView && hasMore && !error && !isFetchingNextPage && !isLoading && nextChunk > 0,
    onLoadMore: loadMore,
  });

  const measuring = visibleCount === 0;
  const waiting = !hasLoaded && !error && items.length === 0 && (!inView || measuring || isLoading);
  if (!waiting && !error && items.length === 0) return null;

  const skeletonCount = measuring ? 1 : Math.min(visibleCount, HOME_MAX);
  const initialTail = waiting && inView && !measuring ? Math.max(0, HOME_MAX - skeletonCount) : 0;
  const tailCount = waiting ? initialTail : hasMore ? room : 0;
  const showMore = items.length >= HOME_MAX || hasMore;

  return (
    <section className="for-you" aria-busy={waiting || isFetchingNextPage || undefined}>
      <div className="for-you-container" ref={containerRef}>
        <div className="for-you-header">
          {waiting ? (
            <SkeletonLoader variant="movies-title" className="for-you-title-skeleton" />
          ) : (
            <h2 className="for-you-title">
              {t('movies.forYou', 'Siz uchun tavsiyalar')}
            </h2>
          )}
          {showMore && !waiting && <ShowMoreButton to="/recommended" state={{ continueForYou: true }} />}
        </div>
        <HorizontalScroll key={scrollKey} pendingSlots={tailCount} onVisibleSlots={notifyNearEnd}>
          {waiting
            ? Array.from({ length: skeletonCount }, (_, index) => (
                <div key={`for-you-skeleton-${index}`} ref={index === 0 ? itemRef : undefined}>
                  <ForYouMovieCardSkeleton />
                </div>
              ))
            : items.map((movie, index) => (
                <div key={movie.id ?? movie.movieId} ref={index === 0 ? itemRef : undefined}>
                  <ForYouMovieCard movie={movie} />
                </div>
              ))}
          {Array.from({ length: tailCount }, (_, index) => (
            <ForYouMovieCardSkeleton key={`for-you-tail-${index}`} />
          ))}
        </HorizontalScroll>
        {error && (
          <div role="alert">
            {error.status === 409 ? t('movies.recommendationsChanged', 'Tavsiyalar yangilandi.') : t('trailerFeed.error', 'Tavsiyalarni yuklab bo‘lmadi.')}
            {' '}<button type="button" onClick={refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>
          </div>
        )}
      </div>
    </section>
  );
};

export default ForYouMovies;
