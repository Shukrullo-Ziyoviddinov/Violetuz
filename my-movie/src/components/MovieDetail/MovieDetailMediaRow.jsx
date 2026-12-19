import React, { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchMovieMediaWindow } from '../../api/moviesApi';
import { usePagedList } from '../../paged-list/usePagedList';
import { useSectionInView } from '../../paged-list/useSectionInView';
import { useVisibleCount } from '../../paged-list/useVisibleCount';
import { useLoadMoreTrigger } from '../../paged-list/useLoadMoreTrigger';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';

function MediaSkeleton({ kind, nodeRef }) {
  if (kind === 'scenes') {
    return (
      <div ref={nodeRef} className="movie-detail-scene-item movie-detail-scene-item--skeleton" aria-hidden="true">
        <SkeletonLoader variant="movie-detail-scene" className="movie-detail-scene-skeleton" />
      </div>
    );
  }
  return (
    <div ref={nodeRef} className="movie-detail-clip-item movie-detail-clip-item--skeleton" aria-hidden="true">
      <div className="movie-detail-clip-media">
        <SkeletonLoader variant="movie-detail-clip-media" className="movie-detail-clip-media-skeleton" />
      </div>
      <div className="movie-detail-clip-info movie-detail-clip-info--skeleton">
        <SkeletonLoader variant="movie-detail-clip-title" className="movie-detail-clip-title-skeleton" />
        <SkeletonLoader variant="movie-detail-clip-title" className="movie-detail-clip-title-skeleton movie-detail-clip-title-skeleton--short" />
      </div>
    </div>
  );
}

export default function MovieDetailMediaRow({ movieId, kind, total, renderCard }) {
  const { t } = useTranslation();
  const visitId = useId();
  const rowRef = useRef(null);
  const itemRef = useRef(null);
  const visible = useSectionInView(rowRef);
  const count = useVisibleCount(rowRef, itemRef);
  const page = usePagedList({
    queryKey: ['movie-media-window', movieId, kind, visitId],
    enabled: Boolean(visible && count && total),
    getLimit: () => Math.min(count, 50),
    staleTime: Infinity,
    fetchPage: (options) => fetchMovieMediaWindow(movieId, kind, options),
  });
  const waiting = !page.hasLoaded && !page.error;
  let pendingSlots = 0;
  if (waiting) {
    pendingSlots = count ? total : Math.min(total, 1);
  } else if (page.hasMore && !page.error) {
    pendingSlots = Math.max(0, page.lastPage.total - page.lastPage.nextOffset);
  }
  const { notifyNearEnd } = useLoadMoreTrigger({
    enabled: visible && !waiting && page.hasMore && !page.error && !page.isFetchingNextPage && pendingSlots > 0,
    onLoadMore: (slots) => page.fetchNextPage(Math.min(slots, 50)),
  });

  return (
    <>
      <div ref={rowRef} className={`movie-detail-${kind}-scroll`}
        aria-busy={waiting || page.isFetchingNextPage || undefined}>
        <HorizontalScroll wheelScroll pendingSlots={pendingSlots} onVisibleSlots={notifyNearEnd}>
          {page.items.map((item, index) =>
            renderCard(item, index === 0 ? itemRef : undefined, page.lastPage.version, page.lastPage.total))}
          {Array.from({ length: pendingSlots }, (_, index) => (
            <MediaSkeleton key={`media-pending-${index}`} kind={kind}
              nodeRef={!page.items.length && index === 0 ? itemRef : undefined} />
          ))}
        </HorizontalScroll>
      </div>
      {page.error && <button type="button" onClick={page.refresh}>{t('trailerFeed.refresh', 'Yangilash')}</button>}
    </>
  );
}
